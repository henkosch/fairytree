import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { EFFECTS } from '../web/effects/index.js';
import { RECIPES } from '../web/effects/recipes/index.js';

const LOCALES = path.join(import.meta.dirname, '..', 'web', 'locales');
const load = async file => (await import(pathToFileURL(file).href)).default;
const keys = (o, at = '') =>
  Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? keys(v, `${at}${k}.`) : [at + k]));

for (const language of fs.readdirSync(LOCALES)) {
  test(`${language} has the same texts as English`, async () => {
    for (const file of fs.readdirSync(path.join(LOCALES, 'en'))) {
      const en = await load(path.join(LOCALES, 'en', file));
      const other = await load(path.join(LOCALES, language, file));
      assert.deepEqual(keys(other).sort(), keys(en).sort(), `${language}/${file}`);
    }
  });
}

test('every effect has its texts, and no text is left over', async () => {
  const texts = await load(path.join(LOCALES, 'en', 'effects.js'));
  const ids = [...EFFECTS.map(e => e.id), ...RECIPES.map(r => r.id), 'r-new'];
  assert.deepEqual(Object.keys(texts).sort(), ids.sort());
  for (const id of ids) assert.ok(texts[id].title && texts[id].text, id);
});
