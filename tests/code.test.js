/* The effect editor without a browser: its examples and lessons are good, our
 * own effects can be opened in it, and what it does to a text is right. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { drawing, flashes, load, loadOwn, pointsOf, strings } from '../player/effects.js';
import { effectsOf } from '../player/own-files.js';
import { flips, light, movement, proper, treeOf } from '../tools/measure.js';
import { ALL, CALLBACKS, EXAMPLES, LESSONS, NAMES } from '../web/app/panels/code/lists.js';
import { argumentNames, callAt, coloursIn, commentsOf, defaultsIn, meaningAt, newLines, ownNames, parse, translated, wordsOf } from '../web/app/panels/code/meaning.js';
import { SOLUTIONS, TASKS } from '../web/app/panels/code/tasks.js';
import { LARGEST, packCode, unpackCode } from '../web/app/panels/code/links.js';
import { explain, missingHelper } from '../web/app/panels/code/problems.js';
import { countingLoops, fileOf, foreignImport, importing, importsEnd, patched, settingsInto, standingAlone, titleIn, titleInto, unsteady } from '../web/app/panels/code/source.js';
import { dropWork, endedBadly, fileName, keepWork, starting, wentWell, works } from '../web/app/panels/code/works.js';
import { check } from '../web/app/panels/code/checks.js';
import { checkFrame } from '../web/app/frame-check.js';
import { codeIn } from '../web/app/settings.js';
import * as helpers from '../web/effects/helpers.js';
import { EFFECTS } from '../web/effects/index.js';
import en from '../web/locales/en/code.js';
import own from '../web/locales/en/own.js';
import enWords from '../web/locales/en/helpers.js';
import huWords from '../web/locales/hu/helpers.js';
import huComments from '../web/locales/hu/comments.js';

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

test('the list of the helpers is true: their arguments, what is put in, the examples, and the guide', () => {
  const real = { time: 12.3, settings: { string: 1 }, number: 40, index: 40, place: helpers.strings[0][40] };
  const guide = fs.readFileSync(path.join(WEB, '..', 'AGENTS.md'), 'utf8'), table = guide.slice(guide.indexOf('### The helpers'), guide.indexOf('### What the real tree'));
  assert.deepEqual([...NAMES].sort(), Object.keys(helpers).sort());
  for (const [name, { args, fill, example }] of Object.entries(ALL)) {
    assert.equal(typeof helpers[name] === 'function', !!args, name);
    if (args) {
      const own = `(${helpers[name]})`, list = parse(own).firstChild.firstChild.firstChild.nextSibling;                    // the function in its brackets
      const count = list.getChild('ParamList').getChildren('VariableDefinition').length;
      assert.deepEqual([args.length, fill.length], [count, count], name);
      const written = `${name}(${args.map(arg => (arg === 'colourOf' ? `(${CALLBACKS[name].join(', ')}) => colour` : arg)).join(', ')})`;
      assert.ok(table.includes('`' + written + '`'), 'AGENTS.md needs ' + written);
    }
    assert.ok(example.split('\n').length <= 3 && new RegExp(`\\b${name}\\b`).test(example), name);
    const out = new Function(...NAMES, ...Object.keys(real), example)(...NAMES.map(n => helpers[n]), ...Object.values(real));
    if (/^return /m.test(example)) assert.ok(proper(out.flat(), helpers.strings[0].length), `the example of ${name}`);
  }
});

test('each step explains every word that is new in it, in both languages, and uses no short names', async () => {
  const known = new Set(), used = new Set();
  for (let n = 1; n <= LESSONS; n++) {
    const text = await read(`effects/lessons/${n}.js`), words = wordsOf(text).filter(word => !known.has(word));
    for (const word of words) {
      for (const { helpers: ours, words: all, math, lesson } of [enWords, huWords]) assert.ok(ours[word] || all[word === '...' ? 'spread' : word] || lesson[word] || math[word.replace('Math.', '')], `step ${n}: ${word}`);
      if (enWords.lesson[word]) used.add(word);
      known.add(word);
    }
    assert.deepEqual(ownNames(text).filter(name => name.length < 3), [], `step ${n}`);
    // Whoever reads the task needs the names in it: they stand in the code, or the text gives them.
    for (const locale of [en, (await import('../web/locales/hu/code.js')).default]) assert.ok(locale.lessons[n].task && locale.lessons[n].text.length < 700);
  }
  for (const { lesson } of [enWords, huWords]) assert.deepEqual(Object.keys(lesson).sort(), [...used].sort());
  for (const name of EXAMPLES) assert.deepEqual(ownNames(await read(`effects/examples/${name}.js`)).filter(one => one.length < 2 && !['x', 'y', 'z'].includes(one)), [], name);
});

test('a task is solved by what the tree shows, whichever way that came about', { timeout: 60000 }, async () => {
  const LAST = '    return settle(picture);', another = line => [LAST, `${line}\n${LAST}`];
  /** Other ways to try: [what becomes what, what is said about it]. */
  const ways = {
    1: [[['[255, 90, 8]', '[255, 0, 255]'], true], [['[255, 90, 8]', '[90, 10, 200]'], true], [['() => [255, 90, 8]', '() => rgb(130, 0, 200)'], true], [['[255, 90, 8]', '[0, 50, 255]'], 'now_purple'], [['[255, 90, 8]', '[0, 255, 0]'], false]],
    2: [[['[255 * (1 - height), 0, 200 * height]', 'lerp3([0, 0, 255], [255, 0, 0], height)'], true], [['200 * height]', '100 * height]'], 'swap'], [['[255 * (1 - height), 0, 200 * height]', '[200, 0, 200]'], false]],
    3: [[['time / 3', 'time * 0.15'], true], [['time / 3', 'time / 8'], true], [['time / 3', 'time * 2'], 'larger_number']],
    4: [[['** 3', '** 5'], true], [['** 3', '** 9'], true], [['0.3 + 0.5', '0.4 + 0.5'], false], [['** 3', '** 2'], 'larger_power'], [['** 3', '* 0'], 'none_left']],
    5: [[another('    glow(picture, geo(settings), onSurface(-2, 9), 1.5, [0, 200, 60], 1);'), true], [another('    glow(picture, geo(settings), onSurface(1.6, 9), 2, [255, 150, 30], 1);'), 'other_side']],
    6: [[another('    glow(picture, geo(settings), onSurface(0.9 * time - 0.9, 3 + 20 * noise(1, time / 4 - 0.25)), 1.4, [255, 150, 30], 1);'), true], [another('    glow(picture, geo(settings), onSurface(0.9 * (time + 1), 3 + 20 * noise(1, (time + 1) / 4)), 1.6, [255, 150, 30], 1);'), 'behind']],
    7: [[SOLUTIONS[7][0], 'paint_tail'], [another('    glow(picture, geo(settings), onSurface(2, 10), 2, [0, 200, 0], 1);'), false]],
  };
  const all = Object.keys(helpers).join(', ');
  let count = 0;
  for (const tree of ['living', '1x100', '2x150']) {
    await load(treeOf(tree));
    const places = strings().flat(), numbers = strings().map((_, k) => k + 1);
    const pictures = async (text, times) => {
      const [code] = effectsOf({ [`task_${++count}.js`]: text.replace(/^import .*/, `import { ${all} } from 'magic-fairy-tree';`) }, '/nowhere/effects'), { effect } = await loadOwn(code);
      return { defaults: effect.defaults, pictures: times.map(t => Uint8Array.from(numbers.flatMap(k => drawing(code.id, {}, k)(t).flat()))) };
    };
    for (const [n, { times, look }] of Object.entries(TASKS)) {
      const text = await read(`effects/lessons/${n}.js`), { pictures: original } = await pictures(text, times), said = async changed => look({ ...await pictures(changed, times), original, places });
      const become = (from, [a, b]) => { assert.equal(from.split(a).length, 2, `step ${n}: ${a}`); return from.replace(a, () => b); };
      assert.notEqual(await said(text), true, `step ${n} is not solved at the beginning`);
      assert.equal(await said(SOLUTIONS[n].reduce(become, text)), true, `the solution of step ${n}, ${tree}`);
      for (const [way, answer] of ways[n]) assert.equal(await said(become(text, way)), answer, `step ${n}, ${tree}: ${way[1]}`);
    }
  }
});

test('comments are read in the language of the page, and the code stays the same', async () => {
  const seen = new Set(), bare = text => { let out = text; for (const { from, to } of commentsOf(text).reverse()) out = out.slice(0, from) + out.slice(to); return out.replace(/\s+/g, ' '); };
  for (const file of [...EXAMPLES.map(n => `examples/${n}`), ...Array.from({ length: LESSONS }, (_, k) => `lessons/${k + 1}`)]) {
    const text = await read(`effects/${file}.js`), hungarian = translated(text, huComments);
    for (const { said } of commentsOf(text)) { assert.ok(huComments[said], `web/locales/hu/comments.js needs: ${said}`); seen.add(said); }
    assert.equal(bare(hungarian), bare(text), file);
    assert.deepEqual(commentsOf(hungarian).map(c => c.said), commentsOf(text).map(c => huComments[c.said]), file);
    assert.equal(translated(text, {}), text);
  }
  assert.deepEqual(Object.keys(huComments).filter(said => !seen.has(said)), [], 'left over');
});

test('the editor knows what stands where, whatever it is called', () => {
  const text = "import { glow } from 'magic-fairy-tree';\nconst D = { a_s: 1, sky: [1, 2, 3] };\nexport default { defaults: D, colors: (t, p) => { glow(out, G, p.a_s, 2 ** 3, Math.sin(t)); return paintBy(p, (h, a, L) => [h, 2, p.string]); } };", top = parse(text);
  const at = (word, by = 0) => { const found = meaningAt(text, top, text.indexOf(word) + by); return found && `${found.kind} ${found.name}`; };
  assert.deepEqual([at('t, p'), at('p) =>'), at('h, a'), at('L)'), at('p.string'), at('string]')], ['word time', 'word settings', 'word height', 'word place', 'word settings', 'word string']);
  assert.deepEqual([at('glow(out'), at('a_s, 2'), at('**'), at('sin('), at('export'), at('colors'), at("'magic", 3)], ['helper glow', 'setting a_s', 'word **', 'math sin', 'word export default', 'word colors', null]);
  assert.deepEqual([callAt(text, top, text.indexOf('2 **')), callAt(text, top, text.indexOf('[h'))], [{ name: 'glow', k: 3 }, null]);
  for (const [half, k] of [['glow(', 0], ['glow(picture, ', 1], ['x = { a: glow(b, [1, 2, 3], ', 2]]) assert.deepEqual(callAt(half, parse(half), half.length), { name: 'glow', k }, half);
  assert.equal(callAt('glow(a, b) + 1', parse('glow(a, b) + 1'), 14), null);
  assert.deepEqual([defaultsIn(text), argumentNames(text)], [{ a_s: '1', sky: '[1, 2, 3]' }, { time: 't', settings: 'p' }]);
  assert.deepEqual(coloursIn('[1, 2, 3], [1, 2], [300, 0, 0], [a, 0, 0], [0.5, 0, 0]', parse('[1, 2, 3], [1, 2], [300, 0, 0], [a, 0, 0], [0.5, 0, 0]')), [{ from: 0, to: 9, colour: [1, 2, 3] }]);
  assert.deepEqual(newLines("import { a } from 'x';\nf(1);\ng();\n", "import { a, b } from 'x';\nf(1);  // said\nh();\ng();\nh();\n"), [3, 5]);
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
  // Two that took the page down, one of them while its picture was made.
  stored = '{"works":[{"key":"a","text":"1"},{"key":"b","text":"2"},{"key":"c","text":"3"}],"running":"a"}';
  assert.equal(endedBadly('a'), true, 'noted by an older version');
  starting('b', { forPicture: true });
  starting('c', { forPicture: true }); wentWell('c');
  assert.deepEqual(['a', 'b', 'c'].map(endedBadly), [true, true, false], 'the picture of another one takes nothing back');
  wentWell();
  assert.deepEqual(['a', 'b'].map(endedBadly), [true, true], 'nor does an editor that started nothing');
  starting('a'); wentWell();
  assert.deepEqual(['a', 'b'].map(endedBadly), [false, true], 'started by hand, and it went well');
  keepWork({ key: 'b', name: 'B', text: '2', mine: true });
  assert.equal(endedBadly('b'), true, 'another name is no other program');
  keepWork({ key: 'b', name: 'B', text: '22', mine: true });
  assert.equal(endedBadly('b'), false);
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
