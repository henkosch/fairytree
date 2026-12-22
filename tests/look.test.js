/* How the real trees look, and what they get from the samples: kept on the
 * server, the same for everybody, and always a copy. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { DATA, start, stop } from './help/run-server.js';
import { SIZES, tidyLook, widened } from '../web/trees/look.js';
import naturalTree from '../web/trees/natural.js';
import { READY, STARTER, readyTree } from '../web/trees/ready.js';

const kept = new Map();
globalThis.localStorage = { getItem: key => kept.get(key) ?? null, setItem: (key, v) => kept.set(key, v) };
const OLD = { tree: 'own', own: { ...STARTER, turns: 9, width: 0.6 }, fir: 'spruce', baubles: false };
kept.set('magic-fairy-tree', JSON.stringify({ screen: OLD }));
const { copyOf, pictureOf, screenIn, screenLink, tidyScreen } = await import('../web/shared/screen.js');
const { MOST_SAMPLES, addSample, remembered, removeSample, samples, saveSample, takeOverFirst } =
  await import('../web/app/samples.js');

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
  assert.deepEqual(pictureOf(tidyScreen(null), { fir: 'slim' }).looks, { kind: 'slim', baubles: true, base: 0 });
  assert.equal(pictureOf(tidyScreen(null), { table: true, height: 0.7 }).looks.base, 0.5);
  assert.equal(
    pictureOf(tidyScreen(null), { table: true, height: 1.5 }).looks.base,
    0,
    'a large tree stands on the floor',
  );
  assert.equal(
    pictureOf(tidyScreen({ tree: 'slim' }), { fir: 'spruce' }).looks.kind,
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
    const { look, layout } = copyOf(tidyScreen({ tree: id }));
    const sample = readyTree(id);
    assert.ok(layout.guessed && tidyLook(look), id);
    near(widened(layout, look.width), sample.layout, 0.01);
    assert.equal(look.fir, sample.fir);
  }
  const { look, layout } = copyOf(tidyScreen({ tree: 'top', fir: 'slim', baubles: false }));
  assert.deepEqual([look.fir, look.baubles, layout.wound.from, layout.wound.turns], ['slim', false, 'top', 9]);
  assert.equal(copyOf(tidyScreen({ tree: 'small' })).look.table, true);
  assert.equal(copyOf(tidyScreen({ tree: 'spiral' })).layout.wound.regular, true);
  assert.equal(copyOf(tidyScreen({ tree: 'nonsense' })).layout, null);
});

test('samples have names of their own, and the arrangement of before is the first', () => {
  const first = takeOverFirst(remembered(tidyScreen(OLD)), say);
  assert.deepEqual(
    samples().map(s => [s.id, s.name, s.own.turns, s.fir, s.baubles]),
    [['s-first', 'Sample 1', 9, 'spruce', false]],
  );
  assert.equal(first.id, 's-first');
  assert.equal(takeOverFirst(first, say), first, 'only once');
  const second = addSample({ own: STARTER, fir: 'slim', baubles: true }, say);
  const named = addSample({ own: STARTER, name: 'Grandma' }, say);
  const again = addSample({ own: STARTER, name: 'Grandma' }, say);
  assert.deepEqual([second.name, named.name, again.name], ['Sample 2', 'Grandma', 'Sample 4']);
  saveSample({ ...second, name: 'Hall' });
  assert.equal(remembered(tidyScreen(second)).name, 'Hall', 'as another tab left it');
  removeSample(second.id);
  assert.deepEqual(
    [remembered(tidyScreen(second)).id, samples().length],
    [null, 3],
    "one that is gone is still shown, but nobody's",
  );
  while (samples().length < MOST_SAMPLES) assert.ok(addSample({ own: STARTER }, say));
  assert.equal(addSample({ own: STARTER }, say), null);

  const link = screenLink({ ...named, name: 'Ünnep & <b>fa</b>' });
  const back = screenIn('#show=sea' + link);
  assert.deepEqual([back.tree, back.name, back.own], ['own', 'Ünnep & <b>fa</b>', named.own]);
  assert.equal(screenIn('#show=sea&tree=slim&called=x').name, undefined, 'the ready ones have theirs');
});

// ---------------------------------------------------------------- on a server
const file = name => path.join(DATA, name);
const json = name => JSON.parse(fs.readFileSync(file(name + '.json'), 'utf8'));
const light = (n, leds = 200) => ({ name: '', driver: 'pretend', address: '192.0.2.' + n, leds });
const get = async (home, what, tree = 1) => (await fetch(`${home.url}api/${what}?tree=${tree}`)).json();
const setUp = async (home, tree, strings, more = {}) =>
  home.post('setup?tree=' + tree, { revision: (await get(home, 'setup', tree)).revision, strings, ...more });
const reach = layout => Math.max(...layout.strings.flatMap(s => s.points).map(([x, y]) => Math.hypot(x, y)));
const heights = layout => layout.strings.map(s => s.points.map(p => p[2]));

test(
  "the look of a real tree is everybody's, and what is measured stays where it is",
  { timeout: 120000 },
  async () => {
    fs.mkdirSync(file('drivers'), { recursive: true });
    fs.writeFileSync(
      file('drivers/pretend.js'),
      `export default { id: 'pretend', name: 'Pretended', settings: [{ key: 'address', label: 'Address', required: true }, { key: 'leds', label: 'LEDs' }],
    async discover() { return []; }, async open({ leds }) { return { leds, fps: 30, async start() {}, paint() {}, async stop() {}, async health() { return { ok: true, detail: '' }; }, close() {} }; } };`,
    );
    let home = await start();
    await home.playing();
    assert.equal((await home.state()).look, null);
    assert.ok(!fs.existsSync(file('look.json')), 'nothing is kept before somebody says something');
    // The first tree is there from the start: it may begin as a sample.
    const begun = await home.post('tree', { id: '1', sample: { tree: 'stacked' } });
    assert.deepEqual([begun.status, begun.look.fir, begun.set_up, begun.trees], [200, 'nordmann', false, undefined]);
    assert.deepEqual(
      (await home.playing()).strings.map(s => [s.driver, s.leds]),
      Array(4).fill(['simulated', 100]),
    );
    near(await get(home, 'layout'), readyTree('stacked').layout, 0.01);
    const answers = (await get(home, 'setup')).wound;
    assert.deepEqual([answers.turns, answers.stacked], [16, true]);

    assert.equal((await setUp(home, 1, [light(1), light(2)], { wound: { ...answers, junk: 1 } })).status, 200);
    const plain = await get(home, 'layout');
    const before = await home.playing();
    assert.deepEqual(
      [before.look.width, plain.guessed, plain.strings.map(s => s.points.length)],
      [0.5, true, [200, 200]],
    );
    near(plain, widened({ ...naturalTree({ leds: [200, 200], ...answers }), guessed: true }, 0.5), 0.01);
    assert.equal(
      (await home.post('tree', { id: '1', sample: { tree: 'slim' } })).status,
      409,
      'with lights on it, it does not begin anew',
    );

    for (const bad of [{}, { fir: 'oak' }, { height: 'x' }]) assert.equal((await home.post('look', bad)).status, 400);
    const wide = await home.post('look', { width: 1 });
    const other = await home.post('look', { fir: 'spruce' });
    assert.deepEqual(
      [other.look.fir, other.look.width, other.look.height],
      ['spruce', 1, 1.5],
      'only what was said changes',
    );
    assert.notEqual(wide.drawn, before.drawn);
    assert.equal(other.drawn, wide.drawn);
    const wider = await get(home, 'layout');
    assert.ok(Math.abs(reach(wider) / reach(plain) - 2) < 0.01);
    assert.deepEqual(heights(wider), heights(plain));

    // Measured, here by hand: from now on the places are what they are.
    assert.equal(
      (
        await home.post('scan/by_hand', {
          strings: [
            [5, 60, 110],
            [8, 70, 120],
          ],
          clockwise: true,
        })
      ).status,
      200,
    );
    const map = await get(home, 'layout');
    const { drawn } = await home.state();
    assert.deepEqual(
      [(await home.post('look', { width: 0.3, height: 1.2 })).drawn, await get(home, 'layout')],
      [drawn, map],
    );
    await stop(home.server);
    home = await start();
    assert.deepEqual(
      [(await home.state()).look, await get(home, 'layout')],
      [{ fir: 'spruce', baubles: true, table: false, width: 0.3, height: 1.2 }, map],
    );
    await stop(home.server);
    for (const ending of ['', '.bak']) fs.writeFileSync(file('look.json' + ending), '{"width":"wide","fir":5}');
    home = await start();
    assert.deepEqual([(await home.state()).look, await get(home, 'layout')], [null, map]);
    // Measuring takes ten minutes: with its strings taken away it is still not given up for a sample.
    assert.equal((await setUp(home, 1, [])).status, 200);
    assert.deepEqual([(await home.state()).set_up, (await home.state()).measured], [false, true]);
    assert.equal((await home.post('tree', { id: '1', sample: { tree: 'slim' } })).status, 409);
    assert.deepEqual(
      json('layout').strings.map(one => one.points),
      map.strings.map(one => one.points),
    );
    await stop(home.server);
  },
);

test(
  'another tree begins as a copy, and what is real takes the place of what is not',
  { timeout: 120000 },
  async () => {
    const home = await start();
    const first = JSON.stringify([await get(home, 'layout'), (await home.state()).look]);
    const own = { ...STARTER, strings: 1, leds: 120, turns: 11, width: 0.7, height: 0.8, from: 'top', seed: 77 };
    const { status, saved } = await home.post('tree', {
      name: 'Hall',
      sample: { tree: 'own', own, fir: 'slim', table: true },
    });
    assert.deepEqual([status, saved], [200, '2']);
    const look = { fir: 'slim', baubles: true, table: true, width: 0.7, height: 0.8 };
    const state = await get(home, 'state', 2);
    assert.deepEqual([state.look, state.set_up, json('trees/2/look')], [look, false, look]);
    near(await get(home, 'layout', 2), readyTree('own', own).layout, 0.01);
    const { wound } = await get(home, 'setup', 2);
    assert.deepEqual(wound, { turns: 11, from: 'top', clockwise: false, stacked: false, seed: 77 });
    assert.equal((await setUp(home, 2, [light(3, 60)], { wound })).status, 200);
    const now = await get(home, 'state', 2);
    const layout = await get(home, 'layout', 2);
    assert.deepEqual(
      [now.look, now.set_up, layout.strings.map(s => s.points.length), layout.wound],
      [look, true, [60], wound],
    );
    assert.equal(
      JSON.stringify([await get(home, 'layout'), (await home.state()).look]),
      first,
      'the other tree does not notice',
    );
    assert.equal((await home.post('tree', { name: 'Bare' })).status, 200, 'an old page asks for one without a sample');
    assert.deepEqual([(await get(home, 'state', 3)).look, await get(home, 'layout', 3)], [null, null]);
  },
);
