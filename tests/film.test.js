/* Recording the picture (frontend/tree3d/film.js), with a made-up recorder. */
import assert from 'node:assert/strict';
import test from 'node:test';

/** What the next recorder will give. */
let chunks = [];
globalThis.MediaRecorder = class {
  static isTypeSupported = kind => kind.startsWith('video/webm');
  constructor(stream) {
    this.stream = stream;
    this.state = 'inactive';
  }
  start() {
    this.state = 'recording';
  }
  stop() {
    this.state = 'inactive';
    for (const data of chunks) this.ondataavailable({ data });
    this.onstop();
  }
};
const { canFilm, film } = await import('../frontend/tree3d/film.js');
const tracks = [];
const canvas = { captureStream: () => ({ getTracks: () => [{ stop: () => tracks.push('stopped') }] }) };

test('a recording is a video in a kind that this browser knows', async () => {
  assert.equal(canFilm(canvas), true);
  chunks = [new Blob(['one']), new Blob(['two'])];
  const { video, ending } = await film(canvas, 0.01);
  assert.deepEqual([video.size, video.type, ending], [6, 'video/webm', 'webm']);
  assert.equal(tracks.length, 1, 'the canvas is let go');
});

test('an empty recording is an error, and one that was stopped is nothing', async () => {
  chunks = [new Blob([])];
  await assert.rejects(film(canvas, 0.01), /empty/);
  chunks = [new Blob(['one'])];
  const ending = new AbortController();
  const stopped = film(canvas, 5, ending.signal);
  ending.abort();
  assert.equal(await stopped, null);
});
