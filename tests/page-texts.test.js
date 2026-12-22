/* Every text of the page is in web/locales: none is missing, none is left
 * over, and none is written into the page itself. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { EFFECTS } from '../web/effects/index.js';
import { LANGUAGES, has, t } from '../web/app/i18n.js';
import * as i18n from '../web/app/i18n.js';
import { named } from '../web/app/tuning.js';
import { colours, numbers } from '../web/app/settings.js';

const WEB = path.join(import.meta.dirname, '..', 'web');
const files = dir => fs.readdirSync(dir, { withFileTypes: true, recursive: true }).filter(f => f.isFile() && f.name.endsWith('.js')).map(f => path.join(f.parentPath, f.name));
const page = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');
const sources = [page, ...files(path.join(WEB, 'app')).map(f => fs.readFileSync(f, 'utf8'))];
const texts = async (language, file) => (await import(`../web/locales/${language}/${file}.js`)).default;
const keys = (o, at) => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? keys(v, `${at}.${k}`) : [`${at}.${k}`]));

// Effects' own names, and a tool's unit, are put together from pieces; they are checked below.
// The lab's are checked in lab.test.js.
const COMPOSED = /^(tuning\.(unit|colours|settings)|lab\.(blocks|settings|options|blends|problems|palettes)|own)\./;
const panels = fs.readdirSync(path.join(WEB, 'locales', 'en')).map(f => f.slice(0, -3)).filter(f => !['effects', 'sign_in'].includes(f));
const literal = new RegExp(`(['"\`])((?:${panels.join('|')})\\.[a-z0-9_.]+)\\1`, 'g');
const used = new Set(sources.flatMap(s => [...s.matchAll(literal)].map(m => m[2])));

test('the languages offered are the ones there are', () => {
  assert.deepEqual(Object.keys(LANGUAGES).sort(), fs.readdirSync(path.join(WEB, 'locales')).sort());
});

test('no text is missing and none is left over', async () => {
  const there = new Set();
  for (const file of panels) for (const key of keys(await texts('en', file), file)) there.add(key);
  assert.deepEqual([...used].filter(key => !there.has(key)), [], 'used, but not in locales/en');
  assert.deepEqual([...there].filter(key => !COMPOSED.test(key) && !used.has(key)), [], 'in locales/en, but not used');
});

test('every reason why a file of data/effects is not used has its text', async () => {
  const own = fs.readFileSync(path.join(WEB, '..', 'server', 'own-effects.js'), 'utf8') + ['own-files.js', 'trial.js'].map(f => fs.readFileSync(path.join(WEB, '..', 'player', f), 'utf8')).join('\n');
  const given = [...own.matchAll(/(?:why|refusal)\('(\w+)'|setTimeout\(stop, \w+, '(\w+)'/g)].map(m => m[1] ?? m[2]);
  assert.deepEqual([...new Set(given)].sort(), Object.keys(await texts('en', 'own')).sort());
});

test('no text is written into the page itself', () => {
  const NAMES = ['Magic Fairy Tree'];             // the same in every language
  const body = page.slice(page.indexOf('<body>')).replace(/<!--.*?-->/gs, '');
  const said = [...body.matchAll(/>([^<>]*\p{L}[^<>]*)</gu)].map(m => m[1].trim()).filter(s => !NAMES.includes(s));
  assert.deepEqual(said, []);
  assert.doesNotMatch(body, /(?:aria-label|title|placeholder|alt)="[^"]*\p{L}/u);
  for (const file of files(path.join(WEB, 'app'))) {
    const code = fs.readFileSync(file, 'utf8').replace(/\/\*.*?\*\//gs, '').replace(/^\s*\/\/.*$|\s\/\/ .*$/gm, '');
    assert.deepEqual([...code.matchAll(/<(?:p|b|a|h\d|span|button|label|li)\b[^>]*>\s*(\p{L}[^<$]*)</gu)].map(m => m[1]), [], file);
    if (!file.endsWith('i18n.js')) assert.doesNotMatch(code, /[áéíóöőúüű]/i, file);
  }
});

test('every setting of every effect has a name, and no name is left over', async () => {
  await i18n.need('tuning');
  const known = await texts('en', 'tuning'), named_ = { colours: new Set(), settings: new Set() };
  const note = (kind, key) => {
    const unit = kind === 'settings' ? /_(per_s|s|leds|deg)$/ : /$^/, base = key.replace(unit, '').replace(/_\d+$/, '');
    named_[kind].add(base);
    assert.ok(has(`tuning.${kind}.${base}`), `locales/en/tuning.js, ${kind}: ${base}`);
    assert.ok(has(`tuning.unit.${named(key, kind, t).unit}`));
  };
  for (const e of EFFECTS) {
    colours(e.defaults).forEach(k => note('colours', k));
    numbers(e.defaults).filter(k => k !== 'bpm' && k !== 'tempo').forEach(k => note('settings', k));
  }
  for (const kind of ['colours', 'settings']) assert.deepEqual(Object.keys(known[kind]).filter(k => !named_[kind].has(k)), [], kind);
});

test('a setting is called by its name and unit, and an unknown one by its own', async () => {
  await i18n.need('tuning');
  assert.deepEqual(named('burn_min_s', 'settings', t), { name: 'Shortest burning', unit: 's' });
  assert.deepEqual(named('stripe_3', 'colours', t), { name: 'Stripe 3', unit: 'none' });
  assert.deepEqual(named('odd_thing_leds', 'settings', t), { name: 'Odd thing', unit: 'leds' });
});
