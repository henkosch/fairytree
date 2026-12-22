/* The whole program as a new user meets it: no settings, no lights. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import { eventually } from './fake-govee.js';

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-server-')), DATA = path.join(ROOT, 'data');
const running = [];
const stop = async server => { if (server.exitCode === null && !server.signalCode) { server.kill('SIGKILL'); await new Promise(r => server.once('exit', r)); } };
after(async () => { await Promise.all(running.map(stop)); fs.rmSync(ROOT, { recursive: true, force: true }); });

async function start(...args) {
  const server = spawn(process.execPath, [path.join(import.meta.dirname, '..', 'server.js'), '--port', '0', '--data', DATA, ...args]);
  running.push(server);
  let said = '';
  server.stdout.on('data', d => { said += d; });
  server.stderr.on('data', d => { said += d; });
  await eventually('the server listens', () => /localhost:\d+/.test(said));
  const url = `http://localhost:${/localhost:(\d+)/.exec(said)[1]}/`;
  const state = async () => (await fetch(url + 'api/state')).json();
  const playing = async () => { let s; do { await new Promise(r => setTimeout(r, 50)); s = await state(); } while (!s.strings.length || !s.strings.every(x => x.playing)); return s; };
  const post = async (what, body) => { const r = await fetch(url + 'api/' + what, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) }); return { status: r.status, ...await r.json() }; };
  return { server, url, state, playing, post };
}

test('starts with nothing, plays, does what it is asked, and goes on after a crash', { timeout: 30000 }, async () => {
  const first = await start(), { post } = first;
  const state = await first.playing();
  assert.equal(state.show.id, 'candles');
  assert.deepEqual(state.strings.map(s => [s.driver, s.leds, s.points, s.ok]), [['simulated', 200, 200, true], ['simulated', 200, 200, true]]);
  assert.ok(!fs.existsSync(DATA), 'nothing is written until there is something to keep');
  assert.equal((await fetch(first.url)).status, 200);

  assert.equal((await post('show', { id: 'aurora', params: { seed: 5 } })).show.id, 'aurora');
  const { since } = (await first.state()).show;
  assert.deepEqual((await post('show', { id: 'aurora', params: { seed: 6 } })).show, { id: 'aurora', params: { seed: 6 }, since });
  assert.deepEqual((await post('favourite', { id: 'snow', on: true })).favourites, ['snow']);
  assert.deepEqual((await post('favourite', { id: 'aurora', on: true })).favourites, ['snow', 'aurora']);
  assert.deepEqual((await post('favourite', { id: 'snow', on: false })).favourites, ['aurora']);
  const rotating = await post('rotate', { on: true });
  assert.ok(rotating.rotate && rotating.next_s > 100, 'a favourite is on: it gets its turn');

  for (const bad of [{ id: 'nonsense' }, {}, '{', '5', { id: 'aurora', params: [1] }, { id: ['aurora'] }]) assert.equal((await post('show', bad)).status, 400, JSON.stringify(bad));
  assert.equal((await post('favourite', { id: '__proto__', on: true })).status, 400);
  assert.equal((await post('nonsense', {})).status, 404);
  assert.equal((await first.state()).show.id, 'aurora');

  const log = await (await fetch(first.url + 'api/log')).text();
  assert.match(log, /^version /);
  assert.match(log, /show aurora/);
  assert.doesNotMatch(log, /\d+\.\d+\.\d+\.\d+:/);

  await new Promise(r => setTimeout(r, 1100));      // tuning is saved within a second
  await stop(first.server);
  const second = await start(), again = await second.playing();
  assert.deepEqual(again.show, { id: 'aurora', params: { seed: 6 }, since });
  assert.deepEqual([again.favourites, again.rotate], [['aurora'], true]);
  assert.equal((await second.post('show', { id: null })).show.id, null);
  await stop(second.server);
});

test('with --no-players it only serves the pages', { timeout: 10000 }, async () => {
  const pages = await start('--no-players'), state = await pages.state();
  assert.equal(state.players, false);
  assert.deepEqual(state.strings, []);
});
