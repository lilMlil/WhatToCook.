import assert from 'node:assert/strict';
import test from 'node:test';
import { ingredients, recipes } from '../src/catalog.js';
import { createLocale, languages, messages } from '../src/locale.js';

test('every message has a nonempty translation for lv, en, ru and fr', () => {
  assert.deepEqual(Object.keys(languages), ['lv', 'en', 'ru', 'fr']);
  for (const [key, values] of Object.entries(messages)) {
    assert.equal(values.length, 4, key);
    Object.keys(languages).forEach((language, index) => {
      assert.equal(typeof values[index], 'string', `${key} (${language})`);
      assert.ok(values[index].trim(), `${key} (${language})`);
    });
  }
});

test('all recipes and ingredients appear in all four languages', () => {
  for (const language of Object.keys(languages)) {
    const locale = createLocale(language);
    assert.deepEqual(locale.recipes.map(({ id }) => id), recipes.map(({ id }) => id), language);
    for (const { id, title, instructions } of locale.recipes) {
      assert.ok(title?.trim(), `recipe ${id} title (${language})`);
      assert.ok(instructions?.trim(), `recipe ${id} instructions (${language})`);
    }
    for (const key of Object.keys(ingredients)) assert.ok(locale.nameOf(key)?.trim(), `${key} (${language})`);
  }
});
