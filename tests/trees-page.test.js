/* The page's connection when a home has several trees: one for each, and nothing
 * said about one is taken for another. With a made-up browser and server. And
 * the effects, which have to do with all trees at a time. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { eventually, pause, settled } from './help/wait.js';

globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.document = { hidden: false, addEventListener() {} };
globalThis.location = new URL('http://localhost:1234/');
const { connect, lookAt } = await import('../frontend/data/connection.js');
const { openTreeSwitch } = await import('../frontend/data/tree-switch.js');
const { layoutInUse, strings, useLayout } = await import('../player/drawing/built-in-effects.js');
const { openEffectRun } = await import('../player/drawing/effect-run.js');
const { runFlashes } = await import('../effects/engine/flashing.js');
const { treeOf } = await import('../tools/lib/measure.js');
const { placesOf } = await import('../effects/engine/draw.js');

const simulated = { driver: 'simulated', ok: true };
const real = { driver: 'govee', ok: true };
const server = { asked: [], open: [], slow: false, gone: [], shows: { 1: 'candles', 2: 'aurora' } };
globalThis.fetch = async (address, { body } = {}) => {
  const url = new URL(address, 'http://x/');
  const tree = url.searchParams.get('tree') ?? '1';
  const given = body && JSON.parse(body);
  server.asked.push(address.slice(4) + (body ? ' ' + body : ''));
  if (server.gone.includes(tree)) return { ok: false, status: 404, json: async () => ({ error: 'unknown tree' }) };
  if (given && 'id' in given)
    for (const one of url.searchParams.has('all') ? [1, 2] : [tree]) server.shows[one] = given.id;
  const state = {
    tree,
    trees: [
      { id: '1', real: false },
      { id: '2', real: true },
    ],
    show: { id: server.shows[tree], params: {} },
    shown_s: 1,
    players: true,
    strings: [tree === '1' ? simulated : real],
  };
  if (server.slow) await new Promise(go => server.open.push(go));
  return { ok: true, status: 200, json: async () => structuredClone(state) };
};
/** Looks at a tree: { connection, heard, end }. */
async function looking(at, how = lookAt) {
  const end = new AbortController();
  const connection = await how({ ...at, signal: end.signal });
  const heard = [];
  connection.watch(s => heard.push(s));
  await settled();
  return { connection, heard, end };
}

test('every request says which tree it is about; without one it is the first', async () => {
  const first = await looking({}, connect);
  const second = await looking({ tree: '2' });
  server.asked.length = 0;
  await first.connection.lights({ on: true });
  await second.connection.lights({ on: true });
  await second.connection.layout();
  await second.connection.scan.state();
  await second.connection.setup.get();
  assert.deepEqual(server.asked, [
    'lights {"on":true}',
    'lights?tree=2 {"on":true}',
    'layout?tree=2',
    'scan/state?tree=2',
    'setup?tree=2',
  ]);
  assert.equal(first.heard.at(-1).show.id, 'candles');
  assert.equal(second.heard.at(-1).show.id, 'aurora');
  first.end.abort();
  second.end.abort();
});

test('all trees: only what is chosen goes to all of them', async () => {
  const { connection, end } = await looking({ all: true });
  assert.equal(connection.can.tree, true, 'one of them is real');
  server.asked.length = 0;
  await connection.show('snow');
  await connection.lights({ brightness: 40 });
  await connection.rotate(true);
  assert.deepEqual(server.asked, [
    'show?all {"id":"snow","params":{}}',
    'lights?all {"brightness":40}',
    'rotate {"on":true}',
  ]);
  assert.deepEqual(server.shows, { 1: 'snow', 2: 'snow' });
  end.abort();
});

test('who looks at another tree hears nothing more of this one, but the last choice arrives', async () => {
  const { connection, heard, end } = await looking({});
  server.slow = true;
  connection.show('galaxy');
  const last = connection.show('sea');
  await eventually('an answer waits', () => server.open.length);
  end.abort();
  heard.length = 0;
  server.slow = false;
  server.open.splice(0).forEach(go => go());
  await last;
  assert.equal(server.shows[1], 'sea');
  await pause(50);
  assert.deepEqual(heard, []);
});

test('a tree that was removed says so, and is no reason to do without the server', async () => {
  const { heard, connection, end } = await looking({ tree: '2' });
  server.gone.push('2');
  await connection.lights({ on: true }).catch(() => {});
  connection.show('sea').catch(() => {}); // its refusal asks for the state
  await eventually('it hears that the tree is gone', () => heard.at(-1).gone);
  end.abort();
  const again = await looking({ tree: '2' }, connect);
  assert.equal(again.heard.at(-1).tree, '1');
  assert.ok(again.connection.can.setup);
  again.end.abort();
  server.gone.length = 0;
});

test('what is tapped on the way to another tree is for that one', async () => {
  Object.assign(server.shows, { 1: 'candles', 2: 'aurora' });
  const ending = new AbortController();
  const first = await connect({ signal: ending.signal });
  const treeSwitch = openTreeSwitch(first, ending);
  const heard = [];
  first.watch(s => heard.push(s));
  await settled();
  server.asked.length = 0;
  server.slow = true;
  const arriving = treeSwitch.go({ tree: '2', all: false });
  // The chooser names it at once.
  assert.equal(treeSwitch.going.tree, '2');
  assert.equal(treeSwitch.going.all, false);
  const tapped = treeSwitch.there().then(to => {
    to.show('sea');
    return to.lights({ brightness: 40 });
  });
  await eventually('an answer waits', () => server.open.length);
  assert.ok(!server.asked.some(a => /^(show|lights)/.test(a)), 'nothing goes to the tree before');
  const letGo = setInterval(() => server.open.splice(0).forEach(go => go()), 10);
  const { connection } = await arriving;
  connection.watch(s => heard.push(s));
  assert.equal(heard.at(-1).show.id, 'sea', 'the picture goes on with it');
  await tapped;
  await eventually('the choice arrives', () => server.shows[2] === 'sea');
  assert.equal(server.shows[1], 'candles');
  assert.equal(treeSwitch.going, null);
  assert.equal(await treeSwitch.there(), connection);
  assert.ok(server.asked.includes('lights?tree=2 {"brightness":40}'));

  // Two trees one after the other: each gets what was tapped while it was named.
  server.asked.length = 0;
  const one = treeSwitch.go({ tree: null, all: false });
  const forOne = treeSwitch.there().then(to => to.show('snow'));
  const all = treeSwitch.go({ tree: '2', all: true });
  const forAll = treeSwitch.there().then(to => to.lights({ on: true }));
  assert.equal(await one, null);
  await all;
  await Promise.all([forOne, forAll]);
  assert.ok(server.asked.includes('show {"id":"snow","params":{}}'), server.asked.join());
  assert.ok(server.asked.includes('lights?tree=2&all {"on":true}'), server.asked.join());

  // It cannot be reached: the page stays, and nothing went to the wrong tree.
  server.gone.push('2');
  server.asked.length = 0;
  const { connection: still } = { connection: await treeSwitch.there() };
  const failing = treeSwitch.go({ tree: '2', all: false });
  const lost = treeSwitch.there().then(to => to.show('disco'));
  await assert.rejects(failing);
  await assert.rejects(lost);
  assert.equal(await treeSwitch.there(), still);
  assert.ok(!server.asked.some(a => a.startsWith('show')));
  clearInterval(letGo);
  server.slow = false;
  server.gone.length = 0;
  document.hidden = true;
});

test('several trees are drawn in turn, and the one in use stays', async () => {
  const few = treeOf('1x50');
  const before = strings();
  const flashes = layout =>
    runFlashes(openEffectRun({ effect: 'glitter_wave' }, { layout }), placesOf(layout), {}, { seconds: 10 });
  assert.deepEqual(await Promise.all([flashes(few), flashes(layoutInUse())]), [true, false]);
  assert.equal(strings(), before);

  // Two that play at the same time, picture by picture.
  const how = { string: 1, fps: 30, params: {}, seconds: () => 5 };
  const plays = [few, layoutInUse()].map(layout => openEffectRun({ effect: 'steam_train' }, { layout }).play(how));
  await Promise.all(plays.map(play => play.ready));
  const together = [5, 6, 7].map(second => plays.map(play => play.at(second)));
  for (const [k, layout] of [few, layoutInUse()].entries()) {
    const alone = openEffectRun({ effect: 'steam_train' }, { layout }).play(how);
    await alone.ready;
    assert.deepEqual(
      [5, 6, 7].map(alone.at),
      together.map(pictures => pictures[k]),
    );
    assert.equal(alone.at(5).length, layout.strings[0].points.length);
  }
});

test('a layout that cannot be used changes nothing', async () => {
  const before = strings();
  assert.throws(() => useLayout({ strings: [] }), /layout/);
  assert.throws(() => openEffectRun({ effect: 'candles' }, { layout: { strings: [] } }), /layout/);
  assert.equal(strings(), before);
});
