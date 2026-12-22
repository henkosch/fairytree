/* The effect editor without a browser: its examples and lessons are good, our
 * own effects can be opened in it, and what it does to a text is right. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { drawing, flashes, load, loadOwn, pointsOf } from '../player/effects.js';
import { effectsOf } from '../player/own-files.js';
import { flips, light, movement, proper, treeOf } from '../tools/measure.js';
import { EXAMPLES, LESSONS } from '../web/app/panels/code/lists.js';
import { LARGEST, packCode, unpackCode } from '../web/app/panels/code/links.js';
import { explain, missingHelper } from '../web/app/panels/code/problems.js';
import { countingLoops, fileOf, foreignImport, importing, importsEnd, patched, settingsInto, standingAlone, titleIn, titleInto, unsteady } from '../web/app/panels/code/source.js';
import { dropWork, fileName, keepWork, works } from '../web/app/panels/code/works.js';
import { check } from '../web/app/panels/code/checks.js';
import { checkFrame } from '../web/app/frame-check.js';
import { codeIn } from '../web/app/settings.js';
import * as helpers from '../web/effects/helpers.js';
import { EFFECTS } from '../web/effects/index.js';
import en from '../web/locales/en/code.js';
import own from '../web/locales/en/own.js';

const WEB = path.join(import.meta.dirname, '..', 'web'), read = async name => fs.readFileSync(path.join(WEB, name), 'utf8').replaceAll('\r', '');
const use = async (text, name = 'x') => { const [code] = effectsOf({ [name + '.js']: text }, '/nowhere/effects'); await loadOwn(code); return code.id; };
const change = (text, one) => (one ? patched(text, [one].flat()) : text);

test('the examples are as good as the guide asks for, on other trees too, and those of the guide are the same', { timeout: 60000 }, async () => {
  assert.deepEqual(fs.readdirSync(path.join(WEB, 'effects', 'examples')).sort(), EXAMPLES.map(n => n + '.js').sort());
  const guide = fs.readFileSync(path.join(WEB, '..', 'AGENTS.md'), 'utf8').replaceAll('\r', ''), named = [...guide.matchAll(/```js\n\/\/ data\/effects\/(\w+)\.js\n([^]*?)```/g)];
  assert.equal(named.length, 3);
  for (const [, name, text] of named) assert.equal(await read(`effects/examples/${name}.js`), text, name);
  for (const tree of ['living', '1x60']) {
    await load(treeOf(tree));
    for (const name of EXAMPLES) {
      const id = await use(await read(`effects/examples/${name}.js`), name), draw = drawing(id, {}, 1), frames = Array.from({ length: 20 * 30 }, (_, f) => draw(5 + f / 30).flat());
      assert.ok(frames.every(f => proper(f, pointsOf(1))), name);
      assert.ok(flips(frames) / 20 * 200 / pointsOf(1) < 5, `${name} flickers`);
      assert.ok(movement(frames, 30, 15) > 0.18, `${name} moves ${movement(frames, 30, 15)}`);
      assert.ok(light(frames) > 5 && light(frames) < 50, `${name} light ${light(frames)}`);
      if (tree === 'living') assert.equal(await flashes(id, {}, 10), false, name);
    }
  }
});

test('every lesson works and does not flash', async () => {
  await load(null);
  assert.equal(fs.readdirSync(path.join(WEB, 'effects', 'lessons')).length, LESSONS);
  for (let n = 1; n <= LESSONS; n++) {
    const id = await use(await read(`effects/lessons/${n}.js`), 'lesson_' + n);
    assert.ok(proper(drawing(id, {}, 1)(3).flat(), pointsOf(1)));
    assert.equal(await flashes(id, {}, 10), false, `lesson ${n}`);
  }
});

test('each of our effects opens as a file that stands alone and draws the same', { timeout: 60000 }, async () => {
  await load(null);
  let opened = 0;
  for (const { id } of EFFECTS) {
    const file = await fileOf(id, read);
    if (file.includes('/tools/')) continue;
    const text = await standingAlone(id, file, { read, helpers: Object.keys(helpers), title: { en: 'It\'s "mine"', hu: 'Ez az' } });
    assert.doesNotMatch(text, /from '\.|^export (?!default \{)/m, id);
    const mine = await use(text, 'copy_' + id);
    for (const string of [1, 2]) for (const t of [0, 7.3]) assert.deepEqual(drawing(mine, {}, string)(t), drawing(id, {}, string)(t), id);
    opened++;
  }
  assert.ok(opened > 60);
});

test('a helper gets into the import line once, whatever that looks like', () => {
  const good = "import { a, geo as g } from 'magic-fairy-tree';\nx();\n";
  assert.equal(change(good, importing(good, ['glow'])), "import { a, geo as g, glow } from 'magic-fairy-tree';\nx();\n");
  assert.equal(importing(good, ['a', 'geo']), null);
  assert.equal(change('x();\n', importing('x();\n', ['glow'])), "import { glow } from 'magic-fairy-tree';\nx();\n");
  assert.equal(change("import {\n  a,\n} from 'magic-fairy-tree';", importing("import {\n  a,\n} from 'magic-fairy-tree';", ['b'])), "import { a, b } from 'magic-fairy-tree';");
  assert.deepEqual([foreignImport(good), foreignImport(good + "import x from './x.js';")], [null, 3]);
  assert.deepEqual([importsEnd('x();'), importsEnd(good)], [0, good.indexOf('\n')]);
});

test('tuned settings are written into the text, and only where they stand', () => {
  const text = "const D = { speed: 1.5, lean: -0.5, sky: [0, 1, 12], 'odd': 1, made: 2 * 3 };\nexport default { title: 'speed: 9', defaults: D, colors: () => [] };";
  const values = { speed: 2, lean: 0.25, sky: [9, 8, 7], odd: 3, made: 7, unknown: 1 };
  assert.equal(change(text, settingsInto(text, values)), "const D = { speed: 2, lean: 0.25, sky: [9, 8, 7], 'odd': 3, made: 2 * 3 };\nexport default { title: 'speed: 9', defaults: D, colors: () => [] };");
  assert.deepEqual(settingsInto(text, { speed: 1.5 }), []);
  for (const broken of ['', 'export default {', 'export default { defaults: { speed: } }', 'const x = 1;']) assert.deepEqual(settingsInto(broken, values), [], broken);
});

test('the title in the code and the name in the field are the same thing', () => {
  const both = "export default { title: { en: 'It\\'s', hu: \"Az \" }, colors: () => [] };", plain = "export default { title: 'One', colors: () => [] };", none = 'export default {\n  colors: () => [],\n};';
  assert.deepEqual([titleIn(both, 'en'), titleIn(both, 'hu'), titleIn(both, 'de'), titleIn(plain, 'hu'), titleIn(none, 'en'), titleIn('x', 'en'), titleIn('export default { title: x };', 'en')], ["It's", 'Az ', "It's", 'One', null, null, null]);
  for (const [text, language] of [[both, 'en'], [both, 'hu'], [plain, 'hu'], [none, 'en']]) for (const title of ["Tom's \\ \"star\"", 'Őszi köd', '']) assert.equal(titleIn(change(text, titleInto(text, title, language)), language), title);
  assert.equal(change(none, titleInto(none, 'Two', 'en')), "export default {\n  title: 'Two',\n  colors: () => [],\n};");
  for (const text of ['', 'export default {', 'const a = 1;', 'export default { title: x };']) if (titleInto(text, 'x', 'en')) assert.equal(titleIn(change(text, titleInto(text, 'x', 'en')), 'en'), 'x', text);
  assert.equal(titleInto('export default { title: x };', 'Two', 'en'), null);
});

test('chance and clocks that would tear the strings apart are found, and only those', () => {
  assert.deepEqual(unsteady('a;\nconst x = Math.random();'), { name: 'Math.random', line: 2, clock: false });
  assert.deepEqual([unsteady('new Date()').name, unsteady('Date.now()').clock, unsteady('performance.now()').clock], ['new Date', true, true]);
  for (const fine of ['Random(p.seed).random()', '// Math.random()', "const s = 'Date.now()';", 'Math.round(1)', '']) assert.equal(unsteady(fine), null);
});

test('two tabs with the same effect: nothing is written over', () => {
  let stored = null;
  globalThis.localStorage = { getItem: () => stored, setItem: (name, v) => { stored = v; } };
  const first = { key: 'a', name: 'One', text: '1', mine: true };
  assert.equal(keepWork(first), true);
  const [second] = works();                       // the other tab opens it
  first.text = '11';
  assert.equal(keepWork(first), true);
  first.text = '111';
  assert.equal(keepWork(first), true, 'one after the other is no quarrel');
  second.name = 'Two';
  assert.equal(keepWork(second), 'beside');
  assert.notEqual(second.key, 'a');
  assert.deepEqual(works().map(w => [w.name, w.text]), [['Two', '1'], ['One', '111']]);
  second.text = '2';
  assert.equal(keepWork(second), true);
  dropWork('a');
  assert.equal(keepWork(first), true, 'deleted over there, but still worked on here');
  assert.equal(works().length, 2);
  stored = '{"works":[5,null,{"key":"x"}]}';
  assert.deepEqual(works(), []);
  globalThis.localStorage.setItem = () => { throw new Error('full'); };
  assert.equal(keepWork({ key: 'b', name: '', text: '', mine: true }), false);
  delete globalThis.localStorage;
});

test('a tree that stays dark, and a colour with a number missing, are called what they are', async () => {
  const box = { leds: [200, 200], frames: async (from, count) => ({ ms: 1, frames: new Uint8Array(3 * 400 * count) }) };
  assert.deepEqual(await check(box, {}, { told() {} }), [{ key: 'light', value: 0, verdict: 'dark' }]);
  const reason = px => { try { checkFrame([px], 1, 2); return null; } catch (e) { return e.known.reason; } };
  assert.deepEqual([reason([1, 2, 3]), reason([1, 2, NaN]), reason([1, 2]), reason([1, 2, 300])], [null, 'number_missing', 'no_colour', 'no_colour']);
});

test('the loop that never ends says its line, the others do not mind being counted', async () => {
  const run = async text => { const { default: f } = await import('data:text/javascript,' + encodeURIComponent(countingLoops(text))); try { return f(); } catch (e) { return e.loop; } };
  assert.equal(await run('export default () => {\n  let n = 0;\n  for (const x of [1, 2, 3])\n    for (let i = 0; i < 3; i++) n += x;\n  do n++; while (n < 30);\n  while (n < 40) { if (n % 2) { n += 3; continue; } n++; }\n  return n;\n};'), 42);
  assert.equal(await run('export default () => {\n  let n = 0;\n  while (n >= 0) {\n    for (let i = 0; i < 9; i++) n++;\n  }\n};'), 3);
  assert.equal(await run('export default () => {\n  for (let k = 0; k < 2; k++)\n    for (;;) ;\n};'), 3);
  assert.equal(countingLoops('a\nb\nfor (;;) {\n}\n').split('\n').length, 5);
});

test('a program goes into a link and comes back, and a bad link harms nobody', async () => {
  const text = await read('effects/examples/lost_star.js') + '// árvíztűrő 🎄\n', word = await packCode(text);
  assert.ok(word.length < 3000 && codeIn('#code=' + word) === word && codeIn(`#code=${word}&tree=slim`) === word);
  assert.equal(await unpackCode(word), text);
  assert.equal(await packCode(Array.from({ length: 30000 }, (_, k) => (k * 7919 % 65521).toString(36)).join(' ')), null, 'too long');
  const bomb = Buffer.from(await new Response(new Blob(['a'.repeat(LARGEST * 40)]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()).toString('base64url');
  assert.ok(bomb.length < 12000);
  for (const bad of [bomb, 'xx', word.slice(0, -20), word.slice(5), '', 'a'.repeat(20000), '*']) assert.equal(await unpackCode(bad), null);
  for (const hash of ['', '#show=sea', '#code=', '#code=a b', '#code=<b>']) assert.equal(codeIn(hash), null);
});

test('mistakes are explained in plain words, whichever browser found them', () => {
  const look = key => key.split('.').slice(1).reduce((o, k) => o[k], en), t = (key, values = {}) => (key.startsWith('own.') ? own[key.slice(4)] : look(key)).replace(/\{(\w+)\}/g, (all, name) => values[name] ?? all), has = key => key.slice(4) in own;
  const said = message => explain({ message }, t, has), is = (kind, name, ...messages) => { for (const m of messages) assert.equal(said(m), t(`code.wrong.${kind}`, { name }), m); };
  is('unknown', 'foo', 'foo is not defined', "Can't find variable: foo");
  is('not_imported', 'glow', 'glow is not defined', "Can't find variable: glow");
  assert.deepEqual([missingHelper({ message: 'glow is not defined' }), missingHelper({ message: "Can't find variable: foo" }), missingHelper({})], ['glow', null, null]);
  is('of_nothing', 'x', "undefined is not an object (evaluating 'L.a.x')", "Cannot read properties of undefined (reading 'x')", 'can\'t access property "x", L.a is undefined');
  is('no_function', 'foo', 'foo is not a function', "foo is not a function. (In 'foo()', 'foo' is undefined)");
  is('no_export_named', 'glwo', "The requested module 'blob:null/1' does not provide an export named 'glwo'", 'The requested module \'blob:null/1\' doesn\'t provide an export named: \'glwo\'', "Importing binding name 'glwo' is not found.");
  is('twice', 'a', "Identifier 'a' has already been declared", 'redeclaration of const a', "Cannot declare a const variable twice: 'a'.");
  is('constant', '', 'Assignment to constant variable.', "invalid assignment to const 'a'", 'Attempted to assign to readonly property.');
  is('deep', '', 'Maximum call stack size exceeded', 'too much recursion', 'Maximum call stack size exceeded.');
  is('end', '', 'Unexpected end of input', 'missing } after function body');
  is('bracket', '', 'missing ) after argument list', "Unexpected token ')'");
  is('text', '', 'Invalid or unexpected token', "'' string literal contains an unescaped line break", 'Unexpected EOF');
  is('token', '', "Unexpected token ']'", 'Unexpected identifier \'b\'', "expected expression, got ']'", "Unexpected token ']'. Expected an expression.");
  assert.equal(said('My own words.'), 'My own words.');
  assert.equal(explain({ loop: true, line: 3 }, t, has), en.wrong.loop);
  assert.equal(explain({ reason: 'dark', values: {}, message: 'x' }, t, has), 'It stays dark');
});

test('a file gets a name that data/effects takes', () => {
  assert.deepEqual(['Két veréb!', 'Bevezető, 3. lépés', '  ', '123', 'x'.repeat(90), '-own-'].map(fileName), ['ket_vereb.js', 'bevezeto_3_lepes.js', 'my_effect.js', '123.js', 'x'.repeat(40) + '.js', 'own.js']);
});
