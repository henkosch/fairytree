/* What the page asks of the scan, on a real server without lights and without ffmpeg. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import { compare, phonesAround, viewOf } from '../scan/simulate.js';
import naturalTree from '../web/trees/natural.js';
import { eventually } from './fake-govee.js';

const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-scan-server-')), SCANS = path.join(DATA, 'scans');
let server = null;
const stop = async () => { if (server?.exitCode === null && !server.signalCode) { server.kill('SIGKILL'); await new Promise(r => server.once('exit', r)); } };
after(async () => { await stop(); fs.rmSync(DATA, { recursive: true, force: true, maxRetries: 10 }); });

async function start() {
  await stop();
  server = spawn(process.execPath, [path.join(import.meta.dirname, '..', 'server.js'), '--port', '0', '--data', DATA, '--no-players'], { env: { ...process.env, FFMPEG: 'no-such-program' } });
  let said = '';
  for (const out of [server.stdout, server.stderr]) out.on('data', d => { said += d; });
  await eventually('the server listens', () => /localhost:\d+/.test(said));
  const url = `http://localhost:${/localhost:(\d+)/.exec(said)[1]}/api/`;
  const answer = async r => ({ status: r.status, ...await r.json() });
  return {
    get: async what => answer(await fetch(url + what)),
    post: async (what, body = {}) => answer(await fetch(url + 'scan/' + what, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })),
    piece: async (id, at, bytes) => answer(await fetch(`${url}scan/upload?id=${id}&at=${at}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: bytes })),
  };
}
/** The state of the scan, once it is as wanted. */
async function once(get, wanted) {
  for (;;) { const state = await get('scan/state'); if (wanted(state)) return state; await new Promise(r => setTimeout(r, 100)); }
}
const layoutNow = () => JSON.parse(fs.readFileSync(path.join(DATA, 'layout.json'), 'utf8'));

test('takes a video in pieces, goes on where it stopped, and refuses what is none', { timeout: 30000 }, async () => {
  let { get, post, piece } = await start();
  const state = await get('scan/state');
  assert.deepEqual([state.leds, state.videos, state.map, state.next, state.pattern], [[200, 200], [], null, 'front', false]);
  assert.ok(!fs.existsSync(SCANS), 'nothing is written until there is something to keep');

  const film = Buffer.alloc(3000, 7); film.write('ftypqt', 4, 'latin1');
  assert.equal((await post('video', { name: 'a.mov' })).status, 400);
  assert.equal((await post('video', { name: 'a.mov', size: 5e9 })).status, 413);
  const { id, have } = await post('video', { name: 'a.mov', size: film.length });
  assert.equal(have, 0);
  assert.equal((await piece(id, 0, film.subarray(0, 1000))).have, 1000);
  // The answer got lost and the piece comes again; then one that would leave a hole.
  assert.deepEqual(await piece(id, 0, film.subarray(0, 1000)), { status: 409, error: 'at', have: 1000 });
  assert.equal((await piece(id, 2000, film.subarray(2000))).status, 409);
  assert.equal((await piece(id, 1000, Buffer.alloc(9000))).status, 413);
  assert.equal((await piece('../../layout', 0, film)).status, 404);

  // The server is started again halfway, and the page asks how far it got.
  ({ get, post, piece } = await start());
  assert.deepEqual((await get('scan/state')).videos.map(v => [v.state, v.have]), [['sending', 1000]]);
  assert.deepEqual(await post('video', { name: 'a.mov', size: film.length }), { status: 200, id, have: 1000, piece: 16e6 });
  assert.equal((await piece(id, 1000, film.subarray(1000))).have, 3000);
  assert.deepEqual(fs.readFileSync(path.join(SCANS, id + '.video')), film);
  await once(get, state => state.ffmpeg === false);
  assert.equal((await get('scan/state')).videos[0].state, 'waiting');

  const other = await post('video', { name: 'page.html', size: 500 });
  assert.equal((await piece(other.id, 0, Buffer.alloc(500, 'x'))).error, 'no_video');
  assert.equal((await get('scan/state')).videos.length, 1);
  await post('remove', { id });
  await eventually('the video is deleted', () => !fs.readdirSync(SCANS).some(f => f.startsWith(id)));

  for (let k = 0; k < 12; k++) assert.equal((await post('video', { name: `${k}.mov`, size: 10 })).status, 200);
  assert.equal((await post('video', { name: 'more.mov', size: 10 })).error, 'too_many');
  assert.equal((await post('remove', { all: true })).videos.length, 0);
  assert.equal((await post('nonsense')).status, 404);
});

test('shows the pattern for the time of filming, and what was on comes back', { timeout: 20000 }, async () => {
  const { get, post } = await start();
  await post('../show', { id: 'candles', params: { count: 20 } });
  assert.equal((await post('pattern', { on: true, dim: true })).pattern, true);
  assert.deepEqual((await get('state')).show.params, { level: [24, 24, 24] });
  assert.equal((await post('pattern', { on: false })).pattern, false);
  const { show } = await get('state');
  assert.deepEqual([show.id, show.params], ['candles', { count: 20 }]);
});

test('makes a map of what was read, uses it, and goes back', { timeout: 60000 }, async () => {
  await stop();
  // What was read from three videos, one file torn by a power cut, and leftovers of a video.
  const truth = naturalTree({ leds: [60, 40], turns: 4, seed: 9 }), phones = phonesAround(truth, [-50, 0, 50]);
  fs.mkdirSync(SCANS, { recursive: true });
  fs.writeFileSync(path.join(DATA, 'layout.json'), JSON.stringify(naturalTree({ leds: [60, 40] })));
  phones.forEach((cam, k) => fs.writeFileSync(path.join(SCANS, `v${k}.json`), JSON.stringify({ id: `v${k}`, name: `${k}.mov`, size: 1, leds: [60, 40], state: 'ready', view: viewOf(truth, cam, { seed: k }) })));
  fs.writeFileSync(path.join(SCANS, 'torn.json'), '{"id":"torn","state":"rea');
  fs.writeFileSync(path.join(SCANS, 'empty.json'), '{"id":"empty","state":"ready"}');
  fs.writeFileSync(path.join(SCANS, 'old.video'), 'x');
  fs.writeFileSync(path.join(SCANS, 'list.json'), JSON.stringify({ ids: ['v0', 'v1', 'v2', 'torn', 'empty', 'gone'] }));
  const { get, post } = await start(), before = layoutNow();
  assert.equal((await get('scan/state')).videos.length, 3);
  const { map } = await once(get, state => state.map);
  assert.equal(map.well + map.once + map.guessed, 100);
  assert.deepEqual([map.used, map.old, map.unsure], [false, false, false]);
  const { layout, seen } = await get('scan/map');
  assert.equal(seen.length, 100);
  assert.ok(compare(layout, truth).median < 0.5);
  assert.ok(!fs.existsSync(path.join(SCANS, 'old.video')));

  const used = await post('use');
  assert.ok(used.map.used && used.before);
  assert.deepEqual(layoutNow(), layout);
  await post('back');
  assert.deepEqual(layoutNow(), before);
  await post('back');
  assert.deepEqual(layoutNow(), layout, 'and forth again');

  // By hand, also with nonsense.
  assert.equal((await post('by_hand', { strings: [[0, 15, 28, 40], [2, 12, 22]], clockwise: true, stacked: false, width: 0.5 })).status, 200);
  assert.deepEqual(layoutNow().strings.map(s => s.points.length), [60, 40]);
  const kept = layoutNow();
  for (const bad of [{}, { strings: 5 }, { strings: [[1]] }]) assert.equal((await post('by_hand', bad)).status, 200);
  assert.deepEqual(layoutNow(), kept);
  await post('remove', { all: true });
  assert.equal((await get('scan/state')).map, null);
});
