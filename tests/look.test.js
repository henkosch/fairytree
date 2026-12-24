/* How the trees look, and what a real one gets from a sample: always a copy.
 * What the server keeps of it is in look.real.js. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { storageIn } from './help/fake-page.js';
import { SIZES, tidyLook, widened } from '../shared/trees/look.js';
import { READY, STARTER, readyTree } from '../shared/trees/ready.js';

const kept = new Map();
globalThis.localStorage = storageIn(kept);
const OLD = { tree: 'own', own: { ...STARTER, turns: 9, width: 0.6 }, fir: 'spruce', baubles: false };
kept.set('magic-fairy-tree', JSON.stringify({ screen: OLD }));
const { copyOf, pictureOf, treeChoiceIn, treeChoiceLink, tidyTreeChoice } =
  await import('../shared/tree-choice.js');
const { MOST_SAMPLES, addSample, remembered, removeSample, samples, saveSample, takeOverFirst } =
  await import('../frontend/own/samples.js');

const say = n => `Sample ${n}`;
const near = (a, b, by) =>
  a.strings.forEach((s, i) =>
    s.points.forEach((p, k) =>
      p.forEach((v, c) => assert.ok(Math.abs(v - b.strings[i].points[k][c]) < by, `${v} ${b.strings[i].points[k][c]}`)),
    ),
  );

test('a look has only what makes sense, and only what was said', () => {
  assert.deepEqual(tidyLook({ fir: 'spruce', height: 9, width: 0.555, junk: 1 }), {
    fir: 'spruce',
    width: 0.56,
    height: SIZES.height[1],
  });
  for (const bad of [null, undefined, 7, 'x', {}, { fir: 'oak', baubles: 1, table: 'yes', height: '2', width: NaN }])
    assert.equal(tidyLook(bad), null, JSON.stringify(bad));
  assert.deepEqual(pictureOf(tidyTreeChoice(null), { fir: 'slim' }).looks, { kind: 'slim', baubles: true, base: 0 });
  assert.equal(pictureOf(tidyTreeChoice(null), { table: true, height: 0.7 }).looks.base, 0.5);
  assert.equal(
    pictureOf(tidyTreeChoice(null), { table: true, height: 1.5 }).looks.base,
    0,
    'a large tree stands on the floor',
  );
  assert.equal(
    pictureOf(tidyTreeChoice({ tree: 'slim' }), { fir: 'spruce' }).looks.kind,
    'slim',
    'a sample does not look like the real tree',
  );
});

test('only guessed places move with the width, and none goes up or down', () => {
  const measured = {
    strings: [
      {
        points: [
          [1, 2, 3],
          [4, 5, 6],
        ],
      },
    ],
  };
  const guessed = { ...measured, guessed: true, wound: { from: 'top' } };
  assert.equal(widened(measured, 0.92), measured);
  assert.equal(widened(guessed, undefined), guessed);
  assert.deepEqual(widened(guessed, 0.92), {
    ...guessed,
    strings: [
      {
        points: [
          [2, 4, 3],
          [8, 10, 6],
        ],
      },
    ],
  });
});

test('a real tree gets a copy of a sample: the same picture, and how it is wound', () => {
  for (const id of Object.keys(READY)) {
    const { look, layout } = copyOf(tidyTreeChoice({ tree: id }));
    const sample = readyTree(id);
    assert.ok(layout.guessed, id);
    assert.ok(tidyLook(look), id);
    near(widened(layout, look.width), sample.layout, 0.01);
    assert.equal(look.fir, sample.fir);
  }
  const { look, layout } = copyOf(tidyTreeChoice({ tree: 'top', fir: 'slim', baubles: false }));
  assert.equal(look.fir, 'slim');
  assert.equal(look.baubles, false);
  assert.equal(layout.wound.from, 'top');
  assert.equal(layout.wound.turns, 9);
  assert.equal(copyOf(tidyTreeChoice({ tree: 'small' })).look.table, true);
  assert.equal(copyOf(tidyTreeChoice({ tree: 'spiral' })).layout.wound.regular, true);
  assert.equal(copyOf(tidyTreeChoice({ tree: 'nonsense' })).layout, null);
});

test('samples have names of their own, and the arrangement of before is the first', () => {
  const first = takeOverFirst(remembered(tidyTreeChoice(OLD)), say);
  assert.deepEqual(
    samples().map(s => [s.id, s.name, s.own.turns, s.fir, s.baubles]),
    [['s-first', 'Sample 1', 9, 'spruce', false]],
  );
  assert.equal(first.id, 's-first');
  assert.equal(takeOverFirst(first, say), first, 'only once');
  const second = addSample({ own: STARTER, fir: 'slim', baubles: true }, say);
  const named = addSample({ own: STARTER, name: 'Grandma' }, say);
  const again = addSample({ own: STARTER, name: 'Grandma' }, say);
  assert.equal(second.name, 'Sample 2');
  assert.equal(named.name, 'Grandma');
  assert.equal(again.name, 'Sample 4');
  saveSample({ ...second, name: 'Hall' });
  assert.equal(remembered(tidyTreeChoice(second)).name, 'Hall', 'as another tab left it');
  removeSample(second.id);
  // One that is gone is still shown, but nobody's.
  assert.equal(remembered(tidyTreeChoice(second)).id, null);
  assert.equal(samples().length, 3);
  while (samples().length < MOST_SAMPLES) assert.ok(addSample({ own: STARTER }, say));
  assert.equal(addSample({ own: STARTER }, say), null);

  const link = treeChoiceLink({ ...named, name: 'Ünnep & <b>fa</b>' });
  const back = treeChoiceIn('#show=sea' + link);
  assert.equal(back.tree, 'own');
  assert.equal(back.name, 'Ünnep & <b>fa</b>');
  assert.deepEqual(back.own, named.own);
  assert.equal(treeChoiceIn('#show=sea&tree=slim&called=x').name, undefined, 'the ready ones have theirs');
});
