/* The scan of strings on which some LEDs always show one colour: that the pattern, the videos and the map count alike.
 * The heavy work is only made up; tests/scan.test.js does it. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';
import { codeFor, SCAN } from '../effects/measuring/scan.js';
import { openScan } from '../server/scan/scan.js';
import { openStore } from '../server/storage/store.js';

const FILM = Buffer.from('\0\0\0\x10ftypmp42\0\0\0\0', 'latin1');
/** So many points on a line. */
const line = count => Array.from({ length: count }, (_, i) => [i, 0, 0]);

/** A tree with such strings, which has a scan and nothing else. `told` is what the lights have said of their sharing. */
function openTree(t, { leds, told }) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-scan-')), store = openStore(folder);
  const tree = { leds, told }, started = [];
  let shown = { id: 'candles' };
  tree.show = {
    get: () => shown,
    set(id, params) {
      shown = { id, params, since: new Date().toISOString() };
    },
  };
  let work = () => {};
  const jobs = {
    isBusy: () => started.some(job => !job.isDone),
    hasFfmpeg: () => true,
    join(whenFree) {
      work = whenFree;
      return () => {};
    },
    start(message, done) {
      const job = { message, isDone: false, progress: 0, stop: async () => {} };
      started.push(job);
      job.finish = answer => {
        job.isDone = true;
        done(answer);
        work();
      };
      return job;
    },
  };
  store.write('layout', { strings: leds.map(count => ({ points: line(count) })) });
  tree.scan = openScan(store, {
    jobs, show: tree.show, find: () => null, ledsNow: () => tree.leds, sharingTold: () => tree.told, setLayout() {},
  });
  /** Brings a film, and returns the job that reads it. */
  tree.film = async name => {
    const { id } = tree.scan.announce({ name, size: FILM.length });
    const request = Object.assign(Readable.from([FILM]), { headers: { 'content-length': String(FILM.length) } });
    await tree.scan.receive(request, { id, at: 0 });
    return started.at(-1);
  };
  tree.lastJob = () => started.at(-1);
  t.after(() => {
    tree.scan.close();
    fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
  });
  return tree;
}
/** What was read of a video, if all numbers were. */
const viewOfAll = count => ({
  done: { width: 1000, height: 2000, leds: count, points: Array.from({ length: count }, (_, id) => ({ id, u: id, v: id })) },
});
const blinks = tree => tree.show.get().params.sharing;

test('the pattern, the videos and the solver count groups, and the map has every LED', async t => {
  const tree = openTree(t, { leds: [375, 100], told: [2, 1] });
  assert.equal(tree.scan.act('pattern', { on: true }).cycle_s, codeFor(288).slots * SCAN.slot_s);
  assert.deepEqual(blinks(tree), [2, 1]);

  const reading = await tree.film('a.mov');
  assert.equal(reading.message.leds, 288);
  assert.equal(reading.message.together.reduce((sum, count) => sum + count, 0), 475);
  reading.finish(viewOfAll(288));
  assert.equal(tree.scan.state().videos[0].read, 475);

  const { message, finish } = tree.lastJob();
  assert.deepEqual([message.what, message.sizes], ['solve', [188, 100]]);
  finish({
    done: { layout: { strings: [188, 100].map(count => ({ points: line(count) })) }, seen: Array(288).fill(2), sides: [0] },
  });
  const map = tree.scan.map();
  assert.deepEqual(map.layout.strings.map(({ points }) => points.length), [375, 100]);
  assert.equal(map.seen.length, 475);
});

test('right after a start, the videos count as the pattern that goes on', async t => {
  const tree = openTree(t, { leds: [300], told: [2] });
  tree.scan.act('pattern', { on: true });
  tree.told = [null];
  tree.scan.countAnew();
  assert.deepEqual(blinks(tree), [2], 'nobody knows better yet');
  assert.equal((await tree.film('a.mov')).message.leds, 150);
});

test('a pattern that began too early, or before other strings were hung up, counts anew', t => {
  const tree = openTree(t, { leds: [300], told: [null] });
  tree.scan.act('pattern', { on: true, dim: true });
  assert.deepEqual(blinks(tree), [1]);
  tree.told = [2];
  tree.scan.countAnew();
  assert.deepEqual(blinks(tree), [2]);
  assert.deepEqual(tree.show.get().params.level, [24, 24, 24], 'it stays as dim as it was');

  tree.leds = [100, 300];
  tree.told = [1, 2];
  tree.scan.countAnew();
  assert.deepEqual(blinks(tree), [1, 2]);

  tree.scan.act('point', { string: 1, at: 5 });
  tree.scan.countAnew();
  assert.equal(blinks(tree), undefined, 'marking by hand is left alone');
});
