/* The cards' videos: loaded once, kept for the owner's own shows, and honest without ffmpeg. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { DATA, start, stop } from './help/run-server.js';

const ffmpeg = process.env.FFMPEG || 'ffmpeg';
const noFfmpeg = spawnSync(ffmpeg, ['-version']).status !== 0;
const send = (tree, id, video) => fetch(`${tree.url}api/clip?id=${id}`, { method: 'POST', body: video });

test('a browser loads a file once, and asks only whether it is still the same', { timeout: 10000 }, async () => {
  const tree = await start('--no-players');
  const ask = headers => tree.raw('GET', '/clips/candles.mp4', headers);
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

test('a profile without a video has none, and without ffmpeg it gets none', { timeout: 60000 }, async () => {
  fs.mkdirSync(DATA, { recursive: true });
  fs.writeFileSync(
    path.join(DATA, 'profiles.json'),
    '[{ "id": "p-mine", "name": "Mine", "effect": "candles", "params": {} }]',
  );
  process.env.FFMPEG = path.join(DATA, 'no-such-program');
  const tree = await start('--no-players');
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
