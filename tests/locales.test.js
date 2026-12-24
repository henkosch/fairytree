/* Every language has the same texts, and every effect has its own. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { TO_TRANSLATE } from '../frontend/ui/i18n.js';
import { EFFECTS } from '../effects/index.js';
import { RECIPES } from '../effects/recipes/index.js';

const LOCALES = path.join(import.meta.dirname, '..', 'shared', 'locales');
const textsOf = async (language, file) =>
  (await import(pathToFileURL(path.join(LOCALES, language, file)).href)).default;
/** Every text with its key, 'candles.title' for one inside another: [[key, text], ...]. */
const listOf = (texts, before = '') =>
  typeof texts === 'object'
    ? Object.entries(texts).flatMap(([key, text]) => listOf(text, before ? `${before}.${key}` : key))
    : [[before, texts]];

for (const language of fs.readdirSync(LOCALES)) {
  test(`${language} has the same texts as English`, async t => {
    const toTranslate = [];
    for (const file of fs.readdirSync(path.join(LOCALES, 'en'))) {
      const english = listOf(await textsOf('en', file)).map(([key]) => key);
      const texts = listOf(await textsOf(language, file));
      // The mark stands for one text, for all of an effect, or for the whole file.
      const marked = texts.filter(([, text]) => text === TO_TRANSLATE).map(([key]) => key);
      const isMarked = key => marked.some(mark => mark === '' || key === mark || key.startsWith(`${mark}.`));
      const there = texts.map(([key]) => key).filter(key => !marked.includes(key));

      const place = `shared/locales/${language}/${file}`;
      const missing = english.filter(key => !there.includes(key) && !isMarked(key));
      assert.deepEqual(missing, [], `${place} lacks them; if you do not speak ${language}, write '${TO_TRANSLATE}'`);
      const leftOver = there.filter(key => !english.includes(key));
      assert.deepEqual(leftOver, [], `${place} has them, and English has not`);
      toTranslate.push(...marked.map(mark => (mark ? `${mark} in ${file}` : `all of ${file}`)));
    }
    if (language === 'en') assert.deepEqual(toTranslate, [], 'English stands in for the others');
    if (toTranslate.length) t.diagnostic(`${language}, to translate: ${toTranslate.join(', ')}`);
  });
}

test('the sign-in page is complete in every language, for no other stands in there', async () => {
  for (const language of fs.readdirSync(LOCALES)) {
    const texts = listOf(await textsOf(language, 'sign_in.js')).map(([, text]) => text);
    assert.ok(!texts.includes(TO_TRANSLATE), `shared/locales/${language}/sign_in.js`);
  }
});

test('every effect has its texts, and no text is left over', async () => {
  const texts = await textsOf('en', 'effects.js');
  const ids = [...EFFECTS.map(effect => effect.id), ...RECIPES.map(recipe => recipe.id), 'r-new'];
  for (const id of ids) {
    assert.ok(texts[id]?.title, `${id} needs shared/locales/en/effects.js`);
    assert.ok(texts[id].text, `${id} needs shared/locales/en/effects.js`);
  }
  const leftOver = Object.keys(texts).filter(id => !ids.includes(id));
  assert.deepEqual(leftOver, []);
});

test('until a text is translated, the page shows the English one', async t => {
  const texts = await textsOf('hu', 'effects.js');
  const { candles } = texts;
  t.after(() => Object.assign(texts, { candles }));
  globalThis.document ??= { documentElement: {} };
  const i18n = await import('../frontend/ui/i18n.js');
  await i18n.use('hu');
  const english = (await textsOf('en', 'effects.js')).candles.title;
  assert.notEqual(i18n.t('effects.candles.title'), english);
  Object.assign(texts, { candles: { ...candles, title: TO_TRANSLATE } });
  assert.equal(i18n.t('effects.candles.title'), english);
  Object.assign(texts, { candles: TO_TRANSLATE });
  assert.equal(i18n.t('effects.candles.title'), english);
});
