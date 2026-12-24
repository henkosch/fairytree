/* The pictures that move in the README (tools/lib/film.js, tools/lib/webp.js). */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { FFMPEG } from '../tools/lib/chrome.js';
import { goRound } from '../tools/lib/film.js';
import { writeMoving } from '../tools/lib/webp.js';

test('the end goes over into the beginning, and the first picture follows on the last', () => {
  const pictures = [0, 10, 20, 30, 40, 50, 60].map(level => Buffer.from([level]));
  const levels = goRound(pictures, 2).map(([level]) => level);
  assert.deepEqual(levels.slice(0, 3), [20, 30, 40]);
  assert.ok(levels[3] < 50 && levels[3] > levels[4] && levels[4] > 10, `${levels}`);
  assert.equal(levels.length, 5);
});

/** What is in a file, by name: [name, bytes]. */
function chunksOf(bytes) {
  const found = [];
  for (let at = 12; at < bytes.length; ) {
    const length = bytes.readUInt32LE(at + 4);
    found.push([bytes.toString('latin1', at, at + 4), bytes.subarray(at + 8, at + 8 + length)]);
    at += 8 + length + (length % 2);
  }
  return found;
}
const HOW = { skip: !!spawnSync(FFMPEG, ['-version']).error && 'there is no ffmpeg here (FFMPEG names its place)' };

test('a moving picture has all its pictures, and takes as long as it should', HOW, t => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-moving-'));
  t.after(() => fs.rmSync(work, { recursive: true, force: true }));
  const size = { width: 48, height: 32 };
  const pictures = [20, 21, 90].map(level => Buffer.alloc(3 * size.width * size.height, level));
  const file = path.join(work, 'moving.webp');
  writeMoving(file, pictures, { ...size, fps: 15, quality: 80, isFirstExact: true, work });

  const bytes = fs.readFileSync(file);
  assert.equal(bytes.readUInt32LE(4), bytes.length - 8);
  const chunks = chunksOf(bytes);
  assert.deepEqual(chunks.map(([name]) => name), ['VP8X', 'ANIM', 'ANMF', 'ANMF', 'ANMF']);
  const lasts_ms = chunks.slice(2).map(([, frame]) => frame.readUIntLE(12, 3));
  assert.equal(lasts_ms.reduce((sum, ms) => sum + ms), 200);
  const [first] = chunks.slice(2).map(([, frame]) => frame.toString('latin1', 16));
  assert.ok(first.includes('VP8L'), 'the first one is exact');
});
