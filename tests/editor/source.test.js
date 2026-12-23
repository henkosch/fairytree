/* What the editor does to a text (web/app/panels/code/source.js): imports,
 * settings, the title; a file of ours made to stand alone; loops that are counted. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { changed, readWeb } from '../help/editor.js';
import { drawingOf, effectOf } from '../help/own-text.js';
import { afterReturn, misfits, unsteady } from '../../web/app/panels/code/fitting.js';
import { countingLoops } from '../../web/app/panels/code/loops.js';
import {
  foreignImport,
  importing,
  importsEnd,
  settingsInto,
  titleIn,
  titleInto,
} from '../../web/app/panels/code/source.js';
import { fileOf, standingAlone } from '../../web/app/panels/code/standing-alone.js';
import { loadParser } from '../../web/app/panels/code/syntax.js';
import { useTree } from '../../web/effects/draw.js';
import { EFFECTS } from '../../web/effects/index.js';
import livingRoom from '../../web/trees/living_room.js';

await loadParser();

test('each of our effects opens as a file that stands alone and draws the same', { timeout: 60000 }, async () => {
  useTree(livingRoom);
  const how = { read: readWeb, title: { en: 'It\'s "mine"', hu: 'Ez az' }, builtOn: id => `From ${id}` };
  const toOpen = EFFECTS.filter(effect => !effect.measuring);
  assert.ok(toOpen.length > 60);
  for (const effect of toOpen) {
    const { id } = effect;
    const text = await standingAlone(id, await fileOf(id, readWeb), how);
    assert.doesNotMatch(text, /from '\./, `${id} still imports a file of ours`);
    assert.doesNotMatch(text, /^export (?!default \{)/m, `${id} exports more than itself`);
    assert.deepEqual(misfits(text), [], id);
    assert.equal(afterReturn(text), false, id);
    const opened = await effectOf(text);
    for (const string of [1, 2]) {
      for (const second of [0, 7.3]) {
        const expected = drawingOf(effect, string)(second);
        assert.deepEqual(drawingOf(opened, string)(second), expected, `${id}, string ${string}, second ${second}`);
      }
    }
  }
});

/** These tell a longer story than the others. Nobody reads two screens of code gladly, so think twice before you add one. */
const MAY_BE_LONG = ['candles_drafty', 'elves', 'steam_train', 'flask', 'fireflies', 'fireflies_3d'];
test('our effects can be read in the editor: the effect comes first, and it is short', async () => {
  const how = { read: readWeb, title: { en: 'It', hu: 'Ez' }, builtOn: id => `From ${id}` };
  for (const { id } of EFFECTS.filter(effect => !effect.measuring)) {
    const file = await fileOf(id, readWeb);
    assert.doesNotMatch(await readWeb(file), /from '[^']*lib\//, `${file}: only '../helpers.js' and effects beside it`);
    const text = await standingAlone(id, file, how);
    const linesOf = part => part.trimEnd().split('\n').length;
    assert.match(text, /^\/\* [^]*?\*\/\nimport \{/, `${id} begins with its story`);
    const begins = linesOf(text.slice(0, text.indexOf('export default') + 1));
    assert.ok(begins <= 15, `${id} begins in line ${begins} only: settings and functions belong below it`);
    const most = MAY_BE_LONG.includes(id) ? 140 : 100;
    assert.ok(linesOf(text) <= most, `${id} has ${linesOf(text)} lines, and ${most} are enough`);
  }
});

test('of a file with several effects only what this one needs is shown, with its settings written out', async () => {
  const files = {
    'effects/a/one.js': `/* One and two. */
import { mix, noise, rgb } from '../helpers.js';

export const ONE = {
  speed: 1,                           // how fast
  sky: [1, 2, 3],
};
const TWO = { ...ONE, speed: 2, count: 3 };
export default [
  { id: 'one', mood: 'calm', defaults: ONE, colors: first },
  { id: 'two', mood: 'calm', defaults: TWO, colors: second },
];

// ------- only for one
/** The first. */
export function first() {
  return noise(1, 2);
}
// ------- for both
const SHARED = 1;                     // is needed
/** The second. */
function second() {
  return rgb(SHARED, 0, 0);
}
`,
    'effects/a/three.js': `/* Three. */
import { mix } from '../helpers.js';
import { ONE, first } from './one.js';

export default {
  id: 'three',
  defaults: ONE,
  colors: () => mix(first()),
};
`,
  };
  const how = { read: async name => files[name], title: { en: 'T' }, builtOn: id => `From ${id}` };
  assert.equal(
    await standingAlone('two', 'effects/a/one.js', how),
    `/* One and two. */
import { rgb } from 'magic-fairy-tree';

export default {
  title: { en: 'T' },
  mood: 'calm',
  defaults: {
    speed: 2,                           // how fast
    sky: [1, 2, 3],
    count: 3,
  },
  colors: second,
};

// ------- for both
const SHARED = 1;                     // is needed
/** The second. */
function second() {
  return rgb(SHARED, 0, 0);
}
`,
  );
  const three = await standingAlone('three', 'effects/a/three.js', how);
  assert.match(three, /^\/\* Three. \*\/\nimport \{ mix, noise \} from 'magic-fairy-tree';\n\nexport default \{/);
  assert.match(three, /\};\n\n\/\/ -+ From one\n\/\/ ------- only for one\n\/\*\* The first. \*\/\nfunction first\(\) \{/);
});

// ------------------------------------------------------------ imports
const IMPORTING = "import { a, placesOf as g } from 'magic-fairy-tree';\nx();\n";

test('a helper gets into the import line once, whatever that looks like', () => {
  assert.equal(
    changed(IMPORTING, importing(IMPORTING, ['glow'])),
    "import { a, placesOf as g, glow } from 'magic-fairy-tree';\nx();\n",
  );
  assert.equal(importing(IMPORTING, ['a', 'placesOf']), null, 'both are there');
  assert.equal(
    changed('x();\n', importing('x();\n', ['glow'])),
    "import { glow } from 'magic-fairy-tree';\nx();\n",
    'the first import',
  );
  const inLines = "import {\n  a,\n} from 'magic-fairy-tree';";
  assert.equal(changed(inLines, importing(inLines, ['b'])), "import { a, b } from 'magic-fairy-tree';");
});

test('the line of an import that cannot work is found, and where the imports end', () => {
  assert.equal(foreignImport(IMPORTING), null);
  assert.equal(foreignImport(`${IMPORTING}import x from './x.js';`), 3);
  assert.equal(importsEnd('x();'), 0);
  assert.equal(importsEnd(IMPORTING), IMPORTING.indexOf('\n'));
});

// ------------------------------------------------------------ settings and title
test('tuned settings are written into the text, and only where they stand', () => {
  const effectWith = settings =>
    `const D = ${settings};\nexport default { title: 'speed: 9', defaults: D, colors: () => [] };`;
  const text = effectWith("{ speed: 1.5, lean: -0.5, sky: [0, 1, 12], 'odd': 1, made: 2 * 3 }");
  const values = { speed: 2, lean: 0.25, sky: [9, 8, 7], odd: 3, made: 7, unknown: 1 };
  assert.equal(
    changed(text, settingsInto(text, values)),
    effectWith("{ speed: 2, lean: 0.25, sky: [9, 8, 7], 'odd': 3, made: 2 * 3 }"),
  );
  assert.deepEqual(settingsInto(text, { speed: 1.5 }), [], 'it has this value already');
  for (const broken of ['', 'export default {', 'export default { defaults: { speed: } }', 'const x = 1;']) {
    assert.deepEqual(settingsInto(broken, values), [], broken);
  }
});

const IN_TWO_LANGUAGES = "export default { title: { en: 'It\\'s', hu: \"Az \" }, colors: () => [] };";
const IN_ONE = "export default { title: 'One', colors: () => [] };";
const WITHOUT = 'export default {\n  colors: () => [],\n};';
const NOT_A_TEXT = 'export default { title: x };';

test('the title is read from the code, in the language of the page or another', () => {
  assert.equal(titleIn(IN_TWO_LANGUAGES, 'en'), "It's");
  assert.equal(titleIn(IN_TWO_LANGUAGES, 'hu'), 'Az ');
  assert.equal(titleIn(IN_TWO_LANGUAGES, 'de'), "It's", 'English stands in');
  assert.equal(titleIn(IN_ONE, 'hu'), 'One');
  for (const none of [WITHOUT, 'x', NOT_A_TEXT]) assert.equal(titleIn(none, 'en'), null, none);
});

test('the name from the field is written into the code, and is the same when it is read again', () => {
  const written = (text, title, language) => changed(text, titleInto(text, title, language));
  const places = [
    [IN_TWO_LANGUAGES, 'en'],
    [IN_TWO_LANGUAGES, 'hu'],
    [IN_ONE, 'hu'],
    [WITHOUT, 'en'],
  ];
  for (const [text, language] of places) {
    for (const title of ['Tom\'s \\ "star"', 'Őszi köd', '']) {
      assert.equal(titleIn(written(text, title, language), language), title, `${title} into ${text}`);
    }
  }
  assert.equal(written(WITHOUT, 'Two', 'en'), "export default {\n  title: 'Two',\n  colors: () => [],\n};");
  assert.equal(titleInto(NOT_A_TEXT, 'Two', 'en'), null, 'what is worked out is left alone');
  for (const broken of ['', 'export default {', 'const a = 1;']) {
    if (titleInto(broken, 'x', 'en')) assert.equal(titleIn(written(broken, 'x', 'en'), 'en'), 'x', broken);
  }
});

// ------------------------------------------------------------ what must not be, or not end
test('chance and clocks that would tear the strings apart are found, and only those', () => {
  assert.deepEqual(unsteady('a;\nconst x = Math.random();'), { name: 'Math.random', line: 2, clock: false });
  assert.equal(unsteady('new Date()').name, 'new Date');
  assert.equal(unsteady('Date.now()').clock, true);
  assert.equal(unsteady('performance.now()').clock, true);
  const fine = ['Random(p.seed).random()', '// Math.random()', "const s = 'Date.now()';", 'Math.round(1)', ''];
  for (const text of fine) assert.equal(unsteady(text), null, text);
});

const EVERY_KIND_OF_LOOP = `export default () => {
  let n = 0;
  for (const x of [1, 2, 3])
    for (let i = 0; i < 3; i++) n += x;
  do n++; while (n < 30);
  while (n < 40) { if (n % 2) { n += 3; continue; } n++; }
  return n;
};`;
const ENDLESS_AROUND_ANOTHER = `export default () => {
  let n = 0;
  while (n >= 0) {
    for (let i = 0; i < 9; i++) n++;
  }
};`;
const ENDLESS_IN_ANOTHER = `export default () => {
  for (let k = 0; k < 2; k++)
    for (;;) ;
};`;

test('the loop that never ends says its line, the others do not mind being counted', async () => {
  /** What the function comes to, or the line of the loop that was stopped. */
  const run = async text => {
    const { default: counted } = await import('data:text/javascript,' + encodeURIComponent(countingLoops(text)));
    try {
      return counted();
    } catch (e) {
      return `endless in line ${e.loop}`;
    }
  };
  assert.equal(await run(EVERY_KIND_OF_LOOP), 42);
  assert.equal(await run(ENDLESS_AROUND_ANOTHER), 'endless in line 3');
  assert.equal(await run(ENDLESS_IN_ANOTHER), 'endless in line 3');
  assert.equal(countingLoops('a\nb\nfor (;;) {\n}\n').split('\n').length, 5, 'no line moves');
});
