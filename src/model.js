import { ingredients, recipes } from './catalog';

export const initialState = { inventory: [], favorites: [], meals: [], checked: {}, activity: [] };
export const normalized = (value) => value.trim().toLocaleLowerCase('ru').replace(/ё/g, 'е');
export const nameOf = (key) => ingredients[key]?.[0] ?? key.slice(7);
export const amountOf = (key, amount) => amount == null ? '' : `${amount} ${ingredients[key]?.[1] ?? 'шт.'}`;
export const money = (cents) => `${(cents / 100).toFixed(2).replace('.', ',')} €`;

export function ingredientMatches(query) {
  const needle = normalized(query);
  return Object.entries(ingredients)
    .filter(([, [name, , , aliases]]) => normalized(`${name} ${aliases}`).includes(needle))
    .map(([key]) => key);
}

export function ingredientKey(query) {
  const needle = normalized(query);
  return Object.keys(ingredients).find((key) => {
    const [name, , , aliases] = ingredients[key];
    return normalized(name) === needle || normalized(aliases).split(' ').includes(needle);
  }) ?? `custom:${needle}`;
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

export function assess(requirements, stock) {
  const have = [];
  const missing = [];
  for (const [key, amount] of Object.entries(requirements)) {
    const available = Math.min(amount, stock[key] ?? 0);
    const deficit = Number((amount - available).toFixed(2));
    if (available > 0) have.push({ key, amount: available });
    if (deficit > 0) missing.push({ key, amount: deficit, cents: Math.round(deficit * ingredients[key][2] * 100) });
  }
  return { have, missing, cents: missing.reduce((sum, item) => sum + item.cents, 0) };
}

export function requirementsFor(recipe, servings) {
  return Object.fromEntries(Object.entries(recipe.requirements).map(([key, amount]) => [
    key, ingredients[key][1] === 'шт.' ? Math.ceil(amount * servings / 2) : amount * servings / 2,
  ]));
}

export function shoppingFor(meals, stock) {
  const requirements = {};
  for (const meal of meals) {
    const recipe = recipes.find((entry) => entry.id === meal.id);
    if (!recipe) continue;
    for (const [key, amount] of Object.entries(requirementsFor(recipe, meal.servings))) {
      requirements[key] = (requirements[key] ?? 0) + amount;
    }
  }
  return assess(requirements, stock);
}
