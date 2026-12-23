/* The effect editor without a browser: its examples and lessons are good, our
 * own effects can be opened in it, and what it does to a text is right. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { drawingOf, effectOf } from './help/own-text.js';
import { flips, light, movement, proper, treeOf } from '../tools/measure.js';
import { ALL, CALLBACKS, EXAMPLES, LESSONS, NAMES, OPTIONAL } from '../web/app/panels/code/lists.js';
import {
  afterReturn,
  argumentNames,
  callAt,
  coloursIn,
  commentsOf,
  defaultsIn,
  fieldAt,
  meaningAt,
  misfits,
  newLines,
  ownNames,
  parse,
  translated,
  wordsOf,
} from '../web/app/panels/code/meaning.js';
import { SOLUTIONS, TASKS } from '../web/app/panels/code/tasks.js';
import { LARGEST, packCode, unpackCode } from '../web/app/panels/code/links.js';
import { explain, isUnknown, misfit, missingHelper } from '../web/app/panels/code/problems.js';
import {
  countingLoops,
  fileOf,
  foreignImport,
  imported,
  importing,
  importsEnd,
  patched,
  settingsInto,
  standingAlone,
  titleIn,
  titleInto,
  unsteady,
} from '../web/app/panels/code/source.js';
import {
  dropWork,
  endedBadly,
  fileName,
  isHomeless,
  keepWork,
  starting,
  wentWell,
  works,
} from '../web/app/panels/code/works.js';
import { check } from '../web/app/panels/code/checks.js';
import { checkFrame } from '../web/shared/frame-check.js';
import { codeIn } from '../web/shared/settings.js';
import * as helpers from '../web/effects/helpers.js';
import { strings, useTree } from '../web/effects/draw.js';
import { EFFECTS } from '../web/effects/index.js';
import { flashes } from '../web/shared/flashing.js';
import livingRoom from '../web/trees/living_room.js';
import en from '../web/locales/en/code.js';
import own from '../web/locales/en/own.js';
import enWords from '../web/locales/en/helpers.js';
import huWords from '../web/locales/hu/helpers.js';
import huComments from '../web/locales/hu/comments.js';

const WEB = path.join(import.meta.dirname, '..', 'web');
const read = async name => fs.readFileSync(path.join(WEB, name), 'utf8').replaceAll('\r', '');
const change = (text, one) => (one ? patched(text, [one].flat()) : text);

test(
  'the examples are as good as the guide asks for, on other trees too, and those of the guide are the same',
  { timeout: 60000 },
  async () => {
    assert.deepEqual(fs.readdirSync(path.join(WEB, 'effects', 'examples')).sort(), EXAMPLES.map(n => n + '.js').sort());
    const guide = fs.readFileSync(path.join(WEB, '..', 'AGENTS.md'), 'utf8').replaceAll('\r', '');
    const named = [...guide.matchAll(/```js\n\/\/ data\/effects\/(\w+)\.js\n([^]*?)```/g)];
    assert.equal(named.length, 3);
    for (const [, name, text] of named) assert.equal(await read(`effects/examples/${name}.js`), text, name);
    for (const tree of ['living', '1x60']) {
      useTree(treeOf(tree));
      for (const name of EXAMPLES) {
        const effect = await effectOf(await read(`effects/examples/${name}.js`));
        const draw = drawingOf(effect, 1);
        const leds = strings()[0].length;
        const frames = Array.from({ length: 20 * 30 }, (_, f) => draw(5 + f / 30).flat());
        assert.ok(
          frames.every(f => proper(f, leds)),
          name,
        );
        assert.ok(((flips(frames) / 20) * 200) / leds < 5, `${name} flickers`);
        assert.ok(movement(frames, 30, 15) > 0.18, `${name} moves ${movement(frames, 30, 15)}`);
        assert.ok(light(frames) > 5 && light(frames) < 50, `${name} light ${light(frames)}`);
        if (tree === 'living') assert.equal(await flashes(effect, {}, 10), false, name);
      }
    }
  },
);

test('the effects the guide names as models need nothing but the helpers', async () => {
  const guide = fs.readFileSync(path.join(WEB, '..', 'AGENTS.md'), 'utf8');
  const models = [...guide.matchAll(/`web\/(effects\/\w+\/\w+\.js)` \(/g)].map(([, name]) => name);
  assert.ok(models.length >= 7);
  for (const name of models)
    assert.deepEqual(
      [...(await read(name)).matchAll(/ from '(.*)';/g)].map(([, from]) => from),
      ['../helpers.js'],
      name,
    );
});

test('every lesson works and does not flash', async () => {
  useTree(livingRoom);
  assert.equal(fs.readdirSync(path.join(WEB, 'effects', 'lessons')).length, LESSONS);
  for (let n = 1; n <= LESSONS; n++) {
    const effect = await effectOf(await read(`effects/lessons/${n}.js`));
    assert.ok(proper(drawingOf(effect, 1)(3).flat(), strings()[0].length));
    assert.equal(await flashes(effect, {}, 10), false, `lesson ${n}`);
  }
});

test('the list of the helpers is true: their arguments, what is put in, the examples, and the guide', () => {
  const real = { time: 12.3, settings: { string: 1 }, number: 40, index: 40, place: helpers.strings[0][40] };
  const guide = fs.readFileSync(path.join(WEB, '..', 'AGENTS.md'), 'utf8');
  const table = guide.slice(guide.indexOf('### The helpers'), guide.indexOf('### What the real tree'));
  assert.deepEqual([...NAMES].sort(), Object.keys(helpers).sort());
  for (const [name, { args, fill, example, fields }] of Object.entries(ALL)) {
    assert.equal(typeof helpers[name] === 'function', !!args, name);
    if (args) {
      const text = `(${helpers[name]})`;
      const list = parse(text).firstChild.firstChild.firstChild.nextSibling; // the function in its brackets
      const params = list.getChild('ParamList');
      const count = params.getChildren('VariableDefinition').length + params.getChildren('ObjectPattern').length;
      assert.deepEqual([args.length, fill.length], [count, count], name);
      const inWords = arg => {
        if (arg === 'events') return `{ ${fields.join(', ')} }`;
        return arg === 'colourOf' ? `(${CALLBACKS[name].join(', ')}) => colour` : arg;
      };
      const written = `${name}(${args.map(inWords).join(', ')})`;
      assert.ok(table.includes('`' + written + '`'), 'AGENTS.md needs ' + written);
    }
    assert.ok(example.split('\n').length <= 3 && new RegExp(`\\b${name}\\b`).test(example), name);
    const out = new Function(...NAMES, ...Object.keys(real), example)(
      ...NAMES.map(n => helpers[n]),
      ...Object.values(real),
    );
    if (/^return /m.test(example)) assert.ok(proper(out.flat(), helpers.strings[0].length), `the example of ${name}`);
  }
});

test('each step explains every word that is new in it, in both languages, and uses no short names', async () => {
  const known = new Set();
  const used = new Set();
  for (let n = 1; n <= LESSONS; n++) {
    const text = await read(`effects/lessons/${n}.js`);
    const words = wordsOf(text).filter(word => !known.has(word));
    for (const word of words) {
      for (const { helpers: ours, words: all, math, lesson } of [enWords, huWords])
        assert.ok(
          ours[word] || all[word === '...' ? 'spread' : word] || lesson[word] || math[word.replace('Math.', '')],
          `step ${n}: ${word}`,
        );
      if (enWords.lesson[word]) used.add(word);
      known.add(word);
    }
    assert.deepEqual(
      ownNames(text).filter(name => name.length < 3),
      [],
      `step ${n}`,
    );
    // Whoever reads the task needs the names in it: they stand in the code, or the text gives them.
    for (const locale of [en, (await import('../web/locales/hu/code.js')).default])
      assert.ok(locale.lessons[n].task && locale.lessons[n].text.length < 700);
  }
  for (const { lesson } of [enWords, huWords]) assert.deepEqual(Object.keys(lesson).sort(), [...used].sort());
  for (const name of EXAMPLES)
    assert.deepEqual(
      ownNames(await read(`effects/examples/${name}.js`)).filter(
        one => one.length < 2 && !['x', 'y', 'z'].includes(one),
      ),
      [],
      name,
    );
});

test('a task is solved by what the tree shows, whichever way that came about', { timeout: 60000 }, async () => {
  const LAST = '    return settle(picture);';
  const another = line => [[LAST, `${line}\n${LAST}`]];
  const instead =
    from =>
    (...all) =>
      all.map(to => [[from, to]]);
  const one = instead('[255, 90, 8]');
  const two = instead('[255 * (1 - height), 0, 200 * height]');
  const three = instead('time / 3');
  const four = instead('** 3');
  const glowAt = (point, size = 1.6, colour = '[120, 20, 160]') =>
    another(`    glow(picture, placesOf(settings), ${point}, ${size}, ${colour}, 1);`);
  const dark = instead('[0, 2, 20]');
  const sized = instead('point, 2');
  const moving = (a, h, ...rest) => glowAt(`onSurface(${a}, 3 + 20 * noise(1, ${h}))`, ...rest);
  const setting = (name = 'tail') => ['size_leds: 1.6 }', `size_leds: 1.6, ${name}: [120, 20, 160] }`];
  const late = colour => moving('settings.speed * (time - 1)', '(time - 1) / 4', 1.6, colour);
  /** Other ways to try, each a list of what becomes what: the right ones, and the wrong ones by what is said about them. */
  const ways = {
    1: {
      right: one('[255, 0, 255]', '[90, 10, 200]', '[238, 130, 238]', 'rgb(130, 0, 200)'),
      now_purple: one('[0, 50, 255]'),
      now_pink: one('[255, 0, 150]', '[255, 105, 180]', '[255, 192, 203]'),
      nothing: one('[0, 255, 0]', '[255, 0, 0]', '[200, 200, 255]'),
    },
    2: {
      right: two('mix([0, 0, 255], [255, 0, 0], height)', '[200 * height, 0, 255 - 255 * height]'),
      swap: [[['200 * height]', '100 * height]']]],
      blue_above: two('[255 * height, 0, 200 * 1 - height]'),
      nothing: two('[255 * height, 200 * (1 - height), 0]', '[255 * height, 0, 0]', '[200, 0, 200]'),
    },
    3: {
      right: three('time * 0.1667', 'time / 3 / 2', 'time / 5.8'),
      larger_number: three('time * 2'),
      twice_three: three('time / 4', 'time / 5', 'time / 7', 'time / 8'),
    },
    4: {
      right: four('** 5', '** 9'),
      larger_power: four('** 2'),
      more_power: four('** 3.5'),
      none_left: four('* 0'),
      nothing: [[['0.3 + 0.5', '0.4 + 0.5']]],
    },
    5: {
      right: [glowAt('onSurface(-2, 9)', 1.5, '[0, 200, 60]'), glowAt('onSurface(4.14, 14)', 3)],
      other_side: [glowAt('onSurface(1.6, 9)', 2), glowAt('onSurface(2.4, 14)', 2)],
      one_light: sized('point, 4', 'point, 5'),
      keep_first: [[['onSurface(1, 14)', 'onSurface(4.14, 14)']]],
      nothing: [
        ...dark('[0, 80, 255]', '[255, 255, 255]'),
        [[LAST, `${LAST}\n    glow(picture, placesOf(settings), onSurface(4.14, 14), 2, [255, 150, 30], 1);`]],
      ],
    },
    6: {
      right: [moving('0.9 * time - 0.9', 'time / 4 - 0.25', 1.4, '[255, 150, 30]')],
      behind: [moving('0.9 * (time + 1)', '(time + 1) / 4')],
      height_too: [moving('0.9 * (time - 1)', 'time / 4'), moving('0.9 * time - 1', 'time - 1 / 4')],
      direction_too: [moving('0.9 * time', '(time - 1) / 4')],
      keep_first: [
        [
          [
            'onSurface(0.9 * time, 3 + 20 * noise(1, time / 4))',
            'onSurface(0.9 * (time - 1), 3 + 20 * noise(1, (time - 1) / 4))',
          ],
        ],
      ],
      nothing: [[['1.6', '4']], ...dark('[120, 20, 160]'), [['settle(picture)', 'blank(settings, [255, 150, 30])']]],
    },
    7: {
      right: [[setting('comet'), ...late('settings.comet')]],
      paint_it: [[setting()], [setting(), ...late('settings.lamp')]],
      to_defaults: [late('[120, 20, 160]')],
      behind: [[setting(), ...moving('settings.speed * (time + 1)', '(time + 1) / 4', 1.6, 'settings.tail')]],
      nothing: [[setting(), ['settings.night', 'settings.tail']], glowAt('onSurface(2, 10)', 2, '[0, 200, 0]')],
    },
    8: {
      right: [[['onSurface(1, 5)', 'onSurface(4, 26)']]],
      to_the_top: [[['onSurface(1, 5)', 'onSurface(1, 14)']]],
      nothing: [
        [['onSurface(1, 5)', 'onSurface(3, 5)']],
        [['speed_leds: 6', 'speed_leds: 12']],
        [['every_s: 5', 'every_s: 2']],
        [['1.5)', '4)']],
      ],
    },
  };
  const all = Object.keys(helpers).join(', ');
  for (const tree of ['living', '1x100', '2x150']) {
    useTree(treeOf(tree));
    const places = strings().flat();
    const numbers = strings().map((_, k) => k + 1);
    const pictures = async (text, times) => {
      const effect = await effectOf(text.replace(/^import .*/, `import { ${all} } from 'magic-fairy-tree';`));
      return {
        defaults: effect.defaults,
        pictures: times.map(t => Uint8Array.from(numbers.flatMap(k => drawingOf(effect, k)(t).flat()))),
      };
    };
    for (const [n, { times, look }] of Object.entries(TASKS)) {
      const text = await read(`effects/lessons/${n}.js`);
      const { pictures: original, defaults: was } = await pictures(text, times);
      const said = async changes => {
        const answer = look({ ...(await pictures(changes.reduce(become, text), times)), original, places, was });
        if (answer === true) return 'right';
        return answer ? answer.key : 'nothing';
      };
      const become = (from, [a, b]) => {
        assert.equal(from.split(a).length, 2, `step ${n}: ${a}`);
        return from.replace(a, () => b);
      };
      assert.notEqual(await said([]), 'right', `step ${n} is not solved at the beginning`);
      assert.equal(await said(SOLUTIONS[n]), 'right', `the solution of step ${n}, ${tree}`);
      for (const [answer, list] of Object.entries(ways[n]))
        for (const way of list) assert.equal(await said(way), answer, `step ${n}, ${tree}: ${way.at(-1)[1]}`);
    }
  }
});

test('comments are read in the language of the page, and the code stays the same', async () => {
  const seen = new Set();
  const bare = text => {
    let out = text;
    for (const { from, to } of commentsOf(text).reverse()) out = out.slice(0, from) + out.slice(to);
    return out.replace(/\s+/g, ' ');
  };
  for (const file of [
    ...EXAMPLES.map(n => `examples/${n}`),
    ...Array.from({ length: LESSONS }, (_, k) => `lessons/${k + 1}`),
  ]) {
    const text = await read(`effects/${file}.js`);
    const hungarian = translated(text, huComments);
    for (const { said } of commentsOf(text)) {
      assert.ok(huComments[said], `web/locales/hu/comments.js needs: ${said}`);
      seen.add(said);
    }
    assert.equal(bare(hungarian), bare(text), file);
    assert.deepEqual(
      commentsOf(hungarian).map(c => c.said),
      commentsOf(text).map(c => huComments[c.said]),
      file,
    );
    assert.equal(translated(text, {}), text);
  }
  assert.deepEqual(
    Object.keys(huComments).filter(said => !seen.has(said)),
    [],
    'left over',
  );
});

test('the editor knows what stands where, whatever it is called', () => {
  const text =
    "import { glow } from 'magic-fairy-tree';\nconst D = { a_s: 1, sky: [1, 2, 3] };\nexport default { defaults: D, colors: (t, p) => { glow(out, G, p.a_s, 2 ** 3, Math.sin(t)); return paintBy(p, (h, a, L) => [h, 2, p.string]); } };";
  const top = parse(text);
  const at = (word, by = 0) => {
    const found = meaningAt(text, top, text.indexOf(word) + by);
    return found && `${found.kind} ${found.name}`;
  };
  assert.deepEqual(
    [at('t, p'), at('p) =>'), at('h, a'), at('L)'), at('p.string'), at('string]')],
    ['word time', 'word settings', 'word height', 'word place', 'word settings', 'word string'],
  );
  assert.deepEqual(
    [at('glow(out'), at('a_s, 2'), at('**'), at('sin('), at('export'), at('colors'), at("'magic", 3)],
    ['helper glow', 'setting a_s', 'word **', 'math sin', 'word export default', 'word colors', null],
  );
  assert.deepEqual(
    [callAt(text, top, text.indexOf('2 **')), callAt(text, top, text.indexOf('[h'))],
    [{ name: 'glow', k: 3 }, null],
  );
  for (const [half, k] of [
    ['glow(', 0],
    ['glow(picture, ', 1],
    ['x = { a: glow(b, [1, 2, 3], ', 2],
  ])
    assert.deepEqual(callAt(half, parse(half), half.length), { name: 'glow', k }, half);
  const taken = 'placesOf(p).map(([h, a], i) => bulbId(p, i))';
  assert.equal(meaningAt(taken, parse(taken), taken.length - 3).name, 'index');
  assert.equal(callAt('glow(a, b) + 1', parse('glow(a, b) + 1'), 14), null);
  assert.deepEqual(
    [defaultsIn(text), argumentNames(text)],
    [
      { a_s: '1', sky: '[1, 2, 3]' },
      { time: 't', settings: 'p' },
    ],
  );
  assert.deepEqual(
    coloursIn(
      '[1, 2, 3], [1, 2], [300, 0, 0], [a, 0, 0], [0.5, 0, 0]',
      parse('[1, 2, 3], [1, 2], [300, 0, 0], [a, 0, 0], [0.5, 0, 0]'),
    ),
    [{ from: 0, to: 9, colour: [1, 2, 3] }],
  );
  assert.deepEqual(
    newLines("import { a } from 'x';\nf(1);\ng();\n", "import { a, b } from 'x';\nf(1);  // said\nh();\ng();\nh();\n"),
    [3, 5],
  );
});

test('in the braces of recent and happenings the editor knows which name is meant', () => {
  const at = marked => {
    const pos = marked.indexOf('|');
    const text = marked.replace('|', '');
    const { helper, name, isName, given } = fieldAt(text, parse(text), pos) ?? {};
    return helper ? [helper, name, isName, given.join()] : null;
  };
  assert.deepEqual(at('recent(time, { every: 5, la| });'), ['recent', 'la', true, 'every,la']);
  assert.deepEqual(at('recent(time, { every: 5, |});'), ['recent', null, true, 'every']);
  assert.deepEqual(at('recent(time, { ev|ery: 5 });'), ['recent', 'every', true, 'every']);
  assert.deepEqual(at('happenings(time, { every: settings.ev|, seed: 3 });').slice(0, 3), ['happenings', 'every', false]);
  assert.deepEqual(at('happenings(time, {\n  every: 5,\n  |'), ['happenings', null, true, 'every']);
  for (const other of ['recent(ti|me, { every: 5 });', 'glow(a, { x|: 1 });', 'const a = { la| };'])
    assert.equal(at(other), null, other);
});

test('an argument that cannot be right is named in the words of the list', () => {
  const code = line =>
    `import { blank, placesOf, glow, noise, onSurface, paintBy, settle } from 'magic-fairy-tree'; export default { defaults: { big: 2 }, colors(t, p) {\n const picture = blank(p, [0, 2, 20]);\n const point = onSurface(1, 14);\n ${line}\n return settle(picture);\n} };`;
  const said = line =>
    misfits(code(line))
      .map(m => `${m.name} ${m.k + 1} ${m.need} ${m.line}`)
      .join();
  const wrong = {
    'glow(picture, point, 2, [255, 150, 30], 1);': 'glow 2 places 4',
    'glow(picture, placesOf, point, 2, [1, 2, 3]);': 'glow 2 places 4',
    'glow(placesOf(p), picture, 14, 2, [1, 2, 3]);': 'glow 1 picture 4',
    'glow(picture, placesOf(p), 14, p.big, [1, 2, 3]);': 'glow 3 point 4',
    'glow(picture, placesOf(p), point, 2);': 'glow 5 colour 4',
    'blank([0, 2, 20]);': 'blank 1 settings 4',
    'blank(p, 3);': 'blank 2 colour 4',
    'noise(t);': 'noise 2 number 4',
    'paintBy(p, [255, 90, 8]);': 'paintBy 2 function 4',
    'paintBy(p, () => 255);': 'paintBy 2 answer 4',
    'paintBy(p, () => { [1, 2, 3]; });': 'paintBy 2 return 4',
    'glow(picture, placesOf(p), point, p.big, [1, 2, 3]);': '',
    'paintBy(p, height => { if (height) return [1, 2, 3]; });': '',
    'blank(...given);': '',
    'blank(3': '',
  };
  for (const [line, answer] of Object.entries(wrong)) assert.equal(said(line), answer, line);
  const t = (key, values) =>
    Object.entries(values).reduce(
      (text, [name, v]) => text.replaceAll(`{${name}}`, v),
      key
        .split('.')
        .slice(1)
        .reduce((o, k) => o[k], en),
    );
  const text = code('glow(picture, 5, point, 2, [1, 2, 3]);');
  assert.deepEqual(misfit(misfits(text), argumentNames(text), t, 4), {
    line: 4,
    column: 2,
    said: 'glow, argument 2: this has to be the list of the lights: placesOf(p).',
  });
  assert.equal(misfit([], {}, t), null);
  assert.deepEqual(
    [
      argumentNames('export default { colors(t, p) {} };'),
      imported("import { a, placesOf as g } from 'magic-fairy-tree';"),
    ],
    [{ time: 't', settings: 'p' }, ['a', 'placesOf']],
  );
  assert.deepEqual(
    ['glow is not defined', 'P is not iterable'].map(message => isUnknown({ message })),
    [true, false],
  );
  assert.deepEqual(
    [
      afterReturn('f = () => { return 1; g(); }'),
      afterReturn('f = () => { if (a) { return 1; } g(); return 2; // so\n }'),
    ],
    [true, false],
  );
  for (const [name, { args }] of Object.entries(ALL))
    if (args) assert.equal(helpers[name].length, args.length - (OPTIONAL[name] ?? 0), name);
});

test('each of our effects opens as a file that stands alone and draws the same', { timeout: 60000 }, async () => {
  useTree(livingRoom);
  let opened = 0;
  for (const effect of EFFECTS) {
    const { id } = effect;
    const file = await fileOf(id, read);
    if (file.includes('/measuring/')) continue;
    const text = await standingAlone(id, file, {
      read,
      helpers: Object.keys(helpers),
      title: { en: 'It\'s "mine"', hu: 'Ez az' },
    });
    assert.doesNotMatch(text, /from '\.|^export (?!default \{)/m, id);
    assert.deepEqual([misfits(text), afterReturn(text)], [[], false], id);
    const mine = await effectOf(text);
    for (const string of [1, 2])
      for (const t of [0, 7.3]) assert.deepEqual(drawingOf(mine, string)(t), drawingOf(effect, string)(t), id);
    opened++;
  }
  assert.ok(opened > 60);
});

test('a helper gets into the import line once, whatever that looks like', () => {
  const good = "import { a, placesOf as g } from 'magic-fairy-tree';\nx();\n";
  assert.equal(
    change(good, importing(good, ['glow'])),
    "import { a, placesOf as g, glow } from 'magic-fairy-tree';\nx();\n",
  );
  assert.equal(importing(good, ['a', 'placesOf']), null);
  assert.equal(change('x();\n', importing('x();\n', ['glow'])), "import { glow } from 'magic-fairy-tree';\nx();\n");
  assert.equal(
    change(
      "import {\n  a,\n} from 'magic-fairy-tree';",
      importing("import {\n  a,\n} from 'magic-fairy-tree';", ['b']),
    ),
    "import { a, b } from 'magic-fairy-tree';",
  );
  assert.deepEqual([foreignImport(good), foreignImport(good + "import x from './x.js';")], [null, 3]);
  assert.deepEqual([importsEnd('x();'), importsEnd(good)], [0, good.indexOf('\n')]);
});

test('tuned settings are written into the text, and only where they stand', () => {
  const text =
    "const D = { speed: 1.5, lean: -0.5, sky: [0, 1, 12], 'odd': 1, made: 2 * 3 };\nexport default { title: 'speed: 9', defaults: D, colors: () => [] };";
  const values = { speed: 2, lean: 0.25, sky: [9, 8, 7], odd: 3, made: 7, unknown: 1 };
  assert.equal(
    change(text, settingsInto(text, values)),
    "const D = { speed: 2, lean: 0.25, sky: [9, 8, 7], 'odd': 3, made: 2 * 3 };\nexport default { title: 'speed: 9', defaults: D, colors: () => [] };",
  );
  assert.deepEqual(settingsInto(text, { speed: 1.5 }), []);
  for (const broken of ['', 'export default {', 'export default { defaults: { speed: } }', 'const x = 1;'])
    assert.deepEqual(settingsInto(broken, values), [], broken);
});

test('the title in the code and the name in the field are the same thing', () => {
  const both = "export default { title: { en: 'It\\'s', hu: \"Az \" }, colors: () => [] };";
  const plain = "export default { title: 'One', colors: () => [] };";
  const none = 'export default {\n  colors: () => [],\n};';
  assert.deepEqual(
    [
      titleIn(both, 'en'),
      titleIn(both, 'hu'),
      titleIn(both, 'de'),
      titleIn(plain, 'hu'),
      titleIn(none, 'en'),
      titleIn('x', 'en'),
      titleIn('export default { title: x };', 'en'),
    ],
    ["It's", 'Az ', "It's", 'One', null, null, null],
  );
  for (const [text, language] of [
    [both, 'en'],
    [both, 'hu'],
    [plain, 'hu'],
    [none, 'en'],
  ])
    for (const title of ['Tom\'s \\ "star"', 'Őszi köd', ''])
      assert.equal(titleIn(change(text, titleInto(text, title, language)), language), title);
  assert.equal(
    change(none, titleInto(none, 'Two', 'en')),
    "export default {\n  title: 'Two',\n  colors: () => [],\n};",
  );
  for (const text of ['', 'export default {', 'const a = 1;', 'export default { title: x };'])
    if (titleInto(text, 'x', 'en')) assert.equal(titleIn(change(text, titleInto(text, 'x', 'en')), 'en'), 'x', text);
  assert.equal(titleInto('export default { title: x };', 'Two', 'en'), null);
});

test('chance and clocks that would tear the strings apart are found, and only those', () => {
  assert.deepEqual(unsteady('a;\nconst x = Math.random();'), { name: 'Math.random', line: 2, clock: false });
  assert.deepEqual(
    [unsteady('new Date()').name, unsteady('Date.now()').clock, unsteady('performance.now()').clock],
    ['new Date', true, true],
  );
  for (const fine of ['Random(p.seed).random()', '// Math.random()', "const s = 'Date.now()';", 'Math.round(1)', ''])
    assert.equal(unsteady(fine), null);
});

test('a program runs by itself only if it is known to be trusted', async () => {
  // A copy of its own: it remembers what a browser would not store.
  const { keepWork: keep, works: all } = await import('../web/app/panels/code/works.js?trusted');
  const kept = [
    { key: 'a', text: '1', trusted: true },
    { key: 'b', text: '2' },
    { key: 'c', text: '3', trusted: 'yes' },
    // As the flag was called before.
    { key: 'd', text: '4', mine: true },
    { key: 'e', text: '5', mine: false },
    { key: 'f', text: '6', mine: true, trusted: false },
  ];
  let stored = JSON.stringify({ works: kept });
  globalThis.localStorage = {
    getItem: () => stored,
    setItem: (name, v) => {
      stored = v;
    },
  };
  assert.deepEqual(
    all().map(w => [w.key, w.trusted]),
    [
      ['a', true],
      ['b', false],
      ['c', false],
      ['d', true],
      ['e', false],
      ['f', false],
    ],
  );
  assert.equal(keep({ key: 'g', name: 'From elsewhere', text: '7' }), true);
  assert.equal(all().find(w => w.key === 'g').trusted, false);
  assert.equal(all().find(w => w.key === 'd').trusted, true, 'it is still known after another one was stored');
});

test('two tabs with the same effect: nothing is written over', async () => {
  let stored = null;
  globalThis.localStorage = {
    getItem: () => stored,
    setItem: (name, v) => {
      stored = v;
    },
  };
  const first = { key: 'a', name: 'One', text: '1', trusted: true };
  assert.equal(keepWork(first), true);
  const [second] = works(); // the other tab opens it
  first.text = '11';
  assert.equal(keepWork(first), true);
  first.text = '111';
  assert.equal(keepWork(first), true, 'one after the other is no quarrel');
  second.name = 'Two';
  assert.equal(keepWork(second), 'beside');
  assert.notEqual(second.key, 'a');
  assert.deepEqual(
    works().map(w => [w.name, w.text]),
    [
      ['Two', '1'],
      ['One', '111'],
    ],
  );
  // A step of the tutorial that was set back to its first code keeps what stood there.
  assert.equal(keepWork({ key: 'lesson-1', name: 'One', text: 'first', trusted: true, own: 'mine' }), true);
  assert.equal(works()[0].own, 'mine');
  dropWork('lesson-1');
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
  // The page that ran `b` is gone; this one is loaded anew.
  (await import('../web/app/panels/code/works.js?gone')).starting('b', { by: 'picture' });
  starting('c', { by: 'picture' });
  assert.equal(endedBadly('c'), false, 'its picture is only being made');
  starting('c', { by: 'replay' });
  wentWell('c', { by: 'picture' });
  assert.ok(stored.includes('"c"]'), 'the other one is still at it');
  wentWell('c', { by: 'replay' });
  assert.ok(!stored.includes('"c"]'));
  assert.deepEqual(
    ['a', 'b', 'c'].map(endedBadly),
    [true, true, false],
    'the picture of another one takes nothing back',
  );
  wentWell();
  assert.deepEqual(['a', 'b'].map(endedBadly), [true, true], 'nor does an editor that started nothing');
  starting('a');
  wentWell();
  assert.deepEqual(['a', 'b'].map(endedBadly), [false, true], 'started by hand, and it went well');
  keepWork({ key: 'b', name: 'B', text: '2', trusted: true });
  assert.equal(endedBadly('b'), true, 'another name is no other program');
  keepWork({ key: 'b', name: 'B', text: '22', trusted: true });
  assert.equal(endedBadly('b'), false);
  globalThis.localStorage.setItem = () => {
    throw new Error('full');
  };
  assert.equal(keepWork({ key: 'b', name: '', text: '', trusted: true }), false);
  dropWork('b');
  delete globalThis.localStorage;
});

test('what the browser has no room for stays in the list until the page is closed, and is kept as soon as there is room', () => {
  let stored = '{}';
  let room = Infinity;
  let asks = 0;
  globalThis.localStorage = {
    getItem: () => stored,
    setItem: (name, v) => {
      if (v.length > room) throw new Error('full');
      stored = v;
    },
  };
  globalThis.addEventListener = name => {
    if (name === 'beforeunload') asks++;
  };
  globalThis.removeEventListener = () => {
    asks = 0;
  };
  const one = { key: 'a', name: 'One', text: 'x'.repeat(200), trusted: true };
  const two = { key: 'b', name: 'Two', text: 'y'.repeat(20), trusted: true };
  const texts = () => works().map(w => [w.key, w.text.length]);
  const onDisk = () => JSON.parse(stored).works.map(w => w.key);
  assert.equal(keepWork(one), true);
  room = stored.length + 10;
  one.text += 'more, '.repeat(50);
  assert.equal(keepWork(one), false);
  assert.deepEqual(
    [texts(), isHomeless('a'), asks > 0],
    [[['a', 500]], true, true],
    'the newest version, and the browser asks before the page closes',
  );
  assert.equal(keepWork(works()[0]), false, 'opened again it is still the same one');
  assert.equal(keepWork(two), false);
  assert.deepEqual([works().map(w => w.key), onDisk()], [['b', 'a'], ['a']]);
  one.text = 'short';
  assert.equal(keepWork(one), true, 'this one fits again, and takes the other one with it');
  assert.deepEqual(
    [onDisk(), texts(), asks],
    [
      ['a', 'b'],
      [
        ['a', 5],
        ['b', 20],
      ],
      0,
    ],
  );
  room = 0;
  two.text += '!';
  assert.equal(keepWork(two), false);
  room = Infinity;
  dropWork('a');
  assert.deepEqual([onDisk(), texts(), isHomeless('b')], [['b'], [['b', 21]], false]);
  dropWork('b');
  delete globalThis.addEventListener;
  delete globalThis.removeEventListener;
});

test('a tree that stays dark, and a colour with a number missing, are called what they are', async () => {
  const box = { leds: [200, 200], frames: async (from, count) => ({ ms: 1, frames: new Uint8Array(3 * 400 * count) }) };
  assert.deepEqual(await check(box, {}, { told() {} }), [{ key: 'light', value: 0, verdict: 'dark' }]);
  const reason = px => {
    try {
      checkFrame([px], 1, 2);
      return null;
    } catch (e) {
      return e.known.reason;
    }
  };
  assert.deepEqual(
    [reason([1, 2, 3]), reason([1, 2, NaN]), reason([1, 2]), reason([1, 2, 300])],
    [null, 'number_missing', 'no_colour', 'no_colour'],
  );
});

test('the loop that never ends says its line, the others do not mind being counted', async () => {
  const run = async text => {
    const { default: f } = await import('data:text/javascript,' + encodeURIComponent(countingLoops(text)));
    try {
      return f();
    } catch (e) {
      return e.loop;
    }
  };
  assert.equal(
    await run(
      'export default () => {\n  let n = 0;\n  for (const x of [1, 2, 3])\n    for (let i = 0; i < 3; i++) n += x;\n  do n++; while (n < 30);\n  while (n < 40) { if (n % 2) { n += 3; continue; } n++; }\n  return n;\n};',
    ),
    42,
  );
  assert.equal(
    await run(
      'export default () => {\n  let n = 0;\n  while (n >= 0) {\n    for (let i = 0; i < 9; i++) n++;\n  }\n};',
    ),
    3,
  );
  assert.equal(await run('export default () => {\n  for (let k = 0; k < 2; k++)\n    for (;;) ;\n};'), 3);
  assert.equal(countingLoops('a\nb\nfor (;;) {\n}\n').split('\n').length, 5);
});

test('a program goes into a link and comes back, and a bad link harms nobody', async () => {
  const text = (await read('effects/examples/lost_star.js')) + '// árvíztűrő 🎄\n';
  const word = await packCode(text);
  assert.ok(word.length < 3000 && codeIn('#code=' + word) === word && codeIn(`#code=${word}&tree=slim`) === word);
  assert.equal(await unpackCode(word), text);
  assert.equal(
    await packCode(Array.from({ length: 30000 }, (_, k) => ((k * 7919) % 65521).toString(36)).join(' ')),
    null,
    'too long',
  );
  const bomb = Buffer.from(
    await new Response(
      new Blob(['a'.repeat(LARGEST * 40)]).stream().pipeThrough(new CompressionStream('deflate-raw')),
    ).arrayBuffer(),
  ).toString('base64url');
  assert.ok(bomb.length < 12000);
  for (const bad of [bomb, 'xx', word.slice(0, -20), word.slice(5), '', 'a'.repeat(20000), '*'])
    assert.equal(await unpackCode(bad), null);
  for (const hash of ['', '#show=sea', '#code=', '#code=a b', '#code=<b>']) assert.equal(codeIn(hash), null);
});

test('mistakes are explained in plain words, whichever browser found them', () => {
  const look = key =>
    key
      .split('.')
      .slice(1)
      .reduce((o, k) => o[k], en);
  const t = (key, values = {}) =>
    (key.startsWith('own.') ? own[key.slice(4)] : look(key)).replace(/\{(\w+)\}/g, (all, name) => values[name] ?? all);
  const has = key => key.slice(4) in own;
  const said = message => explain({ message }, t, has);
  const is = (kind, name, ...messages) => {
    for (const m of messages) assert.equal(said(m), t(`code.wrong.${kind}`, { name }), m);
  };
  is('unknown', 'foo', 'foo is not defined', "Can't find variable: foo");
  is('not_imported', 'glow', 'glow is not defined', "Can't find variable: glow");
  assert.equal(said("The requested module 'x' does not provide an export named 'dist3'"), 'dist3 is called distance now.');
  assert.deepEqual(
    [
      missingHelper({ message: 'glow is not defined' }),
      missingHelper({ message: "Can't find variable: foo" }),
      missingHelper({}),
    ],
    ['glow', null, null],
  );
  is(
    'of_nothing',
    'x',
    "undefined is not an object (evaluating 'L.a.x')",
    "Cannot read properties of undefined (reading 'x')",
    'can\'t access property "x", L.a is undefined',
  );
  is('no_function', 'foo', 'foo is not a function', "foo is not a function. (In 'foo()', 'foo' is undefined)");
  is(
    'no_export_named',
    'glwo',
    "The requested module 'blob:null/1' does not provide an export named 'glwo'",
    "The requested module 'blob:null/1' doesn't provide an export named: 'glwo'",
    "Importing binding name 'glwo' is not found.",
  );
  is(
    'twice',
    'a',
    "Identifier 'a' has already been declared",
    'redeclaration of const a',
    "Cannot declare a const variable twice: 'a'.",
  );
  is(
    'constant',
    '',
    'Assignment to constant variable.',
    "invalid assignment to const 'a'",
    'Attempted to assign to readonly property.',
  );
  is('deep', '', 'Maximum call stack size exceeded', 'too much recursion', 'Maximum call stack size exceeded.');
  is('end', '', 'Unexpected end of input', 'missing } after function body');
  is('bracket', '', 'missing ) after argument list', "Unexpected token ')'");
  is('text', '', 'Invalid or unexpected token', "'' string literal contains an unescaped line break", 'Unexpected EOF');
  is(
    'token',
    '',
    "Unexpected token ']'",
    "Unexpected identifier 'b'",
    "expected expression, got ']'",
    "Unexpected token ']'. Expected an expression.",
  );
  assert.equal(said('My own words.'), 'My own words.');
  assert.equal(explain({ loop: true, line: 3 }, t, has), en.wrong.loop);
  assert.equal(explain({ reason: 'dark', values: {}, message: 'x' }, t, has), 'It stays dark');
});

test('a file gets a name that data/effects takes', () => {
  assert.deepEqual(['Két veréb!', 'Bevezető, 3. lépés', '  ', '123', 'x'.repeat(90), '-own-'].map(fileName), [
    'ket_vereb.js',
    'bevezeto_3_lepes.js',
    'my_effect.js',
    '123.js',
    'x'.repeat(40) + '.js',
    'own.js',
  ]);
});
