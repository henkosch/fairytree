/* What the editor understands of a text (frontend/panels/code/meaning.js): what
 * stands where, and which argument cannot be right. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { afterReturn, misfits } from '../../frontend/panels/code/fitting.js';
import { argumentNames, callAt, coloursIn, defaultsIn, fieldAt, meaningAt } from '../../frontend/panels/code/meaning.js';
import { newLines } from '../../frontend/panels/code/new-lines.js';
import { imported } from '../../frontend/panels/code/source.js';
import { loadParser, parse } from '../../frontend/panels/code/syntax.js';
import { misfit } from '../../frontend/panels/code/problems.js';
import { englishText } from './english.js';

await loadParser();

const TEXT = `import { glow } from 'magic-fairy-tree';
const D = { a_s: 1, sky: [1, 2, 3] };
export default {
  defaults: D,
  colors: (t, p) => {
    glow(out, G, p.a_s, 2 ** 3, Math.sin(t));
    return paintBy(p, (h, a, L) => [h, 2, p.string]);
  },
};`;

test('it knows what stands where, whatever it is called', () => {
  const tree = parse(TEXT);
  /** At the first letter of this piece of the text, or `later` ones after it. */
  const at = (piece, later = 0) => {
    const found = meaningAt(TEXT, tree, TEXT.indexOf(piece) + later);
    return found && `${found.kind} ${found.name}`;
  };
  const meanings = {
    't, p': 'word time',
    'p) =>': 'word settings',
    'h, a': 'word height',
    'L)': 'word place',
    'p.string': 'word settings',
    'string]': 'word string',
    'glow(out': 'helper glow',
    'a_s, 2': 'setting a_s',
    '**': 'word **',
    'sin(': 'math sin',
    export: 'word export default',
    colors: 'word colors',
  };
  for (const [piece, meaning] of Object.entries(meanings)) assert.equal(at(piece), meaning, piece);
  assert.equal(at("'magic", 3), null, 'inside a text nothing has a meaning');
});

test('it knows the arguments of a function that is given to a method', () => {
  const text = 'placesOf(p).map(([h, a], i) => bulbId(p, i))';
  assert.equal(meaningAt(text, parse(text), text.length - 3).name, 'index');
});

test('it knows which argument of which helper the cursor is in', () => {
  const tree = parse(TEXT);
  assert.deepEqual(callAt(TEXT, tree, TEXT.indexOf('2 **')), { name: 'glow', k: 3 });
  assert.equal(callAt(TEXT, tree, TEXT.indexOf('[h')), null, 'in an answer');
  const after = 'glow(a, b) + 1';
  assert.equal(callAt(after, parse(after), after.length), null, 'behind the call');
  const halfWritten = { 'glow(': 0, 'glow(picture, ': 1, 'x = { a: glow(b, [1, 2, 3], ': 2 };
  for (const [text, k] of Object.entries(halfWritten)) {
    assert.deepEqual(callAt(text, parse(text), text.length), { name: 'glow', k }, text);
  }
});

test('it finds the settings, and the names of the arguments', () => {
  assert.deepEqual(defaultsIn(TEXT), { a_s: '1', sky: '[1, 2, 3]' });
  assert.deepEqual(argumentNames(TEXT), { time: 't', settings: 'p', sound: 'sound' });
  assert.deepEqual(argumentNames('export default { colors(t, p, s) {} };'), { time: 't', settings: 'p', sound: 's' });
});

test('a colour is three numbers from 0 to 255, and nothing else', () => {
  const text = '[1, 2, 3], [1, 2], [300, 0, 0], [a, 0, 0], [0.5, 0, 0]';
  assert.deepEqual(coloursIn(text, parse(text)), [{ from: 0, to: 9, colour: [1, 2, 3] }]);
});

test('it knows the lines that are new', () => {
  const before = "import { a } from 'x';\nf(1);\ng();\n";
  const now = "import { a, b } from 'x';\nf(1);  // said\nh();\ng();\nh();\n";
  assert.deepEqual(newLines(before, now), [3, 5]);
});

test('it knows whether something stands behind the return', () => {
  assert.equal(afterReturn('f = () => { return 1; g(); }'), true);
  assert.equal(afterReturn('f = () => { if (a) { return 1; } g(); return 2; // so\n }'), false);
});

test('it knows what is imported, by the names the helpers have', () => {
  assert.deepEqual(imported("import { a, placesOf as g } from 'magic-fairy-tree';"), ['a', 'placesOf']);
});

// ------------------------------------------------ arguments that cannot be right
/** This line in an effect; it is the fourth. */
const effectWith = line => `import { blank, placesOf, glow, noise, onSurface, paintBy, settle } from 'magic-fairy-tree';
export default { defaults: { big: 2 }, colors(t, p) { const picture = blank(p, [0, 2, 20]);
 const point = onSurface(1, 14);
 ${line}
 return settle(picture);
} };`;

test('an argument that cannot be right is found: which one, and what it has to be', () => {
  const wrong = {
    'glow(picture, point, 2, [255, 150, 30], 1);': { name: 'glow', k: 1, need: 'places' },
    'glow(picture, placesOf, point, 2, [1, 2, 3]);': { name: 'glow', k: 1, need: 'places' },
    'glow(placesOf(p), picture, 14, 2, [1, 2, 3]);': { name: 'glow', k: 0, need: 'picture' },
    'glow(picture, placesOf(p), 14, p.big, [1, 2, 3]);': { name: 'glow', k: 2, need: 'point' },
    'glow(picture, placesOf(p), point, 2);': { name: 'glow', k: 4, need: 'colour' },
    'blank([0, 2, 20]);': { name: 'blank', k: 0, need: 'settings' },
    'blank(p, 3);': { name: 'blank', k: 1, need: 'colour' },
    'noise(t);': { name: 'noise', k: 1, need: 'number' },
    'paintBy(p, [255, 90, 8]);': { name: 'paintBy', k: 1, need: 'function' },
    'paintBy(p, () => 255);': { name: 'paintBy', k: 1, need: 'answer' },
    'paintBy(p, () => { [1, 2, 3]; });': { name: 'paintBy', k: 1, need: 'return' },
  };
  for (const [line, expected] of Object.entries(wrong)) {
    const found = misfits(effectWith(line)).map(({ name, k, need, line: number }) => ({ name, k, need, line: number }));
    assert.deepEqual(found, [{ ...expected, line: 4 }], line);
  }
});

test('nothing is said about what may be right, or is only half written', () => {
  const fine = [
    'glow(picture, placesOf(p), point, p.big, [1, 2, 3]);',
    'paintBy(p, height => { if (height) return [1, 2, 3]; });',
    'blank(...given);',
    'blank(3',
  ];
  for (const line of fine) assert.deepEqual(misfits(effectWith(line)), [], line);
});

test('it is told in the words of the list, with the names of the code', () => {
  const text = effectWith('glow(picture, 5, point, 2, [1, 2, 3]);');
  assert.deepEqual(misfit(misfits(text), argumentNames(text), englishText, 4), {
    line: 4,
    column: 2,
    said: 'glow, argument 2: this has to be the list of the lights: placesOf(p).',
  });
  assert.equal(misfit([], {}, englishText), null);
});

test('in the braces of recent and happenings the editor knows which name is meant', () => {
  const at = marked => {
    const position = marked.indexOf('|');
    const text = marked.replace('|', '');
    const { helper, name, isName, given } = fieldAt(text, parse(text), position) ?? {};
    return helper ? [helper, name, isName, given.join()] : null;
  };
  assert.deepEqual(at('recent(time, { every: 5, la| });'), ['recent', 'la', true, 'every,la']);
  assert.deepEqual(at('recent(time, { every: 5, |});'), ['recent', null, true, 'every']);
  assert.deepEqual(at('recent(time, { ev|ery: 5 });'), ['recent', 'every', true, 'every']);
  const inAValue = at('happenings(time, { every: settings.ev|, seed: 3 });');
  assert.deepEqual(inAValue.slice(0, 3), ['happenings', 'every', false]);
  assert.deepEqual(at('happenings(time, {\n  every: 5,\n  |'), ['happenings', null, true, 'every']);
  for (const other of ['recent(ti|me, { every: 5 });', 'glow(a, { x|: 1 });', 'const a = { la| };'])
    assert.equal(at(other), null, other);
});
