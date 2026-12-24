/* The tree on the screen: what can be chosen, what a link says about it, and the kinds of firs. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { KINDS, pictureOf, treeChoiceIn, treeChoiceLink, tidyTreeChoice } from '../shared/tree-choice.js';
import { growFir } from '../frontend/tree3d/fir.js';
import { fit } from '../frontend/tree3d/fit.js';
import { FIRS } from '../frontend/tree3d/kinds.js';
import { fromLink, toLink } from '../effects/engine/catalogue/settings.js';
import { shows } from '../effects/engine/catalogue/catalogue.js';
import { standard } from '../effects/engine/lib/tree.js';
import {
  MOST_LEDS,
  RANGES,
  READY,
  STARTER,
  asOwn,
  fromWord,
  mostLeds,
  readyTree,
  tidyOwn,
  toWord,
} from '../shared/trees/ready.js';

const count = layout => layout.strings.reduce((n, s) => n + s.points.length, 0);

test('every ready tree is a tree, not too large for a phone, and none is like another', () => {
  const seen = new Set();
  for (const id of Object.keys(READY)) {
    const { layout, fir } = readyTree(id);
    assert.ok(count(layout) <= MOST_LEDS, id);
    assert.ok(
      standard(layout)
        .flat()
        .every(L => Object.values(L).every(Number.isFinite)),
      id,
    );
    assert.ok(KINDS.includes(fir), id);
    seen.add(JSON.stringify(layout));
    assert.deepEqual(asOwn(id), tidyOwn(asOwn(id)), id);
  }
  assert.equal(seen.size, Object.keys(READY).length);
  assert.equal(readyTree(null), null);
  assert.equal(readyTree('constructor'), null);
});

test("one of one's own stays within its limits, whatever is asked for", () => {
  assert.deepEqual(tidyOwn(null), STARTER);
  const wild = tidyOwn({
    strings: 99,
    leds: 1e9,
    turns: -4,
    width: NaN,
    height: '2',
    from: 'side',
    clockwise: 1,
    stacked: true,
    junk: 5,
  });
  assert.deepEqual(wild, { ...STARTER, strings: 8, leds: 120, turns: 1, stacked: true });
  for (let strings = RANGES.strings[0]; strings <= RANGES.strings[1]; strings++) {
    assert.ok(strings * mostLeds(strings) <= MOST_LEDS);
    assert.ok(mostLeds(strings) >= RANGES.leds[0]);
  }
  const { layout, high } = readyTree('own', { ...STARTER, strings: 3, leds: 40, height: 0.9 });
  assert.deepEqual(
    layout.strings.map(s => s.points.length),
    [40, 40, 40],
  );
  assert.equal(high, 0.9);
});

test('a link says in a few letters which tree it is, and nonsense means nothing', () => {
  for (const id of Object.keys(READY)) assert.deepEqual(fromWord(toWord(id)), { tree: id });
  const own = {
    strings: 3,
    leds: 120,
    turns: 7.5,
    width: 0.58,
    height: 1.25,
    from: 'top',
    clockwise: true,
    stacked: true,
    regular: false,
    seed: 4711,
  };
  assert.equal(toWord('own', own), '3x120-7.5-58-125-4711-tcs');
  assert.deepEqual(fromWord('3x120-7.5-58-125-4711-tcs'), { tree: 'own', own });
  for (const change of [
    {},
    { from: 'top' },
    { clockwise: true },
    { stacked: true },
    { regular: true },
    { from: 'top', regular: true },
  ]) {
    const one = tidyOwn({ ...STARTER, ...change });
    assert.deepEqual(fromWord(toWord('own', one)).own, one);
  }
  for (const bad of [null, '', 'mine', 'own', 'toString', '../x', '2x200', '2x200-8-46-150-1-x', '0x0-0-0-0-0-<b>'])
    if (bad !== '0x0-0-0-0-0') assert.equal(fromWord(bad), null, String(bad));
  assert.equal(count(readyTree('own', fromWord('99x9999-99-999-999-9999').own).layout), 960, 'too much is made less');

  const usual = tidyTreeChoice(null);
  assert.equal(treeChoiceLink(usual), '');
  const link = toLink('sea', {}) + treeChoiceLink({ ...usual, tree: 'slim', fir: 'none', baubles: false });
  assert.equal(link, 'show=sea&tree=slim&fir=none&baubles=0');
  assert.deepEqual(treeChoiceIn('#' + link), { tree: 'slim', fir: 'none', baubles: false });
  assert.deepEqual(fromLink('#' + link).for({ level: 1 }), {}, 'the effect does not mind');
  assert.equal(treeChoiceIn('#show=sea&tree=nothing&fir=oak&baubles=7'), null);
  assert.deepEqual(treeChoiceIn('#show=sea&fir=slim'), { tree: null, fir: 'slim', baubles: true });
  for (const { id, effect } of shows())
    for (const key of ['tree', 'fir', 'baubles'])
      assert.ok(!Number.isFinite(effect.defaults[key]), `${id}.${key} would be taken for the picture in a link`);
});

test('the perfect spiral is one: equal turns, equal steps, on an exact cone round the trunk', () => {
  const round = (a, b) => {
    const d = (a - b) % (2 * Math.PI);
    if (d > Math.PI) return d - 2 * Math.PI;
    return d < -Math.PI ? d + 2 * Math.PI : d;
  };
  const near = (values, share) => {
    const low = Math.min(...values);
    const high = Math.max(...values);
    assert.ok(high - low <= share * Math.abs(high), `${low} .. ${high}`);
  };
  for (const [layout, turns, way] of [
    [readyTree('spiral').layout, 12, 1],
    [
      readyTree('own', { ...STARTER, strings: 1, leds: 100, turns: 5, from: 'top', clockwise: true, regular: true })
        .layout,
      5,
      -1,
    ],
  ]) {
    const [leds] = standard(layout);
    const pitch = [];
    const angles = [];
    const step = [];
    for (let i = 1; i < leds.length; i++) {
      const turned = round(leds[i].angle, leds[i - 1].angle);
      const climbed = leds[i].z - leds[i - 1].z;
      const out = r => Math.hypot(r.x, r.y);
      angles.push(turned);
      pitch.push(climbed / turned);
      // Along the wire, not straight across the turn.
      step.push(Math.hypot(((out(leds[i]) + out(leds[i - 1])) / 2) * turned, out(leds[i]) - out(leds[i - 1]), climbed));
    }
    assert.ok(Math.abs(angles.reduce((a, b) => a + b, 0) - way * 2 * Math.PI * turns) < 1e-3, 'whole turns');
    near(pitch, 0.001);
    near(step, 0.002);
    near(
      leds.map(L => Math.hypot(L.x, L.y) / (1 - 0.9 * L.height)),
      0.001,
    );
  }
  assert.deepEqual(
    readyTree('own', { ...STARTER, regular: true, seed: 5 }),
    readyTree('own', { ...STARTER, regular: true }),
    'nothing left to chance',
  );
});

test('what this browser remembers may be damaged', () => {
  for (const bad of [undefined, 5, 'x', { tree: 'gone', fir: 'oak', own: 7 }])
    assert.deepEqual(pictureOf(tidyTreeChoice(bad)), {
      layout: null,
      looks: { kind: 'nordmann', baubles: true, base: 0 },
    });
  assert.deepEqual(pictureOf(tidyTreeChoice({ tree: 'small' })).looks, {
    kind: 'nordmann',
    baubles: true,
    base: 0.5,
    high: 0.68,
  });
  assert.equal(pictureOf(tidyTreeChoice({ tree: 'slim' })).looks.kind, 'slim');
  assert.equal(pictureOf(tidyTreeChoice({ tree: 'slim', fir: 'nordmann' })).looks.kind, 'nordmann');
});

test('each kind of fir grows in its own way, and by itself it is the Nordmann', () => {
  const leds = standard(readyTree('small').layout);
  const grow = (dress, on = leds) => {
    const { shape, leds: placed } = fit(on, { high: 1.48, ...dress });
    const pieces = [...growFir(shape, Float32Array.from(placed.flat().flatMap(p => [p.x, p.y, p.z])), dress)];
    const needles = pieces.flatMap(p => (p.needles ? [p.needles] : []));
    const solid = pieces.reduce((n, p) => n + (p.solid?.position.length ?? 0), 0);
    assert.ok(needles.every(n => n.position.every(Number.isFinite)));
    return {
      count: needles.reduce((n, p) => n + p.position.length / 9, 0),
      solid,
      first: [...needles[0].position.slice(0, 30)],
    };
  };
  const usual = grow(undefined);
  const all = Object.fromEntries(Object.keys(FIRS).map(kind => [kind, grow({ kind })]));
  const bare = grow({ baubles: false });
  assert.deepEqual(all.nordmann, usual);
  assert.equal(bare.count, usual.count);
  assert.deepEqual(bare.first, usual.first);
  assert.ok(bare.solid < usual.solid);
  for (const kind of Object.keys(FIRS)) {
    assert.ok(all[kind].count > 5000, kind);
    if (kind !== 'nordmann') assert.notDeepEqual(all[kind].first, usual.first);
  }
  assert.deepEqual([...Object.keys(FIRS), 'none'], KINDS);
  // A small tree is a large one made smaller: as many needles, and nothing as large as on that.
  const small = fit(leds, { high: 0.6 });
  const parts = [...growFir(small.shape, Float32Array.from(small.leds.flat().flatMap(p => [p.x, p.y, p.z])))];
  const solid = parts[0].solid.position;
  assert.ok(parts.reduce((n, p) => n + (p.needles?.position.length ?? 0) / 9, 0) > 100000);
  const high = solid.filter((_, i) => i % 3 === 1);
  const wide = Math.max(...solid.filter((_, i) => i % 3 === 0)) - small.shape.center.x;
  assert.ok(Math.max(...high) < small.shape.top + 0.13, `${Math.max(...high)}, ${wide}`);
  assert.ok(Math.min(...high) > -0.001, `${Math.max(...high)}, ${wide}`);
  assert.ok(wide < 0.1, `${Math.max(...high)}, ${wide}`);
  const { count: many } = grow({ kind: 'spruce', high: 1.3 }, standard(readyTree('wide').layout));
  assert.ok(many < 400000, `a wide tree is still for phones: ${many}`);
});

test('every needle is lit by the four LEDs nearest to it, though only a few are looked at', () => {
  const { layout, high, fir: kind } = readyTree('big');
  const { shape, leds } = fit(standard(layout), { high, kind });
  const places = new Float32Array(leds.flat().flatMap(p => [p.x, p.y, p.z]));
  const all = places.length / 3;
  let looked = 0;
  for (const { needles } of growFir(shape, places, { kind })) {
    if (!needles) continue;
    const { position, near } = needles;
    for (let j = 0; j < position.length / 9; j += 397) {
      const at = q => ((position[j * 9 + q] + position[j * 9 + 3 + q]) / 2 + position[j * 9 + 6 + q]) / 2;
      const far = i => Math.hypot(places[i * 3] - at(0), places[i * 3 + 1] - at(1), places[i * 3 + 2] - at(2));
      const fourth = Array.from({ length: all }, (_, i) => far(i)).sort((a, b) => a - b)[3];
      for (let k = 0; k < 4; k++) assert.ok(far(near[j * 12 + k]) < fourth + 1e-4);
      looked++;
    }
  }
  assert.ok(looked > 500, String(looked));
});
