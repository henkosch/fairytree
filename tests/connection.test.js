/* The page's connection in its two forms, with a made-up browser around it. */
import assert from 'node:assert/strict';
import test from 'node:test';

const stored = new Map();
globalThis.localStorage = { getItem: k => stored.get(k) ?? null, setItem: (k, v) => stored.set(k, v) };
globalThis.document = { hidden: false, addEventListener() {} };
const { connect } = await import('../web/app/connection.js');

const SERVER = ['can', 'favourite', 'layout', 'rotate', 'saveClip', 'show', 'watch'];
const at = address => { globalThis.location = new URL(address); };
const noFetch = () => { throw new Error('asked for something'); };

test('on GitHub Pages it works without asking anybody', async () => {
  at('https://someone.github.io/magic-fairy-tree/'); globalThis.fetch = noFetch;
  const connection = await connect(), heard = [];
  assert.deepEqual(Object.keys(connection).sort(), SERVER);
  assert.equal(connection.can.tree, false);
  connection.watch(s => heard.push(s));
  assert.equal(heard[0].show.id, null);
  await connection.show('candles', {});
  await new Promise(r => setTimeout(r, 30));
  const tuned = await connection.show('candles', { count: 20 });
  assert.deepEqual(tuned.show.params, { count: 20 });
  assert.ok(tuned.show.seconds >= 0.02, 'tuning does not start the effect over');
  assert.deepEqual((await connection.favourite('candles', true)).favourites, ['candles']);
  assert.deepEqual((await connection.favourite('candles', false)).favourites, []);
  assert.equal(heard.length, 5);
});

test('the browser remembers, and rotation goes on to another favourite', async () => {
  const connection = await connect(); let state;
  connection.watch(s => { state = s; });
  assert.equal(state.show.id, 'candles');
  await connection.favourite('aurora', true); await connection.favourite('galaxy', true);
  await connection.rotate(true);                          // candles is no favourite: it gives way at once
  await new Promise(r => setTimeout(r, 30));
  assert.ok(['aurora', 'galaxy'].includes(state.show.id) && state.next_s >= 119);
  await connection.rotate(false);
});

test('?demo leaves a server alone, and without a server it is the demo', async () => {
  at('http://localhost:1234/?demo'); globalThis.fetch = noFetch;
  assert.equal((await connect()).can.tree, false);
  at('http://localhost:1234/'); globalThis.fetch = async () => ({ ok: false });
  assert.equal((await connect()).can.tree, false);
});

test('with a server: the same methods, and only the last of many changes is sent', async t => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  at('http://localhost:1234/');
  const asked = [], state = { show: { id: 'candles', params: {}, since: new Date(Date.now() - 5000).toISOString() }, favourites: [], rotate: false, players: true, strings: [] };
  let answerLate = null;
  globalThis.fetch = async (path, { method = 'GET', body } = {}) => {
    asked.push(`${method} ${path} ${body || ''}`.trim());
    const now = JSON.stringify(state);
    if (path === 'api/show') { const { id, params } = JSON.parse(body); state.show = { id, params, since: new Date().toISOString() }; }
    if (path === 'api/state' && answerLate) await answerLate;
    return { ok: true, headers: new Headers(), json: async () => JSON.parse(path === 'api/show' ? JSON.stringify(state) : now) };
  };
  const connection = await connect(), heard = [];
  assert.deepEqual(Object.keys(connection).sort(), [...SERVER, 'setup'].sort());
  assert.ok(connection.can.tree && connection.can.setup);
  connection.watch(s => heard.push(s));
  assert.ok(Math.abs(heard[0].show.seconds - 5) < 0.5);
  await new Promise(r => setImmediate(r));

  // A question asked before a change and answered after it is old news.
  let answer; answerLate = new Promise(r => { answer = r; });
  t.mock.timers.tick(3000);
  asked.length = 0; heard.length = 0;
  await Promise.all([1, 2, 3, 4, 5].map(n => connection.show('galaxy', { arms: n })));
  answer(); await new Promise(r => setImmediate(r));
  assert.deepEqual(asked, ['POST api/show {"id":"galaxy","params":{"arms":1}}', 'POST api/show {"id":"galaxy","params":{"arms":5}}']);
  assert.ok(heard.every(s => s.show.id === 'galaxy'));
});
