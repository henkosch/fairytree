/* The tasks of the tutorial: whether one is solved is seen on the tree, whichever
 * way that came about. The ways people may try are in ways-to-solve.js. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { lessonFile, readOurs } from '../help/editor.js';
import { drawingOf, effectOf } from '../help/own-text.js';
import { treeOf } from '../../tools/lib/measure.js';
import { SOLUTIONS, TASKS } from '../../frontend/panels/code/tasks.js';
import { strings, useTree } from '../../effects/engine/draw.js';
import * as helpers from '../../effects/helpers.js';
import { WAYS } from './ways-to-solve.js';

const TREES = ['living', '1x100', '2x150'];
const EVERY_HELPER = Object.keys(helpers).join(', ');
/** A way may need more helpers than its step has: people get them put in by the editor. */
const withEveryHelper = text => text.replace(/^import .*/, `import { ${EVERY_HELPER} } from 'magic-fairy-tree';`);

/** The text after a way, { piece: what stands there instead }. */
function changedBy(text, way) {
  let result = text;
  for (const [piece, other] of Object.entries(way)) {
    assert.equal(result.split(piece).length, 2, `"${piece}" has to be in the step once`);
    result = result.replace(piece, () => other);
  }
  return result;
}
/** What the text draws at these seconds on the whole tree, each picture a row of numbers, and its settings. */
async function drawn(text, seconds) {
  const effect = await effectOf(withEveryHelper(text));
  const draws = strings().map((_, i) => drawingOf(effect, i + 1));
  const pictures = seconds.map(second => Uint8Array.from(draws.flatMap(draw => draw(second).flat())));
  return { pictures, defaults: effect.defaults };
}

for (const [step, { times: seconds, look }] of Object.entries(TASKS)) {
  test(`step ${step}: what is said about each way to try it`, { timeout: 60000 }, async () => {
    const text = await readOurs(lessonFile(step));
    for (const tree of TREES) {
      useTree(treeOf(tree));
      const before = await drawn(text, seconds);
      const said = async way => {
        const now = await drawn(changedBy(text, way), seconds);
        const answer = look({
          ...now,
          original: before.pictures,
          was: before.defaults,
          places: strings().flat(),
        });
        if (answer === true) return 'right';
        return answer ? answer.key : 'nothing';
      };
      assert.notEqual(await said({}), 'right', `on ${tree} it is solved at the beginning`);
      const solution = Object.fromEntries(SOLUTIONS[step]);
      assert.equal(await said(solution), 'right', `our own solution, on ${tree}`);
      for (const [answer, ways] of Object.entries(WAYS[step])) {
        for (const way of ways) assert.equal(await said(way), answer, `on ${tree}: ${Object.values(way).at(-1)}`);
      }
    }
  });
}
