import { ingredients, recipes } from './catalog';

export const initialState = { inventory: [], favorites: [], meals: [], checked: {}, prices: {}, activity: [], profile: { name: '' }, plan: 'free' };
export const normalized = (value) => value.trim().toLocaleLowerCase('ru').replace(/ё/g, 'е');

export function restoreState(saved) {
  return {
    inventory: Array.isArray(saved?.inventory) ? saved.inventory : [],
    favorites: Array.isArray(saved?.favorites) ? saved.favorites : [],
    meals: Array.isArray(saved?.meals) ? saved.meals : [],
    checked: saved?.checked ?? {},
    prices: saved?.prices ?? {},
    activity: Array.isArray(saved?.activity) ? saved.activity : [],
    profile: { name: saved?.profile?.name ?? '' },
    plan: saved?.plan === 'pro' ? 'pro' : initialState.plan,
  };
}

export function hasProAccess(state) {
  return state.plan === 'pro';
}

export function hasLocalData(state) {
  return !!(state.inventory.length || state.meals.length || state.favorites.length || state.activity.length);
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

export function availableInventory(inventory, today) {
  const stock = {};
  for (const item of inventory) {
    if (item.useBy && item.useBy < today) continue;
    if (stock[item.key] === Infinity || item.amount === null) stock[item.key] = Infinity;
    else stock[item.key] = (stock[item.key] ?? 0) + item.amount;
  }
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

export function cookMeal(state, meal, now) {
  const planned = state.meals.find(({ id }) => id === meal.id);
  const recipe = recipes.find(({ id }) => id === meal.id);
  if (!planned || !recipe) return state;

  const remaining = requirementsFor(recipe, planned.servings);
  const amounts = new Map();
  const knownStock = state.inventory.filter(({ key, amount }) => remaining[key] > 0 && amount > 0);
  knownStock.sort((a, b) => (a.useBy || '9999').localeCompare(b.useBy || '9999'));
  for (const item of knownStock) {
    if (remaining[item.key] <= 0) continue;
    const used = Math.min(item.amount, remaining[item.key]);
    remaining[item.key] -= used;
    amounts.set(item.id, item.amount - used);
  }

  return {
    ...state,
    inventory: state.inventory.flatMap((item) => {
      if (!amounts.has(item.id)) return [item];
      const amount = amounts.get(item.id);
      return amount > 0 ? [{ ...item, amount }] : [];
    }),
    meals: state.meals.filter(({ id }) => id !== planned.id),
    checked: {},
    activity: [...state.activity, { action: 'cooked', recipeId: recipe.id, at: new Date(now).toISOString() }],
  };
}
