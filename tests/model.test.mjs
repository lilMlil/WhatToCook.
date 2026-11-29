import assert from 'node:assert/strict';
import test from 'node:test';
import { ingredients, recipes } from '../src/catalog.js';
import { recipeTranslations } from '../src/recipeTranslations.js';
import {
  assess, cookMeal, groupShopping, hasProAccess, initialState, manualShoppingItems,
  parseLocalState, productBarcode, requirementsFor, restoreState, shoppingFor, validDate, weeklyBudgetPlan,
} from '../src/model.js';

test('productBarcode validates the checksum and normalizes GTINs', () => {
  assert.equal(productBarcode('4006 381333931'), '04006381333931');
  assert.equal(productBarcode('04006381333931'), '04006381333931');
  assert.equal(productBarcode('4006381333932'), null);
  assert.equal(productBarcode('123'), null);
});

test('validDate rejects invalid and noncanonical calendar dates', () => {
  assert.equal(validDate('2024-02-29'), true);
  assert.equal(validDate('2026-02-29'), false);
  assert.equal(validDate('2026-04-31'), false);
  assert.equal(validDate('2026-4-01'), false);
});

test('assess separates available and missing amounts and uses price overrides', () => {
  assert.deepEqual(assess({ egg: 4, rice: 140 }, { egg: Infinity, rice: 40 }, { rice: 0.005 }), {
    have: [{ key: 'egg', amount: 4 }, { key: 'rice', amount: 40 }],
    missing: [{ key: 'rice', amount: 100, cents: 50 }],
    cents: 50,
  });
  assert.equal(assess({ rice: 100 }, {}).cents, 25);
});

test('requirementsFor scales portions and rounds whole items up', () => {
  assert.deepEqual(requirementsFor({ requirements: { egg: 3, rice: 101 } }, 1), { egg: 2, rice: 50.5 });
});

test('cookMeal consumes usable items by expiry, preserves unlimited stock and records one meal', () => {
  const meal = { id: 1, servings: 2, day: 0 };
  const state = {
    ...initialState,
    inventory: [
      { id: 'expired', key: 'egg', amount: 10, useBy: '2026-11-28' },
      { id: 'last', key: 'egg', amount: 6, useBy: '' },
      { id: 'first', key: 'egg', amount: 3, useBy: '2026-11-30' },
      { id: 'unlimited', key: 'onion', amount: null },
    ],
    meals: [meal],
    checked: { egg: 4 },
    device: { ...initialState.device, leftovers: ['first', 'last'] },
  };
  const result = cookMeal(state, meal, new Date('2026-11-29T12:00:00Z'), '2026-11-29');
  assert.deepEqual(result.inventory.map(({ id, amount }) => [id, amount]), [['expired', 10], ['last', 5], ['unlimited', null]]);
  assert.equal(state.inventory[1].amount, 6);
  assert.deepEqual(result.meals, []);
  assert.deepEqual(result.checked, {});
  assert.deepEqual(result.device.leftovers, ['last']);
  assert.deepEqual(result.activity, [{ action: 'cooked', recipeId: 1, at: '2026-11-29T12:00:00.000Z' }]);
  assert.equal(cookMeal(result, meal, new Date()), result);
});

test('weeklyBudgetPlan uses pantry stock first and keeps the combined cost within budget', () => {
  const stock = { ...recipes[0].requirements };
  const plan = weeklyBudgetPlan(stock, { rice: 0.005 }, 2, 1000);
  assert.ok(plan.meals.length >= 5 && plan.meals.length <= 7);
  assert.equal(plan.meals[0].id, recipes[0].id);
  assert.equal(plan.cents, shoppingFor(plan.meals, stock, { rice: 0.005 }).cents);
  assert.ok(plan.cents <= 1000);
  assert.equal(weeklyBudgetPlan({}, {}, 2, 0), null);
});

test('hasProAccess requires an unexpired Pro subscription', () => {
  const now = Date.parse('2026-11-29T12:00:00Z');
  assert.equal(hasProAccess(null, now), false);
  assert.equal(hasProAccess({ plan: 'free', expires_at: null }, now), false);
  assert.equal(hasProAccess({ plan: 'pro', expires_at: null }, now), true);
  assert.equal(hasProAccess({ plan: 'pro', expires_at: '2026-11-29T12:00:00Z' }, now), false);
  assert.equal(hasProAccess({ plan: 'pro', expires_at: '2026-11-29T12:00:01Z' }, now), true);
});

test('groupShopping keeps item order within departments and puts unknown items last', () => {
  const keys = ['egg', 'tomato', 'custom:soap', 'onion', 'peas'];
  assert.deepEqual(groupShopping(keys.map((key) => ({ key })))
    .map(([department, items]) => [department, items.map(({ key }) => key)]), [
    ['produce', ['tomato', 'onion']], ['refrigerated', ['egg']], ['frozen', ['peas']], ['other', ['custom:soap']],
  ]);
  assert.deepEqual(groupShopping([]), []);
});

test('restoreState drops activity older than 90 days and excludes device-only shopping', () => {
  const now = Date.parse('2026-11-29T12:00:00Z');
  const recent = { action: 'used', at: '2026-11-20T00:00:00Z' };
  const older = { action: 'cooked', at: '2026-06-01T00:00:00Z' };
  const device = { manualShopping: [{ id: 'rice', key: 'rice', amount: 100 }] };
  const restored = restoreState({ activity: [older, recent], device }, now);
  assert.deepEqual(restored.activity, [recent]);
  assert.equal(restored.device, undefined);
  assert.equal(manualShoppingItems(device.manualShopping, { rice: 0.005 })[0].cents, 50);
  assert.equal(manualShoppingItems([{ key: 'custom:soap', amount: 1 }], {})[0].cents, null);
});


test('expanded recipes keep starter IDs, translations and ingredient pricing aligned', () => {
  assert.equal(recipes[0].title, 'Омлет с помидорами');
  assert.equal(recipes[23].title, 'Картофель с сыром и горошком');
  assert.equal(new Set(recipes.map(({ title }) => title)).size, recipes.length);
  for (const translations of Object.values(recipeTranslations)) {
    assert.equal(translations.length, recipes.length);
    assert.ok(translations.every(([title, steps]) => title && steps));
  }
  for (const { requirements } of recipes) {
    for (const [key, amount] of Object.entries(requirements)) {
      assert.ok(ingredients[key]?.[2] > 0 && amount > 0, key);
    }
  }
  const salmon = recipes.find(({ requirements }) => 'salmon' in requirements);
  const feta = recipes.find(({ requirements }) => 'feta' in requirements);
  assert.ok(!salmon.tags.includes('vegetarian'));
  assert.ok(!feta.tags.includes('dairyFree'));
  assert.deepEqual(groupShopping([{ key: 'salmon' }, { key: 'feta' }, { key: 'buckwheat' }])
    .map(([department]) => department), ['refrigerated', 'meat', 'dry']);
});

test('parseLocalState rejects damaged data and restores missing fields from valid partial data', () => {
  for (const stored of ['{', 'null', '[]', '{"inventory":[null]}', '{"meals":{}}',
    '{"device":{"barcodeNames":{"123":null}}}', '{"profile":{"name":[]}}']) {
    assert.throws(() => parseLocalState(stored));
  }
  assert.deepEqual(parseLocalState('{}'), initialState);
  assert.deepEqual(parseLocalState('{"favorites":[1]}'), { ...initialState, favorites: [1] });
});
