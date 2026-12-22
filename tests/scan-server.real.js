/* What the page asks of the scan, on a real server without lights and without ffmpeg. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import { compare, phonesAround, viewOf } from '../scan/simulate.js';
import { openScan } from '../server/scan.js';
import { openStore } from '../server/store.js';
import naturalTree from '../web/trees/natural.js';
import { eventually } from './help/fake-govee.js';

const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-scan-server-'));
const SCANS = path.join(DATA, 'scans');
let server = null;
const stop = async () => {
  if (server?.exitCode === null && !server.signalCode) {
    server.kill('SIGKILL');
    await new Promise(r => server.once('exit', r));
  }
};
after(async () => {
  await stop();
  fs.rmSync(DATA, { recursive: true, force: true, maxRetries: 10 });
});

async function start() {
  await stop();
  server = spawn(
    process.execPath,
    [path.join(import.meta.dirname, '..', 'server.js'), '--port', '0', '--data', DATA, '--no-players'],
    { env: { ...process.env, FFMPEG: 'no-such-program' } },
  );
  let said = '';
  for (const out of [server.stdout, server.stderr])
    out.on('data', d => {
      said += d;
    });
  await eventually('the server listens', () => /localhost:\d+/.test(said), 60000);
  const url = `http://localhost:${/localhost:(\d+)/.exec(said)[1]}/api/`;
  const answer = async r => ({ status: r.status, ...(await r.json()) });
  return {
    get: async what => answer(await fetch(url + what)),
    post: async (what, body = {}) =>
      answer(
        await fetch(url + 'scan/' + what, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }),
      ),
    piece: async (id, at, bytes) =>
      answer(
        await fetch(`${url}scan/upload?id=${id}&at=${at}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/octet-stream' },
          body: bytes,
        }),
      ),
  };
}
/** The state of the scan, once it is as wanted. */
async function once(get, wanted) {
  for (;;) {
    const state = await get('scan/state');
    if (wanted(state)) return state;
    await new Promise(r => setTimeout(r, 100));
  }
}
const layoutNow = () => JSON.parse(fs.readFileSync(path.join(DATA, 'layout.json'), 'utf8'));

// Dozens of small files, each safe on the disk before the next: slow while others use it.
test('takes a video in pieces, goes on where it stopped, and refuses what is none', { timeout: 120000 }, async () => {
  let { get, post, piece } = await start();
  const state = await get('scan/state');
  assert.deepEqual(
    [state.leds, state.videos, state.map, state.next, state.pattern],
    [[200, 200], [], null, 'front', false],
  );
  assert.ok(!fs.existsSync(SCANS), 'nothing is written until there is something to keep');

  const film = Buffer.alloc(3000, 7);
  film.writeUInt32BE(20, 0);
  film.write('ftypqt', 4, 'latin1');
  assert.equal((await post('video', { name: 'a.mov', size: 0 })).error, 'no_video');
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
  assert.deepEqual(
    (await get('scan/state')).videos.map(v => [v.state, v.have]),
    [['sending', 1000]],
  );
  assert.deepEqual(await post('video', { name: 'a.mov', size: film.length }), {
    status: 200,
    id,
    have: 1000,
    piece: 16e6,
  });
  assert.equal((await piece(id, 1000, film.subarray(1000))).have, 3000);
  assert.deepEqual(fs.readFileSync(path.join(SCANS, id + '.video')), film);
  await once(get, state => state.ffmpeg === false);
  assert.equal((await get('scan/state')).videos[0].state, 'waiting');

  const other = await post('video', { name: 'page.html', size: 500 });
  assert.equal((await piece(other.id, 0, Buffer.alloc(500, 'x'))).error, 'no_video');
  assert.equal((await get('scan/state')).videos.length, 1);
  const list = await post('video', { name: 'list.mp4', size: 500 });
  assert.equal(
    (await piece(list.id, 0, Buffer.from('<!--free--><MPD><BaseURL>/etc/passwd</BaseURL></MPD>'.padEnd(500)))).error,
    'no_video',
    'it only names another file',
  );
  const long = 'x'.repeat(300) + '.mov';
  const { id: named } = await post('video', { name: long, size: 700 });
  assert.equal((await post('video', { name: long, size: 700 })).id, named, 'also goes on with a long name');
  await post('remove', { id: named });
  await post('remove', { id });
  await eventually('the video is deleted', () => !fs.readdirSync(SCANS).some(f => f.startsWith(id)));

  for (let k = 0; k < 12; k++) assert.equal((await post('video', { name: `${k}.mov`, size: 10 })).status, 200);
  assert.equal((await post('video', { name: 'more.mov', size: 10 })).error, 'too_many');
  assert.equal((await post('remove', { all: true })).videos.length, 0);
  assert.equal((await post('nonsense')).status, 404);
});

test('a full disk stops nothing', { timeout: 120000 }, async () => {
  const { get, post, piece } = await start();
  const film = Buffer.alloc(100, 7);
  film.writeUInt32BE(20, 0);
  film.write('ftypqt', 4, 'latin1');
  const { id } = await post('video', { name: 'b.mov', size: 100 });
  // Nothing can be written over a folder, just as on a full disk.
  const block = ['list', id].map(name => path.join(SCANS, name + '.json.tmp'));
  for (const dir of block) fs.mkdirSync(dir);
  assert.equal((await piece(id, 0, film)).status, 200);
  assert.notEqual((await get('scan/state')).videos[0].state, 'sending');
  assert.equal((await post('remove', { id })).videos.length, 0);
  await eventually('the video is deleted all the same', () => !fs.existsSync(path.join(SCANS, id + '.video')));
  assert.equal((await get('scan/state')).status, 200);
  fs.rmSync(block[0], { recursive: true });
});

test('shows the pattern for the time of filming, and what was on comes back', { timeout: 120000 }, async () => {
  let { get, post } = await start();
  await post('../show', { id: 'candles', params: { count: 20 } });
  assert.equal((await post('pattern', { on: true, dim: true })).pattern, true);
  assert.deepEqual((await get('state')).show.params, { level: [24, 24, 24] });
  // Also after a restart in between.
  ({ get, post } = await start());
  assert.equal((await get('scan/state')).pattern, true);
  assert.equal((await post('pattern', { on: false })).pattern, false);
  const { show } = await get('state');
  assert.deepEqual([show.id, show.params], ['candles', { count: 20 }]);
});

test('makes a map of what was read, uses it, and goes back', { timeout: 120000 }, async () => {
  await stop();
  // What was read from three videos, one file torn by a power cut, and leftovers of a video.
  const truth = naturalTree({ leds: [60, 40], turns: 4, seed: 9 });
  const phones = phonesAround(truth, [-50, 0, 50]);
  fs.mkdirSync(SCANS, { recursive: true });
  fs.writeFileSync(
    path.join(DATA, 'layout.json'),
    JSON.stringify({ ...naturalTree({ leds: [60, 40] }), wound: { from: 'top' }, guessed: true }),
  );
  phones.forEach((cam, k) =>
    fs.writeFileSync(
      path.join(SCANS, `v${k}.json`),
      JSON.stringify({
        id: `v${k}`,
        name: `${k}.mov`,
        size: 1,
        leds: [60, 40],
        state: 'ready',
        view: viewOf(truth, cam, { seed: k }),
      }),
    ),
  );
  fs.writeFileSync(path.join(SCANS, 'torn.json'), '{"id":"torn","state":"rea');
  fs.writeFileSync(path.join(SCANS, 'empty.json'), '{"id":"empty","state":"ready"}');
  fs.writeFileSync(path.join(SCANS, 'old.video'), 'x');
  fs.writeFileSync(path.join(SCANS, 'list.json'), JSON.stringify({ ids: ['v0', 'v1', 'v2', 'torn', 'empty', 'gone'] }));
  const { get, post } = await start();
  const before = layoutNow();
  assert.equal((await get('scan/state')).videos.length, 3);
  const { map } = await once(get, state => state.map);
  assert.equal(map.well + map.once + map.guessed, 100);
  assert.deepEqual([map.used, map.old, map.poor, map.mirror], [false, false, false, null]);
  const { layout, seen } = await get('scan/map');
  assert.equal(seen.length, 100);
  assert.ok(compare(layout, truth).median < 0.5);
  assert.ok(!fs.existsSync(path.join(SCANS, 'old.video')));

  const used = await post('use');
  assert.ok(used.map.used && used.before);
  assert.deepEqual(layoutNow(), { ...layout, wound: { from: 'top' } }, 'measured: nothing is guessed any more');
  await post('back');
  assert.deepEqual(layoutNow(), before);
  await post('back');
  assert.deepEqual(layoutNow().strings, layout.strings, 'and forth again');

  // By hand, also with nonsense.
  assert.equal(
    (
      await post('by_hand', {
        strings: [
          [0, 15, 28, 40],
          [2, 12, 22],
        ],
        clockwise: true,
        stacked: false,
        width: 0.5,
      })
    ).status,
    200,
  );
  assert.deepEqual(
    layoutNow().strings.map(s => s.points.length),
    [60, 40],
  );
  const kept = layoutNow();
  for (const bad of [{}, { strings: 5 }, { strings: [[1]] }]) assert.equal((await post('by_hand', bad)).status, 200);
  assert.deepEqual(layoutNow(), kept);
  await post('remove', { all: true });
  assert.equal((await get('scan/state')).map, null);
});

test('says so when no map comes out of the videos', { timeout: 120000 }, async () => {
  await stop();
  const truth = naturalTree({ leds: [30] });
  const view = viewOf(truth, phonesAround(truth, [0])[0]);
  fs.writeFileSync(path.join(DATA, 'layout.json'), JSON.stringify(truth));
  fs.rmSync(path.join(SCANS, 'map.json'), { force: true });
  fs.writeFileSync(path.join(SCANS, 'list.json'), JSON.stringify({ ids: ['w'] }));
  fs.writeFileSync(
    path.join(SCANS, 'w.json'),
    JSON.stringify({
      id: 'w',
      name: 'w.mov',
      size: 1,
      leds: [30],
      state: 'ready',
      view: { ...view, points: view.points.slice(0, 5) },
    }),
  );
  const { get } = await start();
  const state = await once(get, s => s.unsolved);
  assert.deepEqual([state.unsolved, state.map, state.solving], ['few', null, null]);
});

test('a video that stopped halfway goes after a day, also on a full disk', async t => {
  await stop();
  const folder = path.join(DATA, 'old');
  const scans = path.join(folder, 'scans');
  const id = 'half';
  fs.mkdirSync(scans, { recursive: true });
  fs.writeFileSync(path.join(scans, 'list.json'), JSON.stringify({ ids: [id] }));
  fs.writeFileSync(
    path.join(scans, id + '.json'),
    JSON.stringify({
      id,
      name: 'h.mov',
      size: 9,
      leds: [30],
      state: 'sending',
      since: Date.now() - (24 * 3600e3 - 90e3),
    }),
  );
  fs.writeFileSync(path.join(scans, id + '.video'), 'half');
  fs.mkdirSync(path.join(scans, 'list.json.tmp')); // nothing can be written over a folder
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: Date.now() });
  const scan = openScan(openStore(folder), {
    show: { get: () => ({ id: 'candles' }), set() {} },
    find: () => null,
    ledsNow: () => [30],
    setLayout() {},
  });
  try {
    t.mock.timers.tick(60e3);
    assert.ok(fs.existsSync(path.join(scans, id + '.video')), 'not yet a day');
    t.mock.timers.tick(60e3);
    t.mock.timers.reset();
    await eventually('the video is deleted', () => !fs.existsSync(path.join(scans, id + '.video')));
  } finally {
    scan.close();
  }
});

test('whoever told the direction wrong can take it back', { timeout: 120000 }, async () => {
  await stop();
  const tree = clockwise => ({
    layout: naturalTree({ leds: [30], clockwise }),
    seen: Array(30).fill(1),
    sides: [0],
    turns: 5,
    clockwise,
  });
  const readings = {
    id: 'm',
    name: 'm.mov',
    size: 1,
    leds: [30],
    state: 'ready',
    view: viewOf(tree(false).layout, phonesAround(tree(false).layout, [0])[0]),
  };
  fs.writeFileSync(path.join(DATA, 'layout.json'), JSON.stringify(tree(false).layout));
  for (const [name, value] of Object.entries({
    list: { ids: ['m'] },
    m: readings,
    map: { of: 'm', ...tree(false), other: tree(true) },
  }))
    fs.writeFileSync(path.join(SCANS, name + '.json'), JSON.stringify(value));
  let { get, post } = await start();
  const now = ({ map }) => [map.mirror, map.clockwise];
  assert.deepEqual(now(await get('scan/state')), ['ask', false]);
  assert.deepEqual(now(await post('settle', { clockwise: true })), ['told', true]);
  assert.deepEqual((await get('scan/map')).layout, tree(true).layout);
  ({ get, post } = await start());
  assert.deepEqual(now(await post('settle', { clockwise: false })), ['told', false]);
  assert.deepEqual((await get('scan/map')).layout, tree(false).layout);

  // The last word counts, whether it was said here or in the setup, and also after a restart.
  assert.deepEqual(layoutNow().wound, { clockwise: false });
  await post('use');
  assert.deepEqual(layoutNow(), { ...tree(false).layout, wound: { clockwise: false } });
  fs.writeFileSync(
    path.join(DATA, 'layout.json'),
    JSON.stringify({ ...tree(true).layout, wound: { from: 'bottom', clockwise: true }, guessed: true }),
  );
  assert.deepEqual(now(await get('scan/state')), ['told', true]);
  await post('settle', { clockwise: false });
  assert.deepEqual(layoutNow().wound, { from: 'bottom', clockwise: false });
  fs.writeFileSync(
    path.join(DATA, 'layout.json'),
    JSON.stringify({ ...tree(true).layout, wound: { from: 'bottom', clockwise: true }, guessed: true }),
  );
  ({ get, post } = await start());
  assert.deepEqual(now(await get('scan/state')), ['told', true]);
});

test('whoever said the direction when setting up the lights is not asked again', { timeout: 60000 }, async () => {
  await stop();
  // One phone cannot tell a tree from its mirror image.
  const truth = naturalTree({ leds: [60], clockwise: true, seed: 3 });
  const [phone] = phonesAround(truth, [0]);
  fs.writeFileSync(
    path.join(DATA, 'layout.json'),
    JSON.stringify({ ...naturalTree({ leds: [60] }), wound: { from: 'bottom', clockwise: true }, guessed: true }),
  );
  fs.writeFileSync(
    path.join(SCANS, 'w.json'),
    JSON.stringify({ id: 'w', name: 'w.mov', size: 1, leds: [60], state: 'ready', view: viewOf(truth, phone) }),
  );
  fs.writeFileSync(path.join(SCANS, 'list.json'), JSON.stringify({ ids: ['w'] }));
  fs.writeFileSync(path.join(SCANS, 'map.json'), '{}');
  const { get, post } = await start();
  const { map } = await once(get, state => state.map);
  assert.equal(map.clockwise, true);
  assert.notEqual(map.mirror, 'ask');
  if (map.mirror)
    assert.equal((await post('settle', { clockwise: false })).map.clockwise, false, 'and it can be taken back');
});
