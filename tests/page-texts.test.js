/* Every text of the page is in shared/locales: none is missing, none is left
 * over, and none is written into the page itself. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { EFFECTS } from '../effects/index.js';
import { all as allPanels, textsOf } from '../frontend/panels/index.js';
import { FILES, LANGUAGES, has } from '../frontend/ui/i18n.js';
import * as i18n from '../frontend/ui/i18n.js';
import { named } from '../frontend/ui/setting-controls.js';
import { ALL, EXAMPLES, HELPERS, LESSONS, MATH, NAMES, SOUND, WORDS, needOf } from '../frontend/panels/code/lists.js';
import { PHRASES, keyOf } from '../frontend/panels/code/phrases.js';
import { GONE, KNOWN } from '../frontend/panels/code/problems.js';
import { TABS } from '../frontend/panels/code/tabs.js';
import { colours, numbers } from '../effects/engine/catalogue/settings.js';

const ROOT = path.join(import.meta.dirname, '..');
/** Our own code in a folder, without the texts themselves. */
const files = dir =>
  fs
    .readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter(f => f.isFile() && f.name.endsWith('.js'))
    .map(f => path.join(f.parentPath, f.name))
    .filter(file => !/[\\/](?:vendor|locales)[\\/]/.test(file));
const CODE = ['frontend', 'shared', 'effects/engine'].flatMap(folder => files(path.join(ROOT, folder)));
const page = fs.readFileSync(path.join(ROOT, 'frontend', 'index.html'), 'utf8');
const sources = [page, ...CODE.map(f => fs.readFileSync(f, 'utf8'))];
const texts = async (language, file) => (await import(`../shared/locales/${language}/${file}.js`)).default;
const keys = (o, at) =>
  Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? keys(v, `${at}.${k}`) : [`${at}.${k}`]));

// Effects' own names, and a tool's unit, are put together from pieces; they are checked below.
// The lab's are checked in lab.test.js, those of the music in music.test.js.
const COMPOSED =
  /^(tuning\.(unit|colours|settings)|lab\.(blocks|settings|options|blends|problems|palettes)|own|code\.(tabs|lessons|examples|groups|helps|needs|checks|wrong|instead|editor)|helpers|music\.effects)\./;
const panels = fs
  .readdirSync(path.join(ROOT, 'shared', 'locales', 'en'))
  .map(f => f.slice(0, -3))
  // These are the server's: for the sign-in page, and for Home Assistant.
  .filter(f => !['effects', 'sign_in', 'entities'].includes(f));
const literal = new RegExp(`(['"\`])((?:${panels.join('|')})\\.[a-z0-9_.]+)\\1`, 'g');
const used = new Set(sources.flatMap(s => [...s.matchAll(literal)].map(m => m[2])));

test('the languages offered are the ones there are', () => {
  const folders = fs.readdirSync(path.join(ROOT, 'shared', 'locales')).sort();
  assert.deepEqual(Object.keys(LANGUAGES).sort(), folders, 'each needs its line in LANGUAGES, frontend/ui/i18n.js');
});

test('no text is missing and none is left over', async () => {
  const there = new Set();
  for (const file of panels) for (const key of keys(await texts('en', file), file)) there.add(key);
  assert.deepEqual(
    [...used].filter(key => !there.has(key)),
    [],
    'used, but not in locales/en',
  );
  assert.deepEqual(
    [...there].filter(key => !COMPOSED.test(key) && !used.has(key)),
    [],
    'in locales/en, but not used',
  );
});

/** The files of a panel: its own, and all that these import, but not the list of the panels. */
function filesOf(start) {
  const found = new Set();
  const look = file => {
    if (found.has(file) || !file.endsWith('.js') || file === path.join(ROOT, 'frontend', 'panels', 'index.js')) return;
    found.add(file);
    const code = fs.readFileSync(file, 'utf8');
    for (const [, from] of code.matchAll(/(?:from|import)\s*\(?\s*'(\.[^']+)'/g)) look(path.resolve(path.dirname(file), from));
  };
  look(start);
  return [...found].filter(file => !file.includes(`${path.sep}vendor${path.sep}`));
}

test('a panel names all files of texts it needs, for after a reload it may be the first that opens', () => {
  const everything = new Proxy({}, { get: () => true });
  const missing = [];
  for (const id of allPanels(everything)) {
    const codes = filesOf(path.join(ROOT, 'frontend', 'panels', id, `${id}.js`)).map(file => fs.readFileSync(file, 'utf8'));
    // One that is large may be asked for by the panel itself.
    const asked = codes.flatMap(code => [...code.matchAll(/\bneed\('(\w+)'\)/g)].map(m => m[1]));
    const there = new Set([...FILES, ...textsOf(id), ...asked]);
    const keysIn = code => [...code.matchAll(literal)].map(m => m[2]);
    const lost = codes.flatMap(keysIn).filter(key => !there.has(key.split('.')[0]));
    missing.push(...new Set(lost.map(key => `${id}: ${key}`)));
  }
  assert.deepEqual(missing, [], 'their files belong into `texts`, frontend/panels/index.js');
});

test('every reason why a file of data/effects is not used has its text', async () => {
  const own =
    fs.readFileSync(path.join(ROOT, 'server', 'shows', 'own-effects.js'), 'utf8') +
    [
      'server/shows/own-effect-files.js',
      'player/drawing/trial.js',
      'shared/own-effects.js',
      'shared/frame-check.js',
      'shared/sandbox-answers.js',
      'effects/engine/lib/time.js',
      'player/drawing/sandbox.js',
      'player/drawing/line-protocol.js',
      'player/drawing/sandboxed/world.js',
      'player/drawing/sandboxed/main.js',
    ]
      .map(f => fs.readFileSync(path.join(ROOT, f), 'utf8'))
      .join('\n');
  const given = [
    ...own.matchAll(/(?:why|refusal|\bend)\('(\w+)'|reason: '(\w+)'|setTimeout\(run\.close, \w+, '(\w+)'/g),
  ].map(m => m[1] ?? m[2] ?? m[3]);
  assert.deepEqual([...new Set(given)].sort(), Object.keys(await texts('en', 'own')).sort());
});

test('the effect editor has its texts, and none is left over', async () => {
  const code = await texts('en', 'code');
  const names = list => Object.keys(list).sort();
  const said = list => [...new Set(list)].sort();
  const source = name => fs.readFileSync(path.join(ROOT, 'frontend', 'panels', name), 'utf8');
  assert.deepEqual(
    names(code.lessons),
    Array.from({ length: LESSONS }, (_, k) => String(k + 1)),
  );
  assert.deepEqual(names(code.examples), [...EXAMPLES].sort());
  assert.deepEqual(names(code.groups), names(HELPERS));
  assert.deepEqual(
    names(code.helps),
    said(
      [
        ...source('code/tasks.js').matchAll(/say\('(\w+)'/g),
        ...source('code/tutorial.js').matchAll(/key: '(\w+)'/g),
      ].map(m => m[1]),
    ),
  );
  assert.deepEqual(
    names(code.needs),
    said([...NAMES.flatMap(name => (ALL[name].args ?? []).map(arg => needOf(name, arg))), 'answer', 'return']),
  );
  assert.deepEqual(names(code.tabs), said(TABS));
  assert.deepEqual(names(code.checks), said([...source('code/checks.js').matchAll(/add\('(\w+)'/g)].map(m => m[1])));
  const wrong = [
    ...KNOWN.map(([kind]) => kind),
    ...[...source('code/problems.js').matchAll(/code\.wrong\.(\w+)'/g)].map(m => m[1]),
  ];
  assert.deepEqual(names(code.wrong), said(wrong));
  assert.deepEqual(names(code.instead), said(Object.values(GONE)));
  assert.deepEqual(names(code.editor), said(PHRASES.map(keyOf)));
});

test('every helper, argument and word has its meaning, and none is left over', async () => {
  const names = list => [...new Set(list)].sort();
  // The other languages have the same: locales.test.js.
  const { args, helpers, words, math, sound } = await texts('en', 'helpers');
  assert.deepEqual(names(Object.keys(helpers)), names(Object.keys(ALL)));
  assert.deepEqual(
    names(Object.keys(args)),
    names(Object.values(ALL).flatMap(one => [...(one.args ?? []), ...(one.fields ?? [])])),
  );
  for (const [name, one] of Object.entries(helpers)) {
    for (const arg of Object.keys(one.args ?? {})) assert.ok(ALL[name].args.includes(arg), `${name}: ${arg}`);
  }
  assert.deepEqual(names(Object.keys(words)), names(WORDS.map(word => (word === '...' ? 'spread' : word))));
  assert.deepEqual(names(Object.keys(math)), names(MATH));
  assert.deepEqual(names(Object.keys(sound)), names(SOUND));
});

test('no text is written into the page itself', () => {
  const SAME_EVERYWHERE = ['Magic Fairy Tree'];
  const body = page.slice(page.indexOf('<body>')).replace(/<!--.*?-->/gs, '');
  const said = [...body.matchAll(/>([^<>]*\p{L}[^<>]*)</gu)]
    .map(m => m[1].trim())
    .filter(s => !SAME_EVERYWHERE.includes(s));
  assert.deepEqual(said, []);
  assert.doesNotMatch(body, /(?:aria-label|title|placeholder|alt)="[^"]*\p{L}/u);
  for (const file of CODE) {
    const text = fs
      .readFileSync(file, 'utf8')
      .replace(/\/\*.*?\*\//gs, '')
      .replace(/^\s*\/\/.*$|\s\/\/ .*$/gm, '');
    assert.deepEqual(
      [...text.matchAll(/<(?:p|b|a|h\d|span|button|label|li)\b[^>]*>\s*(\p{L}[^<$]*)</gu)].map(m => m[1]),
      [],
      file,
    );
    if (!file.endsWith('i18n.js')) assert.doesNotMatch(text, /[áéíóöőúüű]/i, file);
  }
});

/** What an example of the effect editor exports, without its import: only its settings matter here. */
const own = async file =>
  (
    await import(
      'data:text/javascript,' +
        encodeURIComponent(
          fs
            .readFileSync(path.join(ROOT, 'effects', file + '.js'), 'utf8')
            .replace(/^import [^;]*;$/m, 'const TAU = 6.283;'),
        )
    )
  ).default;

test('no setting is called like a helper, or the code of the effect says one word for two things', () => {
  const alike = EFFECTS.flatMap(({ id, defaults }) =>
    Object.keys(defaults)
      .filter(name => NAMES.includes(name))
      .map(name => `${id}: ${name}`),
  );
  assert.deepEqual(alike, []);
});

test('every setting of every effect has a name, and no name is left over', async () => {
  await i18n.need('tuning');
  const known = await texts('en', 'tuning');
  const named_ = { colours: new Set(), settings: new Set() };
  const note = (kind, key) => {
    const unit = kind === 'settings' ? /_(per_s|s|leds|deg)$/ : /$^/;
    const base = key.replace(unit, '').replace(/_\d+$/, '');
    named_[kind].add(base);
    if (/_\d+$/.test(key) && has(`tuning.${kind}.${base}_one`)) named_[kind].add(`${base}_one`);
    assert.ok(has(`tuning.${kind}.${base}`), `locales/en/tuning.js, ${kind}: ${base}`);
    assert.ok(has(`tuning.unit.${named(key, kind).unit}`));
  };
  const written = [
    ...EXAMPLES.map(n => `examples/${n}`),
    ...Array.from({ length: LESSONS }, (_, k) => `lessons/${k + 1}`),
  ];
  for (const e of [
    ...EFFECTS,
    ...(await Promise.all(written.map(async file => ({ defaults: {}, ...(await own(file)) })))),
  ]) {
    colours(e.defaults).forEach(k => note('colours', k));
    numbers(e.defaults)
      .filter(k => k !== 'bpm' && k !== 'tempo')
      .forEach(k => note('settings', k));
  }
  for (const kind of ['colours', 'settings'])
    assert.deepEqual(
      Object.keys(known[kind]).filter(k => !named_[kind].has(k)),
      [],
      kind,
    );
});

test('a setting is called by its name and unit, and an unknown one by its own', async () => {
  await i18n.need('tuning');
  assert.deepEqual(named('burn_min_s', 'settings'), { name: 'Shortest burning', unit: 's' });
  assert.deepEqual(named('stripe_3', 'colours'), { name: 'Stripe 3', unit: 'none' });
  assert.deepEqual([named('arm', 'colours').name, named('arm_1', 'colours').name], ['Arms', 'Arm 1']);
  assert.deepEqual(named('speed_leds', 'settings'), { name: 'Speed', unit: 'leds_per_s' });
  assert.deepEqual(named('odd_thing_leds', 'settings'), { name: 'Odd thing', unit: 'leds' });
});
