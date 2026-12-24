/* How the real trees look, and what they get from the samples: kept on the
 * server, the same for everybody. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { DATA, kept, start, stop } from './help/run-server.js';
import { widened } from '../shared/trees/look.js';
import naturalTree from '../shared/trees/natural.js';
import { STARTER, readyTree } from '../shared/trees/ready.js';

const near = (a, b, by) =>
  a.strings.forEach((s, i) =>
    s.points.forEach((p, k) =>
      p.forEach((v, c) => assert.ok(Math.abs(v - b.strings[i].points[k][c]) < by, `${v} ${b.strings[i].points[k][c]}`)),
    ),
  );

const file = name => path.join(DATA, name);
const light = (n, leds = 200) => ({ name: '', driver: 'pretend', address: '169.254.2.' + n, leds });
const get = (home, what, tree) => home.get(what, tree);
const setUp = async (home, tree, strings, more = {}) =>
  home.post('setup', { revision: (await get(home, 'setup', tree)).revision, strings, ...more }, tree);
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
    assert.equal(begun.status, 200);
    assert.equal(begun.look.fir, 'nordmann');
    assert.equal(begun.set_up, false);
    assert.equal(begun.trees, undefined);
    assert.deepEqual(
      (await home.playing()).strings.map(s => [s.driver, s.leds]),
      Array(4).fill(['simulated', 100]),
    );
    near(await get(home, 'layout'), readyTree('stacked').layout, 0.01);
    const answers = (await get(home, 'setup')).wound;
    assert.equal(answers.turns, 16);
    assert.equal(answers.stacked, true);

    assert.equal((await setUp(home, 1, [light(1), light(2)], { wound: { ...answers, junk: 1 } })).status, 200);
    const plain = await get(home, 'layout');
    const before = await home.playing();
    assert.equal(before.look.width, 0.5);
    assert.equal(plain.guessed, true);
    assert.deepEqual(
      plain.strings.map(s => s.points.length),
      [200, 200],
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
    // Only what was said changes.
    assert.equal(other.look.fir, 'spruce');
    assert.equal(other.look.width, 1);
    assert.equal(other.look.height, 1.5);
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
    assert.equal((await home.post('look', { width: 0.3, height: 1.2 })).drawn, drawn);
    assert.deepEqual(await get(home, 'layout'), map);
    await stop(home.server);
    home = await start();
    assert.deepEqual((await home.state()).look, {
      fir: 'spruce',
      baubles: true,
      table: false,
      width: 0.3,
      height: 1.2,
    });
    assert.deepEqual(await get(home, 'layout'), map);
    await stop(home.server);
    for (const ending of ['', '.bak']) fs.writeFileSync(file('look.json' + ending), '{"width":"wide","fir":5}');
    home = await start();
    assert.equal((await home.state()).look, null);
    assert.deepEqual(await get(home, 'layout'), map);
    // Measuring takes ten minutes: with its strings taken away it is still not given up for a sample.
    assert.equal((await setUp(home, 1, [])).status, 200);
    assert.equal((await home.state()).set_up, false);
    assert.equal((await home.state()).measured, true);
    assert.equal((await home.post('tree', { id: '1', sample: { tree: 'slim' } })).status, 409);
    assert.deepEqual(
      kept('layout').strings.map(one => one.points),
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
    assert.equal(status, 200);
    assert.equal(saved, '2');
    const look = { fir: 'slim', baubles: true, table: true, width: 0.7, height: 0.8 };
    const state = await get(home, 'state', 2);
    assert.deepEqual(state.look, look);
    assert.equal(state.set_up, false);
    assert.deepEqual(kept('trees/2/look'), look);
    near(await get(home, 'layout', 2), readyTree('own', own).layout, 0.01);
    const { wound } = await get(home, 'setup', 2);
    assert.deepEqual(wound, { turns: 11, from: 'top', clockwise: false, stacked: false, seed: 77 });
    assert.equal((await setUp(home, 2, [light(3, 60)], { wound })).status, 200);
    const now = await get(home, 'state', 2);
    const layout = await get(home, 'layout', 2);
    assert.deepEqual(now.look, look);
    assert.equal(now.set_up, true);
    assert.deepEqual(
      layout.strings.map(s => s.points.length),
      [60],
    );
    assert.deepEqual(layout.wound, wound);
    const refused = await home.post('tree', { id: '2', name: 'Attic', sample: { tree: 'slim' } });
    assert.equal(refused.status, 409);
    assert.equal(kept('trees').at(-1).name, 'Hall', 'nothing of what is refused stays');
    assert.equal(
      JSON.stringify([await get(home, 'layout'), (await home.state()).look]),
      first,
      'the other tree does not notice',
    );
    assert.equal((await home.post('tree', { name: 'Bare' })).status, 200, 'an old page asks for one without a sample');
    assert.equal((await get(home, 'state', 3)).look, null);
    assert.deepEqual(await get(home, 'layout', 3), null);
  },
);
