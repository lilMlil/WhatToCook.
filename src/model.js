import { ingredients, recipes } from './catalog.js';
import { additionalProducts } from './catalogExpansion.js';

export function restoreDevice(saved) {
  return {
    manualShopping: Array.isArray(saved?.manualShopping) ? saved.manualShopping : [],
    barcodeNames: saved?.barcodeNames && typeof saved.barcodeNames === 'object' ? saved.barcodeNames : {},
    leftovers: Array.isArray(saved?.leftovers) ? saved.leftovers : [],
    expiryReminders: saved?.expiryReminders === true,
    staples: Array.isArray(saved?.staples) ? saved.staples : [],
    hiddenShopping: Array.isArray(saved?.hiddenShopping) ? saved.hiddenShopping : [],
    quickStartStarted: saved?.quickStartStarted === true,
    quickStartSkipped: saved?.quickStartSkipped === true,
  };
}

export const initialState = { inventory: [], favorites: [], meals: [], checked: {}, prices: {}, activity: [], profile: { name: '' }, purchases: [], device: restoreDevice() };
export const normalized = (value) => value.trim().toLocaleLowerCase('ru').replace(/ё/g, 'е');

const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

export function parseSavedObject(stored) {
  const value = JSON.parse(stored);
  if (!isRecord(value)) throw new TypeError('Expected a saved object');
  return value;
}

export function parseLocalState(stored) {
  const saved = parseSavedObject(stored);
  const device = saved.device ?? {};
  const isItem = (item) => isRecord(item) && typeof item.id === 'string' && typeof item.key === 'string';
  const validAmount = (value) => value === null || (Number.isFinite(value) && value > 0);
  const shapes = [
    [saved.inventory, (item) => isItem(item) && validAmount(item.amount)
      && (item.useBy == null || typeof item.useBy === 'string')],
    [saved.favorites, Number.isInteger],
    [saved.meals, (meal) => isRecord(meal) && Number.isInteger(meal.id) && Number.isInteger(meal.servings) && meal.servings > 0],
    [saved.activity, isRecord],
    [saved.purchases, isRecord],
    [device.manualShopping, (item) => isItem(item) && typeof item.name === 'string' && validAmount(item.amount)],
    ...['staples', 'hiddenShopping', 'leftovers'].map((key) => [device[key], (value) => typeof value === 'string']),
  ];
  const records = [saved.device, saved.checked, saved.prices, saved.profile, device.barcodeNames];
  if (records.some((value) => value !== undefined && !isRecord(value))
    || shapes.some(([value, check]) => value !== undefined && (!Array.isArray(value) || !value.every(check)))
    || Object.values(device.barcodeNames ?? {}).some((entry) => !isRecord(entry)
      || typeof entry.key !== 'string' || typeof entry.name !== 'string')
    || (saved.profile?.name !== undefined && typeof saved.profile.name !== 'string')) {
    throw new TypeError('Invalid saved app data');
  }
  return { ...restoreState(saved), device: restoreDevice(device) };
}

export function productBarcode(value) {
  const code = value.trim().replace(/\s/g, '');
  if (!/^(?:\d{8}|\d{12,14})$/.test(code)) return null;
  const digits = [...code].reverse().map(Number);
  const sum = digits.reduce((total, digit, index) => total + digit * (index % 2 ? 3 : 1), 0);
  return sum % 10 === 0 ? code.padStart(14, '0') : null;
}

export function manualShoppingItems(items, prices) {
  return items.map((item) => {
    const price = prices[item.key] ?? ingredients[item.key]?.[2];
    return { ...item, cents: price == null ? null : Math.round(item.amount * price * 100), manual: true };
  });
}

export function restoreState(saved, now = Date.now()) {
  const cutoff = now - 90 * 24 * 60 * 60 * 1000;
  return {
    inventory: Array.isArray(saved?.inventory) ? saved.inventory : [],
    favorites: Array.isArray(saved?.favorites) ? saved.favorites : [],
    meals: Array.isArray(saved?.meals) ? saved.meals : [],
    checked: saved?.checked ?? {},
    prices: saved?.prices ?? {},
    activity: Array.isArray(saved?.activity) ? saved.activity.filter((entry) => Date.parse(entry?.at) >= cutoff) : [],
    profile: { name: saved?.profile?.name ?? '' },
    purchases: Array.isArray(saved?.purchases) ? saved.purchases : [],
  };
}

export function hasProAccess(subscription, now = Date.now()) {
  return subscription?.plan === 'pro'
    && (subscription.expires_at === null || Date.parse(subscription.expires_at) > now);
}

export function hasLocalData(state) {
  return !!(state.inventory.length || state.meals.length || state.favorites.length || state.activity.length || state.purchases.length || Object.keys(state.prices).length);
}

export function parsePositiveNumber(input) {
  const text = input.trim().replace(',', '.');
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return null;
  const value = Number(text);
  return Number.isFinite(value) && value > 0 ? value : null;
}

export function pantryDetails(amount, useBy) {
  const quantity = amount.trim() ? Number(amount.trim().replace(',', '.')) : null;
  if (quantity !== null && (!Number.isFinite(quantity) || quantity <= 0)) return { error: 'quantityError' };
  const date = useBy.trim();
  if (date && !validDate(date)) return { error: 'dateError' };
  return { amount: quantity, useBy: date };
}

export function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value;
}

export function availableInventory(inventory, today, staples = []) {
  const stock = {};
  for (const item of inventory) {
    if (item.useBy && item.useBy < today) continue;
    if (stock[item.key] === Infinity || item.amount === null) stock[item.key] = Infinity;
    else stock[item.key] = (stock[item.key] ?? 0) + item.amount;
  }
  for (const key of staples) stock[key] = Infinity;
  return stock;
}

export function assess(requirements, stock, prices = {}) {
  const have = [];
  const missing = [];
  for (const [key, amount] of Object.entries(requirements)) {
    const available = Math.min(amount, stock[key] ?? 0);
    const deficit = Number((amount - available).toFixed(2));
    if (available > 0) have.push({ key, amount: available });
    if (deficit > 0) missing.push({ key, amount: deficit, cents: Math.round(deficit * (prices[key] ?? ingredients[key][2]) * 100) });
  }
  return { have, missing, cents: missing.reduce((sum, item) => sum + item.cents, 0) };
}

export function requirementsFor(recipe, servings) {
  return Object.fromEntries(Object.entries(recipe.requirements).map(([key, amount]) => [
    key, ingredients[key][1] === 'шт.' ? Math.ceil(amount * servings / 2) : amount * servings / 2,
  ]));
}

export function shoppingFor(meals, stock, prices = {}) {
  const requirements = {};
  for (const meal of meals) {
    const recipe = recipes.find((entry) => entry.id === meal.id);
    if (!recipe) continue;
    for (const [key, amount] of Object.entries(requirementsFor(recipe, meal.servings))) {
      requirements[key] = (requirements[key] ?? 0) + amount;
    }
  }
  return assess(requirements, stock, prices);
}

export function weeklySummary(activity, now, prices = {}) {
  const end = new Date(now).getTime();
  const start = end - 7 * 24 * 60 * 60 * 1000;
  let used = 0;
  let discarded = 0;
  let discardedValue = 0;
  let cooked = 0;

  for (const entry of activity) {
    const at = Date.parse(entry.at);
    if (!(at >= start && at <= end)) continue;
    if (entry.action === 'used') used += 1;
    if (entry.action === 'discarded') {
      discarded += 1;
      const price = prices[entry.key] ?? ingredients[entry.key]?.[2];
      if (price && Number.isFinite(entry.amount)) discardedValue += entry.amount * price;
    }
    if (entry.action === 'cooked' && entry.recipeId != null) cooked += 1;
  }
  return { used, discarded, discardedCents: Math.round(discardedValue * 100), cooked };
}

export function cookMeal(state, meal, now, today) {
  const planned = state.meals.find(({ id }) => id === meal.id);
  const recipe = recipes.find(({ id }) => id === meal.id);
  if (!planned || !recipe) return state;

  const remaining = requirementsFor(recipe, planned.servings);
  const amounts = new Map();
  const knownStock = state.inventory.filter(({ key, amount, useBy }) => remaining[key] > 0 && amount > 0
    && (!today || !useBy || useBy >= today));
  knownStock.sort((a, b) => (a.useBy || '9999').localeCompare(b.useBy || '9999'));
  for (const item of knownStock) {
    if (remaining[item.key] <= 0) continue;
    const used = Math.min(item.amount, remaining[item.key]);
    remaining[item.key] -= used;
    amounts.set(item.id, item.amount - used);
  }

  const inventory = state.inventory.flatMap((item) => {
    if (!amounts.has(item.id)) return [item];
    const amount = amounts.get(item.id);
    return amount > 0 ? [{ ...item, amount }] : [];
  });
  return {
    ...state,
    inventory,
    device: { ...state.device, leftovers: (state.device?.leftovers ?? [])
      .filter((id) => inventory.some((item) => item.id === id)) },
    meals: state.meals.filter(({ id }) => id !== planned.id),
    checked: {},
    activity: [...state.activity, { action: 'cooked', recipeId: recipe.id, at: new Date(now).toISOString() }],
  };
}

export function daysToUseBy(useBy, today) {
  return (Date.parse(useBy) - Date.parse(today)) / 86400000;
}

export function useSoon(inventory, today) {
  return inventory.filter(({ useBy }) => useBy && daysToUseBy(useBy, today) <= 3);
}

export function leftoverProducts(inventory, marked, today) {
  return new Set(inventory.filter(({ id, useBy }) => marked.includes(id) && (!useBy || useBy >= today))
    .map(({ key }) => key));
}

export function expirySchedule(inventory, now) {
  const dates = new Map();
  for (const { useBy } of inventory) {
    if (!useBy || !validDate(useBy)) continue;
    const [year, month, day] = useBy.split('-').map(Number);
    const expires = new Date(year, month - 1, day, 9);
    const eve = new Date(year, month - 1, day - 1, 9);
    for (const time of [+eve, +expires]) {
      if (time > +now) dates.set(time, (dates.get(time) ?? 0) + 1);
    }
  }
  return [...dates].sort(([a], [b]) => a - b).slice(0, 30);
}

export function restorePosition(items, item, index) {
  if (items.some(({ id }) => id === item.id)) return items;
  return [...items.slice(0, index), item, ...items.slice(index)];
}

export function visibleShopping(meals, stock, prices, hidden) {
  const { missing } = shoppingFor(meals, stock, prices);
  const visible = missing.filter(({ key }) => !hidden.includes(key));
  return { missing: visible, cents: visible.reduce((sum, item) => sum + item.cents, 0) };
}

const starterDinnerIds = [1, 2, 3, 4, 5, 6, 9, 10, 11, 12, 13, 15, 16, 17, 19, 20, 21, 23, 24];
const dinnerRecipes = recipes.filter(({ id, dinner }) => dinner || starterDinnerIds.includes(id));

export function weeklyBudgetPlan(stock, prices, servings, budgetCents) {
  const options = dinnerRecipes.map(({ id, requirements }) => ({
    meal: { id, servings }, requirements: requirementsFor({ requirements }, servings),
  }));
  function build(prioritizeStock) {
    const meals = [];
    const available = { ...stock };
    const combined = {};
    let cost = 0;
    for (let day = 0; day < 7; day += 1) {
      const previousCosts = Object.fromEntries(assess(combined, stock, prices).missing
        .map(({ key, cents }) => [key, cents]));
      const candidates = options.map(({ meal, requirements }) => {
        const { have, cents } = assess(requirements, available, prices);
        const used = have.reduce((sum, item) => sum + item.amount / requirements[item.key], 0);
        const updated = Object.fromEntries(Object.entries(requirements)
          .map(([key, amount]) => [key, (combined[key] ?? 0) + amount]));
        const replacedCost = Object.keys(updated).reduce((sum, key) => sum + (previousCosts[key] ?? 0), 0);
        const total = cost - replacedCost + assess(updated, stock, prices).cents;
        return { meal, requirements, used, cents, total };
      }).filter(({ total }) => total <= budgetCents);
      candidates.sort((a, b) => (prioritizeStock ? b.used - a.used : a.total - b.total)
        || Number(meals.some(({ id }) => id === a.meal.id)) - Number(meals.some(({ id }) => id === b.meal.id))
        || a.cents - b.cents || a.total - b.total);
      if (!candidates.length) break;
      const next = candidates[0];
      meals.push(next.meal);
      cost = next.total;
      for (const [key, amount] of Object.entries(next.requirements)) {
        combined[key] = (combined[key] ?? 0) + amount;
        available[key] = Math.max(0, (available[key] ?? 0) - amount);
      }
    }
    return { meals, cents: cost };
  }

  const preferred = build(true);
  if (preferred.meals.length >= 5) return preferred;
  const cheaper = build(false);
  return cheaper.meals.length >= 5 ? cheaper : null;
}

const categories = {
  vegetables: ['tomato', 'onion', 'potato', 'carrot', 'apple', 'cucumber', 'cabbage', 'pepper', 'lemon', 'banana'],
  grains: ['rice', 'pasta', 'bread', 'oats', 'flour'],
  dairy: ['cheese', 'milk', 'yogurt'],
  protein: ['egg', 'lentil', 'beans', 'chickpea', 'peas', 'chicken', 'tuna'],
};

const departmentSpendingCategory = { produce: 'vegetables', refrigerated: 'dairy', bakery: 'grains', meat: 'protein' };
const productSpendingCategory = {
  tofu: 'protein', peanutButter: 'protein', walnut: 'protein', whiteBeans: 'protein', blackBeans: 'protein',
  shrimpCooked: 'protein', sardines: 'protein', pumpkinSeeds: 'protein', sesame: 'protein',
  buckwheat: 'grains', bulgur: 'grains', couscous: 'grains', quinoa: 'grains', noodles: 'grains', barley: 'grains', millet: 'grains',
  corn: 'vegetables', cannedTomato: 'vegetables', pickle: 'vegetables', berries: 'vegetables', greenBeans: 'vegetables',
};

export function monthlySpending(purchases, month) {
  const totals = {};
  for (const purchase of purchases) {
    if (purchase.month !== month) continue;
    const section = productDepartments[purchase.key];
    const category = Object.keys(categories).find((key) => categories[key].includes(purchase.key))
      ?? productSpendingCategory[purchase.key] ?? departmentSpendingCategory[section] ?? 'other';
    totals[category] = (totals[category] ?? 0) + purchase.cents;
  }
  const lines = Object.entries(totals).sort((a, b) => b[1] - a[1]);
  return { lines, total: lines.reduce((sum, [, cents]) => sum + cents, 0) };
}

// Store order is independent of the categories used in spending reports.
const shoppingDepartments = {
  produce: categories.vegetables,
  bakery: ['bread'],
  refrigerated: [...categories.dairy, 'egg'],
  meat: ['chicken'],
  dry: ['rice', 'pasta', 'lentil', 'oats', 'flour', 'salt', 'oil', 'sugar'],
  canned: ['beans', 'chickpea', 'tuna'],
  frozen: ['peas'],
};

const productDepartments = Object.fromEntries(Object.entries(additionalProducts)
  .map(([key, product]) => [key, product[6]]));

export function groupShopping(items) {
  const groups = Object.fromEntries([...Object.keys(shoppingDepartments), 'other'].map((key) => [key, []]));
  for (const item of items) {
    const section = productDepartments[item.key]
      ?? Object.keys(shoppingDepartments).find((key) => shoppingDepartments[key].includes(item.key));
    groups[section ?? 'other'].push(item);
  }
  return Object.entries(groups).filter(([, items]) => items.length);
}

export const weekdays = [0, 1, 2, 3, 4, 5, 6];

export function plannedWeek(meals) {
  return [null, ...weekdays].map((day) => ({
    day,
    meals: meals.filter((meal) => (weekdays.includes(meal.day) ? meal.day : null) === day),
  }));
}
