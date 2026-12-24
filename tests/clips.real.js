/* The cards' videos: loaded once, kept for the owner's own shows, and honest without ffmpeg. */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { DATA, start, stop } from './help/run-server.js';
import { eventually } from './help/wait.js';
import { clipsOf, dropClip, keepClip, sweepClips } from '../server/shows/clips.js';

const ffmpeg = process.env.FFMPEG || 'ffmpeg';
const noFfmpeg = spawnSync(ffmpeg, ['-version']).status !== 0;
const send = (tree, id, video) => fetch(`${tree.url}api/clip?id=${id}`, { method: 'POST', body: video });

test('a browser loads a file once, and asks only whether it is still the same', { timeout: 10000 }, async () => {
  const tree = await start('--no-players');
  const ask = headers => tree.raw('GET', '/frontend/clips/candles.mp4', headers);
  const {
    headers: { etag },
  } = await ask({ range: 'bytes=0-1' });
  assert.match(etag, /^"[^"]+"$/);
  const same = await ask({ 'if-none-match': etag });
  assert.equal(same.status, 304);
  assert.equal(same.body, '');
  assert.equal(same.headers.etag, etag);
  assert.equal((await ask({ 'if-none-match': `"other", W/${etag}`, range: 'bytes=0-9' })).status, 304);
  assert.equal((await ask({ 'if-none-match': '"other"' })).status, 200);
  const part = await ask({ 'if-range': etag, range: 'bytes=10-19' });
  assert.equal(part.status, 206);
  assert.equal(part.headers['content-length'], '10');
  assert.equal(
    (await ask({ 'if-range': '"other"', range: 'bytes=10-19' })).status,
    200,
    'parts of two files do not go together',
  );
  await stop(tree.server);
});

test('a new clip takes the place of the old one when it is whole, also while that is being read', t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-clips-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const made = name => {
    const [video, still] = ['video', 'still'].map(what => path.join(folder, `${name} ${what}`));
    for (const file of [video, still]) fs.writeFileSync(file, `${path.basename(file)} `.repeat(1000));
    return { video, still };
  };
  const clips = path.join(folder, 'clips');
  const shown = () => ['p.mp4', 'p.jpg'].map(name => fs.readFileSync(path.join(clips, name), 'utf8').slice(0, 9));
  keepClip(made('old'), 'p', clips);
  // The disk is full in the middle of the second file.
  const { copyFileSync } = fs;
  const copy = t.mock.method(fs, 'copyFileSync', (from, to) => {
    if (!from.endsWith('still')) return copyFileSync(from, to);
    fs.writeFileSync(to, 'half');
    throw new Error('no space left');
  });
  assert.throws(() => keepClip(made('new'), 'p', clips), /no space/);
  assert.deepEqual([shown(), fs.readdirSync(clips)], [['old video', 'old still'], ['p.jpg', 'p.mp4']]);
  copy.mock.restore();

  const reading = fs.openSync(path.join(clips, 'p.mp4'));
  keepClip(made('new'), 'p', clips);
  assert.match(fs.readFileSync(reading, 'utf8'), /^(old video )+$/, 'whoever reads the old one gets all of it');
  fs.closeSync(reading);
  assert.deepEqual([shown(), fs.readdirSync(clips)], [['new video', 'new still'], ['p.jpg', 'p.mp4']]);
});

/** A folder with a clip `p` that cannot be deleted. On Windows it is a program that runs just now: that can get
 * another name, but not be deleted, as a file that is being read on some versions of Node and Windows. Elsewhere it
 * is only said so. `letGo()` ends it. */
async function heldClip(t) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-held-'));
  const clips = path.join(folder, 'clips');
  const [video, still] = ['video', 'still'].map(name => path.join(folder, name));
  const isWindows = process.platform === 'win32';
  for (const file of [video, still]) fs.writeFileSync(file, 'old');
  if (isWindows) fs.copyFileSync(path.join(process.env.SystemRoot, 'System32', 'sort.exe'), video);
  keepClip({ video, still }, 'p', clips);
  for (const file of [video, still]) fs.writeFileSync(file, 'new');
  let letGo;
  if (isWindows) {
    // It waits for something to be sorted.
    const running = spawn(path.join(clips, 'p.mp4'), { stdio: ['pipe', 'ignore', 'ignore'] });
    await once(running, 'spawn');
    const ended = once(running, 'exit');
    letGo = () => running.kill() && ended;
  } else {
    const { rmSync, renameSync } = fs, held = fs.statSync(path.join(clips, 'p.mp4')).ino;
    const refuse = file => {
      if (held && fs.existsSync(file) && fs.statSync(file).ino === held) throw Object.assign(new Error('held'), { code: 'EPERM' });
    };
    const mocks = [
      t.mock.method(fs, 'rmSync', (file, how) => refuse(file) ?? rmSync(file, how)),
      t.mock.method(fs, 'renameSync', (from, to) => refuse(to) ?? renameSync(from, to)),
    ];
    letGo = () => mocks.forEach(({ mock }) => mock.restore());
  }
  t.after(async () => {
    await letGo();
    fs.rmSync(folder, { recursive: true, force: true, maxRetries: 10 });
  });
  return { clips, clip: { video, still }, letGo, names: () => fs.readdirSync(clips).map(name => name.replace(/[\da-f-]{36}/, '*')) };
}

test('a clip that cannot be deleted just now gives up its place all the same, and is swept away later', async t => {
  const { clips, clip, letGo, names } = await heldClip(t);
  keepClip(clip, 'p', clips);
  assert.equal(fs.readFileSync(path.join(clips, 'p.mp4'), 'utf8'), 'new');
  assert.deepEqual(names(), ['p.jpg', 'p.mp4', 'p.mp4.*.old']);
  keepClip(clip, 'p', clips);
  assert.deepEqual(names(), ['p.jpg', 'p.mp4', 'p.mp4.*.old'], 'it is still being read');
  await letGo();
  sweepClips(clips);
  assert.deepEqual(names(), ['p.jpg', 'p.mp4']);
});

test('a profile that changes loses its clip, also while that is being read', async t => {
  const { clips, clip, letGo, names } = await heldClip(t);
  dropClip('p', clips);
  assert.deepEqual(names(), ['p.mp4.*.old']);
  assert.deepEqual(clipsOf(['p'], clips), {});
  await letGo();
  keepClip(clip, 'p', clips);
  assert.deepEqual(names(), ['p.jpg', 'p.mp4'], 'the next clip sweeps');
  sweepClips(path.join(clips, 'none'));
});

test('a profile without a video has none, and without ffmpeg it gets none', { timeout: 60000 }, async () => {
  fs.mkdirSync(DATA, { recursive: true });
  fs.writeFileSync(
    path.join(DATA, 'profiles.json'),
    '[{ "id": "p-mine", "name": "Mine", "effect": "candles", "params": {} }]',
  );
  process.env.FFMPEG = path.join(DATA, 'no-such-program');
  // Somebody was reading it when the program ended.
  const left = path.join(DATA, 'clips', 'p-gone.mp4.1.old');
  fs.mkdirSync(path.dirname(left));
  fs.writeFileSync(left, 'old');
  const tree = await start('--no-players');
  assert.equal(fs.existsSync(left), false);
  if (noFfmpeg) delete process.env.FFMPEG;
  else process.env.FFMPEG = ffmpeg;
  assert.deepEqual((await tree.state()).clips, {});
  assert.equal((await send(tree, 'p-mine', 'not much of a video')).status, 415);
  assert.equal((await send(tree, 'p-mine', '')).status, 415);
  assert.equal(
    (await send(tree, 'p-mine', '#EXTM3U\nhttp://192.0.2.1/')).status,
    415,
    'a playlist would lead elsewhere',
  );
  assert.equal((await send(tree, 'p-mine', Buffer.from('1a45dfa300000000', 'hex'))).status, 501);
  assert.equal((await send(tree, 'p-other', 'x')).status, 400);

  // Many at once would fill the disk before the first of them is looked at.
  const refused = [], slow = Array.from({ length: 5 }, () => {
    const request = http.request(`${tree.url}api/clip?id=p-mine`, { method: 'POST', headers: { 'Content-Length': 100 } });
    request.on('error', () => {});
    request.on('response', answer => refused.push(answer.statusCode));
    request.write('x');
    return request;
  });
  await eventually('three are taken, and no more', () => refused.length === 2);
  assert.deepEqual([...refused, (await send(tree, 'p-mine', 'x')).status], [409, 409, 409]);
  slow.forEach(request => request.destroy());
  await eventually('and then again', async () => (await send(tree, 'p-mine', 'x')).status === 415);
  assert.deepEqual((await tree.state()).clips, {});
  await stop(tree.server);
});

test(
  'ffmpeg makes it small, and the card finds it',
  { timeout: 180000, skip: noFfmpeg && 'no ffmpeg here' },
  async () => {
    const tree = await start('--no-players');
    const raw = path.join(DATA, 'raw.webm');
    assert.equal(
      spawnSync(ffmpeg, [
        '-v',
        'error',
        '-f',
        'lavfi',
        '-i',
        'testsrc=size=540x720:rate=30:duration=3',
        '-c:v',
        'libvpx',
        raw,
      ]).status,
      0,
    );
    assert.equal((await send(tree, 'p-mine', fs.readFileSync(raw))).status, 200);
    const { 'p-mine': made } = (await tree.state()).clips;
    assert.ok(Math.abs(Date.now() - made) < 60000);
    for (const [ending, type] of [
      ['mp4', 'video/mp4'],
      ['jpg', 'image/jpeg'],
    ]) {
      const r = await fetch(`${tree.url}own-clips/p-mine.${ending}?${made}`);
      assert.equal(r.status, 200);
      assert.equal(r.headers.get('content-type'), type);
      assert.ok((await r.arrayBuffer()).byteLength > 500);
    }
    await tree.post('profile', { id: 'p-mine', name: 'Another name' });
    assert.ok((await tree.state()).clips['p-mine']);
    await tree.post('profile', { id: 'p-mine', params: { count: 9 } });
    assert.deepEqual((await tree.state()).clips, {}, 'with other settings the film is not true any more');
  },
);

test(
  'a small file that claims to last for hours does not hold up the others',
  { timeout: 180000, skip: noFfmpeg && 'no ffmpeg here' },
  async () => {
    const tree = await start('--no-players');
    const raw = path.join(DATA, 'long.webm');
    // Two pictures, ten hours apart.
    assert.equal(
      spawnSync(ffmpeg, [
        '-v',
        'error',
        '-y',
        '-f',
        'lavfi',
        '-i',
        'testsrc=size=540x720:rate=1:duration=2',
        '-vf',
        'setpts=N*36000/TB',
        '-fps_mode',
        'passthrough',
        '-c:v',
        'libvpx',
        raw,
      ]).status,
      0,
    );
    await send(tree, 'p-mine', fs.readFileSync(raw));
    // Whoever leaves halfway is not waited for.
    const left = new AbortController();
    const short = fs.readFileSync(path.join(DATA, 'raw.webm'));
    const leaving = assert.rejects(
      fetch(`${tree.url}api/clip?id=p-mine`, { method: 'POST', body: short, signal: left.signal }),
    );
    setTimeout(() => left.abort(), 100);
    await leaving;
    assert.equal((await send(tree, 'p-mine', short)).status, 200);
  },
);
