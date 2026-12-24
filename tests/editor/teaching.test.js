/* What people learn from in the effect editor: its examples, and the steps of
 * the tutorial with their words and comments. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { GUIDE, STEPS, TEACHING, exampleFile, lessonFile, namesIn, readOurs } from '../help/editor.js';
import { drawingOf, effectOf } from '../help/own-text.js';
import { flips, light, movement, proper, treeOf } from '../../tools/lib/measure.js';
import { EXAMPLES } from '../../frontend/panels/code/lists.js';
import { commentsOf, translated } from '../../frontend/panels/code/comments.js';
import { ownNames, wordsOf } from '../../frontend/panels/code/meaning.js';
import { loadParser } from '../../frontend/panels/code/syntax.js';
import { strings, useTree } from '../../effects/engine/draw.js';
import { flashes } from '../../effects/engine/flashing.js';
import livingRoom from '../../shared/trees/living_room.js';
import en from '../../shared/locales/en/code.js';
import hu from '../../shared/locales/hu/code.js';
import enWords from '../../shared/locales/en/helpers.js';
import huWords from '../../shared/locales/hu/helpers.js';
import huComments from '../../shared/locales/hu/comments.js';

await loadParser();

const FPS = 30;
const jsFiles = names => names.map(name => `${name}.js`).sort();

// ------------------------------------------------------------ the examples
test('every example is in the list, and the list has no other', () => {
  assert.deepEqual(namesIn('effects/examples'), jsFiles(EXAMPLES));
});

test('the examples of the guide are those of the editor, to the letter', async () => {
  const inGuide = [...GUIDE.matchAll(/```js\n\/\/ data\/effects\/(\w+)\.js\n([^]*?)```/g)];
  assert.equal(inGuide.length, 3);
  for (const [, name, text] of inGuide) assert.equal(await readOurs(exampleFile(name)), text, name);
});

const WATCHED_S = 20;
for (const tree of ['living', '1x60']) {
  test(`the examples are as good as the guide asks for, on the tree ${tree}`, { timeout: 60000 }, async () => {
    useTree(treeOf(tree));
    const leds = strings()[0].length;
    for (const name of EXAMPLES) {
      const effect = await effectOf(await readOurs(exampleFile(name)));
      const draw = drawingOf(effect, 1);
      const frames = Array.from({ length: WATCHED_S * FPS }, (_, i) => draw(5 + i / FPS).flat());
      const areProper = frames.every(frame => proper(frame, leds));
      const flicker = ((flips(frames) / WATCHED_S) * 200) / leds;
      const moves = movement(frames, FPS, FPS / 2);
      const bright = light(frames);
      assert.ok(areProper, `${name} draws no proper pictures`);
      assert.ok(flicker < 5, `${name} flickers: ${flicker}`);
      assert.ok(moves > 0.18, `${name} hardly moves: ${moves}`);
      assert.ok(bright > 5 && bright < 50, `${name} is too dark or too bright: ${bright}`);
    }
  });
}

test('no example flashes', { timeout: 60000 }, async () => {
  useTree(livingRoom);
  for (const name of EXAMPLES) {
    assert.equal(await flashes(await effectOf(await readOurs(exampleFile(name))), {}, 10), false, name);
  }
});

test('the effects the guide names as models need nothing but the helpers', async () => {
  const models = [...GUIDE.matchAll(/`(effects\/\w+\/\w+\.js)` \(/g)].map(([, name]) => name);
  assert.ok(models.length >= 7);
  for (const name of models) {
    const imports = [...(await readOurs(name)).matchAll(/ from '(.*)';/g)].map(([, from]) => from);
    assert.deepEqual(imports, ['../helpers.js'], name);
  }
});

// ------------------------------------------------------------ the tutorial
test('every step of the tutorial works and does not flash', async () => {
  useTree(livingRoom);
  assert.deepEqual(namesIn('effects/lessons'), jsFiles(STEPS));
  for (const step of STEPS) {
    const effect = await effectOf(await readOurs(lessonFile(step)));
    const frame = drawingOf(effect, 1)(3).flat();
    assert.ok(proper(frame, strings()[0].length), `step ${step}`);
    assert.equal(await flashes(effect, {}, 10), false, `step ${step} flashes`);
  }
});

/** For each step the words that no earlier one had. */
async function newWords() {
  const known = new Set();
  const steps = [];
  for (const step of STEPS) {
    const words = wordsOf(await readOurs(lessonFile(step))).filter(word => !known.has(word));
    words.forEach(word => known.add(word));
    steps.push([step, words]);
  }
  return steps;
}
const explains = ({ helpers, words, math, lesson }, word) =>
  helpers[word] || words[word === '...' ? 'spread' : word] || lesson[word] || math[word.replace('Math.', '')];

test('each step explains every word that is new in it, in both languages', async () => {
  for (const [step, words] of await newWords()) {
    for (const word of words) {
      assert.ok(explains(enWords, word), `step ${step}: ${word} needs shared/locales/en/helpers.js`);
      assert.ok(explains(huWords, word), `step ${step}: ${word} needs shared/locales/hu/helpers.js`);
    }
  }
});

test('no word is explained that is in no step', async () => {
  const inSteps = (await newWords()).flatMap(([, words]) => words).filter(word => enWords.lesson[word]);
  assert.deepEqual(Object.keys(enWords.lesson).sort(), inSteps.sort());
  assert.deepEqual(Object.keys(huWords.lesson).sort(), inSteps.sort());
});

test('each step has its task and a text of a readable length', () => {
  for (const step of STEPS) {
    for (const { task, text } of [en.lessons[step], hu.lessons[step]]) {
      assert.ok(task, `step ${step} has no task`);
      assert.ok(text.length < 700, `step ${step}: ${text.length} letters`);
    }
  }
});

test('beginners read no short names', async () => {
  for (const step of STEPS) {
    const short = ownNames(await readOurs(lessonFile(step))).filter(name => name.length < 3);
    assert.deepEqual(short, [], `step ${step}`);
  }
  for (const example of EXAMPLES) {
    const names = ownNames(await readOurs(exampleFile(example)));
    const short = names.filter(name => name.length < 2 && !['x', 'y', 'z'].includes(name));
    assert.deepEqual(short, [], example);
  }
});

// ------------------------------------------------------------ the comments
/** The code alone. */
function withoutComments(text) {
  let code = text;
  for (const { from, to } of commentsOf(text).reverse()) code = code.slice(0, from) + code.slice(to);
  return code.replace(/\s+/g, ' ');
}
const saidIn = text => commentsOf(text).map(comment => comment.said);

test('every comment has its Hungarian, and none is left over', async () => {
  const said = new Set();
  for (const file of TEACHING) saidIn(await readOurs(file)).forEach(sentence => said.add(sentence));
  const missing = [...said].filter(sentence => !huComments[sentence]);
  assert.deepEqual(missing, [], 'shared/locales/hu/comments.js needs them');
  const leftOver = Object.keys(huComments).filter(sentence => !said.has(sentence));
  assert.deepEqual(leftOver, [], 'left over in shared/locales/hu/comments.js');
});

test('comments are read in the language of the page, and the code stays the same', async () => {
  for (const file of TEACHING) {
    const text = await readOurs(file);
    const hungarian = translated(text, huComments);
    assert.equal(withoutComments(hungarian), withoutComments(text), file);
    const expected = saidIn(text).map(sentence => huComments[sentence]);
    assert.deepEqual(saidIn(hungarian), expected, file);
    assert.equal(translated(text, {}), text, 'without a translation nothing changes');
  }
});
