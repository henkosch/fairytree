/* The page's connection when a home has several trees: one for each, and nothing
 * said about one is taken for another. With a made-up browser and server. And
 * the effects, which have to do with all trees at a time. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { openOwnEffects } from '../server/own-effects.js';
import { openStore } from '../server/store.js';

globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.document = { hidden: false, addEventListener() {} };
globalThis.location = new URL('http://localhost:1234/');
const { connect, lookAt } = await import('../web/app/connection.js');
const { openWay } = await import('../web/app/way.js');
const { flashesOn, load, strings } = await import('../player/effects.js');
const { treeOf } = await import('../tools/measure.js');

const soon = (ms = 20) => new Promise(r => setTimeout(r, ms));
const until = async what => {
  for (let i = 0; i < 300 && !what(); i++) await soon(10);
  assert.ok(what());
};
const simulated = { driver: 'simulated', ok: true };
const real = { driver: 'govee', ok: true };
const server = { asked: [], open: [], slow: false, gone: [], shows: { 1: 'candles', 2: 'aurora' } };
globalThis.fetch = async (path, { body } = {}) => {
  const url = new URL(path, 'http://x/');
  const tree = url.searchParams.get('tree') ?? '1';
  const given = body && JSON.parse(body);
  server.asked.push(path.slice(4) + (body ? ' ' + body : ''));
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
  await soon();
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
  assert.deepEqual([first.heard.at(-1).show.id, second.heard.at(-1).show.id], ['candles', 'aurora']);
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
  await until(() => server.open.length);
  end.abort();
  heard.length = 0;
  server.slow = false;
  server.open.splice(0).forEach(go => go());
  await last;
  assert.equal(server.shows[1], 'sea');
  await soon(50);
  assert.deepEqual(heard, []);
});

test('a tree that was removed says so, and is no reason to do without the server', async () => {
  const { heard, connection, end } = await looking({ tree: '2' });
  server.gone.push('2');
  await connection.lights({ on: true }).catch(() => {});
  connection.show('sea').catch(() => {}); // its refusal asks for the state
  await until(() => heard.at(-1).gone);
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
  const way = openWay(first, ending);
  const heard = [];
  first.watch(s => heard.push(s));
  await soon();
  server.asked.length = 0;
  server.slow = true;
  const arriving = way.go({ tree: '2', all: false });
  assert.deepEqual([way.going.tree, way.going.all], ['2', false], 'the chooser names it at once');
  const tapped = way.there().then(to => {
    to.show('sea');
    return to.lights({ brightness: 40 });
  });
  await until(() => server.open.length);
  assert.ok(!server.asked.some(a => /^(show|lights)/.test(a)), 'nothing goes to the tree before');
  const letGo = setInterval(() => server.open.splice(0).forEach(go => go()), 10);
  const { connection } = await arriving;
  connection.watch(s => heard.push(s));
  assert.equal(heard.at(-1).show.id, 'sea', 'the picture goes on with it');
  await tapped;
  await until(() => server.shows[2] === 'sea');
  assert.deepEqual([server.shows[1], way.going, await way.there()], ['candles', null, connection]);
  assert.ok(server.asked.includes('lights?tree=2 {"brightness":40}'));

  // Two trees one after the other: each gets what was tapped while it was named.
  server.asked.length = 0;
  const one = way.go({ tree: null, all: false });
  const forOne = way.there().then(to => to.show('snow'));
  const all = way.go({ tree: '2', all: true });
  const forAll = way.there().then(to => to.lights({ on: true }));
  assert.equal(await one, null);
  await all;
  await Promise.all([forOne, forAll]);
  assert.ok(
    server.asked.includes('show {"id":"snow","params":{}}') && server.asked.includes('lights?tree=2&all {"on":true}'),
    server.asked.join(),
  );

  // It cannot be reached: the page stays, and nothing went to the wrong tree.
  server.gone.push('2');
  server.asked.length = 0;
  const { connection: still } = { connection: await way.there() };
  const failing = way.go({ tree: '2', all: false });
  const lost = way.there().then(to => to.show('disco'));
  await assert.rejects(failing);
  await assert.rejects(lost);
  assert.equal(await way.there(), still);
  assert.ok(!server.asked.some(a => a.startsWith('show')));
  clearInterval(letGo);
  server.slow = false;
  server.gone.length = 0;
  document.hidden = true;
});

test('flashing is measured on another tree beside the one in use', async () => {
  await load(null);
  const before = strings().map(s => s.length);
  const few = await flashesOn(treeOf('1x50'));
  assert.deepEqual([strings().map(s => s.length), await few('glitter_wave', {}, 10)], [before, true]);
  const { flashes } = await import('../player/effects.js');
  assert.equal(await flashes('glitter_wave', {}, 10), false);
});

test('an effect somebody wrote has to work on all trees', { timeout: 60000 }, async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-several-'));
  const problems = {};
  fs.mkdirSync(path.join(folder, 'effects'));
  const file = (name, count) =>
    fs.writeFileSync(
      path.join(folder, 'effects', name),
      `import { geo } from 'magic-fairy-tree';\nexport default { colors: (t, p) => ${count}.map(() => [90, 20, 0]) };\n`,
    );
  file('good.js', 'geo(p)');
  file('fifty.js', 'Array(50).fill()');
  const own = openOwnEffects({
    store: openStore(folder),
    program: '1',
    layouts: () => [treeOf('1x50'), treeOf('1x60')],
    changed() {},
  });
  try {
    for (let s = own.state(); s.effects.length + s.broken.length < 2; s = own.state()) await soon(100);
    for (const { file, message } of own.state().broken) problems[file] = message;
    assert.deepEqual(
      own.state().effects.map(e => e.id),
      ['own-good'],
    );
    assert.match(problems['fifty.js'], /60 colours/);
  } finally {
    own.close();
    fs.rmSync(folder, { recursive: true, force: true });
  }
});
