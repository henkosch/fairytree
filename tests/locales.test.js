/* Every language has the same texts, and every effect has its own. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { TO_TRANSLATE } from '../web/app/i18n.js';
import { EFFECTS } from '../web/effects/index.js';
import { RECIPES } from '../web/effects/recipes/index.js';

const LOCALES = path.join(import.meta.dirname, '..', 'web', 'locales');
const textsOf = async (language, file) =>
  (await import(pathToFileURL(path.join(LOCALES, language, file)).href)).default;
/** The keys of all texts, 'candles.title' for one inside another. */
const keysOf = (texts, before = '') =>
  Object.entries(texts).flatMap(([key, text]) =>
    typeof text === 'object' ? keysOf(text, `${before}${key}.`) : [before + key],
  );
const at = (texts, key) => key.split('.').reduce((inside, name) => inside?.[name], texts);
/** Whether this text is marked, or everything around it is. */
function isMarked(texts, key) {
  const names = key.split('.');
  return names.some((name, i) => at(texts, names.slice(0, i + 1).join('.')) === TO_TRANSLATE);
}

for (const language of fs.readdirSync(LOCALES)) {
  test(`${language} has the same texts as English`, async t => {
    const toTranslate = [];
    for (const file of fs.readdirSync(path.join(LOCALES, 'en'))) {
      const english = keysOf(await textsOf('en', file));
      const texts = await textsOf(language, file);
      const marked = english.filter(key => isMarked(texts, key));
      const own = keysOf(texts).filter(key => !isMarked(texts, key));
      const missing = english.filter(key => !own.includes(key) && !marked.includes(key));
      const place = `web/locales/${language}/${file}`;
      assert.deepEqual(missing, [], `${place} lacks them; if you do not speak ${language}, write '${TO_TRANSLATE}'`);
      const leftOver = own.filter(key => !english.includes(key));
      assert.deepEqual(leftOver, [], `${place} has them, and English has not`);
      toTranslate.push(...marked.map(key => `${file.slice(0, -'.js'.length)}.${key}`));
    }
    if (language === 'en') assert.deepEqual(toTranslate, [], 'English stands in for the others');
    if (toTranslate.length) t.diagnostic(`${language}, to translate: ${toTranslate.join(', ')}`);
  });
}

test('the sign-in page is complete in every language, for no other stands in there', async () => {
  for (const language of fs.readdirSync(LOCALES)) {
    const texts = await textsOf(language, 'sign_in.js');
    assert.ok(!Object.values(texts).includes(TO_TRANSLATE), `web/locales/${language}/sign_in.js`);
  }
});

test('every effect has its texts, and no text is left over', async () => {
  const texts = await textsOf('en', 'effects.js');
  const ids = [...EFFECTS.map(effect => effect.id), ...RECIPES.map(recipe => recipe.id), 'r-new'];
  for (const id of ids) assert.ok(texts[id]?.title && texts[id].text, `${id} needs web/locales/en/effects.js`);
  const leftOver = Object.keys(texts).filter(id => !ids.includes(id));
  assert.deepEqual(leftOver, []);
});

test('until a text is translated, the page shows the English one', async t => {
  const texts = await textsOf('hu', 'effects.js');
  const { candles } = texts;
  t.after(() => Object.assign(texts, { candles }));
  globalThis.document ??= { documentElement: {} };
  const i18n = await import('../web/app/i18n.js');
  await i18n.use('hu');
  const english = (await textsOf('en', 'effects.js')).candles.title;
  assert.notEqual(i18n.t('effects.candles.title'), english);
  Object.assign(texts, { candles: { ...candles, title: TO_TRANSLATE } });
  assert.equal(i18n.t('effects.candles.title'), english);
  Object.assign(texts, { candles: TO_TRANSLATE });
  assert.equal(i18n.t('effects.candles.title'), english);
});
