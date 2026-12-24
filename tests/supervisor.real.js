/* The players: one for each string, in step whatever the clock says, and started
 * again whatever happens to them. Every test has strings of its own.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import './help/wild-clock.js';
import { flowing, forget, from, keep, picture, QUICK, show, twoStrings } from './help/made-up-tree.js';
import { eventually, pause } from './help/wait.js';
import govee from '../player/drivers/govee.js';
import { now } from '../shared/node/clock.js';
import { recentLog } from '../shared/node/log.js';
import { drawer, useTree } from '../effects/engine/draw.js';
import { EFFECTS } from '../effects/index.js';
import livingRoom from '../shared/trees/living_room.js';

const FPS = 30;
const SIMULATED = [{ driver: 'simulated', leds: 5 }];

/** Which frame of the show each picture is: the one it resembles most. No two moments of the rings look alike. */
async function framesShown(lamp, pictures, string, { first, count }) {
  const lights = await govee.open({ address: lamp.address, leds: 200 });
  const rings = EFFECTS.find(effect => effect.id === 'rings');
  useTree(livingRoom);
  const draw = drawer(rings, {}, string);
  const expected = Array.from({ length: count }, (_, i) =>
    lights.correct(Uint8Array.from(draw((first + i) / FPS).flat())),
  );
  lights.close();
  const difference = (a, b) => a.reduce((sum, value, i) => sum + Math.abs(value - b[i]), 0);
  return pictures.map(({ rgb }) => {
    const off = expected.map(frame => difference(frame, rgb));
    return first + off.indexOf(Math.min(...off));
  });
}

test('both strings show the same moment, whatever the clock says', async t => {
  const rings = from('rings');
  const { lamps } = await twoStrings(t, rings);
  forget(lamps);
  const began = now();
  // So many frames, however long a busy computer takes for them.
  await eventually('enough frames', () => lamps.every(lamp => lamp.frames.length >= 60), 30000);
  const took_s = now() - began;
  // Now, before the comparing: it keeps this process busy, and what comes meanwhile would look late.
  const recorded = lamps.map(lamp => lamp.frames.slice());
  const window = { first: Math.floor((began - rings.start - 1) * FPS), count: Math.ceil((took_s + 2) * FPS) };

  const usualLag_s = [];
  for (const [i, lamp] of lamps.entries()) {
    const pictures = recorded[i];
    assert.ok(pictures.length < 32 * took_s + 10, `${pictures.length} frames in ${took_s} s`);
    assert.deepEqual(lamp.faults, []);
    const shown = await framesShown(lamp, pictures, i + 1, window);
    const isInOrder = shown.every((frame, k) => k === 0 || frame > shown[k - 1]);
    assert.ok(isInOrder, `string ${i + 1}: ${shown.join(' ')}`);
    // How long after its moment a frame arrives. A busy computer makes some late, never one early.
    const lags = pictures.map(({ at }, k) => at / 1000 - shown[k] / FPS).sort((a, b) => a - b);
    usualLag_s[i] = lags[Math.floor(lags.length / 8)];
  }
  assert.ok(Math.abs(usualLag_s[0] - usualLag_s[1]) < 0.034, `in step within a frame: ${usualLag_s}`);
});

test('a player that starts again finds its way back into the pictures of a browser', async t => {
  const { tree, lamps } = await twoStrings(t);
  const [, two] = lamps;
  const [first] = tree.players();
  const start = now() + 0.5;
  const second = { leds: 200, rgb: Buffer.alloc(3 * 200 * FPS, 180).toString('base64') };
  let sent = 0;
  const sendAhead = () => {
    for (; sent < (now() - start) * FPS + FPS; sent += FPS) tree.showPictures({ start, from: sent, parts: [second, second] });
  };
  const isCovered = lamp => picture(lamp)?.every(value => value >= 180);
  const sending = setInterval(sendAhead, 200).unref();
  await eventually('on both', () => lamps.every(isCovered));

  process.kill(first, 'SIGKILL');
  await eventually('a new player', () => tree.players()[0] && tree.players()[0] !== first);
  forget(lamps);
  await eventually('on both again', () => lamps.every(isCovered), 20000);
  const wasLeftAlone = two.frames.every(frame => frame.rgb.every(value => value >= 180));
  assert.ok(wasLeftAlone, 'the other one was left alone');

  clearInterval(sending);
  tree.endPictures({ start, rest_s: 0, fade_s: 1 });
  await eventually('the show is back', () => lamps.every(lamp => !isCovered(lamp) && flowing(lamp)));
});

test('an effect that fails now and then goes on by itself', async t => {
  const { tree, lamps } = await twoStrings(t);
  const [one] = lamps;
  show(tree, 'space', { step_s: 0.4, beam: null }); // every fourth of five steps cannot be drawn
  await pause(3500); // the fade, and more than one failure
  forget(lamps);
  const different = () => new Set(one.frames.map(frame => frame.rgb.join())).size;
  await eventually('many different pictures', () => different() > 15, 10000);
});

test('players go before the usual programs, unless we were started to stay behind', async t => {
  const { tree } = await twoStrings(t);
  const ours = os.getPriority();
  const theirs = tree.players().map(pid => os.getPriority(pid));
  const { PRIORITY_LOW, PRIORITY_ABOVE_NORMAL } = os.constants.priority;
  if (ours >= PRIORITY_LOW) assert.deepEqual(theirs, [ours, ours]);
  else if (process.platform === 'win32') assert.deepEqual(theirs, [PRIORITY_ABOVE_NORMAL, PRIORITY_ABOVE_NORMAL]);
  else assert.ok(theirs.every(priority => priority <= ours)); // allowed only to some
});

test('a player that dies is started again, and the other one is left alone', async t => {
  const { tree, lamps } = await twoStrings(t);
  const [first, second] = tree.players();
  process.kill(first, 'SIGKILL');
  await eventually('a new player', () => tree.players()[0] && tree.players()[0] !== first);
  forget(lamps);
  await eventually('and it plays', () => flowing(lamps[0]), 20000);
  assert.equal(tree.players()[1], second);
});

test('a player that is killed at the end cannot give the lights back: the supervisor does', async t => {
  const { tree, lamps } = await twoStrings(t);
  process.kill(tree.players()[0], 'SIGKILL');
  await tree.configure([]);
  await eventually('out of DreamView', () => lamps.every(lamp => lamp.streaming === 0), 1000);
});

test('a player that hangs is started again', async t => {
  const { tree, lamps } = await twoStrings(t);
  const [, second] = tree.players();
  show(tree, 'pine_mist', { berries: 1e15 }); // never done drawing
  await eventually('stopped', () => tree.players()[1] !== second);
  show(tree, 'space');
  forget(lamps);
  await eventually('playing again', () => lamps.every(flowing), 30000);
});

/** An effect somebody wrote, as the server hands it to a player. */
const written = (name, text) => ({
  id: `own-${name}`,
  file: `${name}.js`,
  version: 'v1',
  files: { [`${name}.js`]: text },
});

test('an effect somebody wrote that ends in an endless loop, or makes mistakes, is told about', async t => {
  const code = written(
    'late',
    `import { placesOf } from 'magic-fairy-tree';
export default { colors(t, p) {
  if (t > 5 && t < 500) return placesOf(p).map(place => place.nothing.x);
  while (t > 900) t += 0;
  return placesOf(p).map(() => [90, 0, 0]);
} };`,
  );
  const play = ago_s => ({ ...from('own-late', {}, ago_s), effect: 'own-late', code });
  const stuck = [];
  const mistakes = [];
  const tree = await keep(t, SIMULATED, {
    show: from('candles'),
    pace: { ...QUICK, hung: 2 },
    mistake: mistake => mistakes.push(mistake),
    stuck(culprit) {
      stuck.push(culprit.id);
      tree.setShow(from('space'));
    },
  });
  await eventually('it plays', () => tree.state()[0].playing, 20000);

  tree.setShow(play(10));
  const { id, version, problem } = await eventually('the mistake', () => mistakes[0], 10000);
  assert.deepEqual({ id, version }, { id: 'own-late', version: 'v1' });
  assert.deepEqual({ file: problem.file, line: problem.line }, { file: 'late.js', line: 3 });

  tree.setShow(play(1000));
  await eventually('it is given up', () => stuck.length, 40000);
  await eventually('something else plays', () => tree.state()[0].playing, 20000);
  assert.deepEqual(stuck, ['own-late']);
});

test('an effect that hangs now and then, and plays well in between, stays on', async t => {
  const code = written(
    'odd',
    `import { placesOf } from 'magic-fairy-tree';
const began = performance.now();
export default { colors(t, p) {
  while (performance.now() - began > 5000);
  return placesOf(p).map(() => [90, 0, 0]);
} };`,
  );
  let hung = 0;
  const { log } = console;
  t.mock.method(console, 'log', (...what) => {
    if (/has stopped/.test(what.join(' '))) hung++;
    log(...what);
  });
  const stuck = [];
  await keep(t, SIMULATED, {
    show: { ...from('own-odd'), effect: 'own-odd', code },
    pace: { ...QUICK, hung: 2, forgive: 2 },
    stuck: culprit => stuck.push(culprit.id),
  });
  await eventually('it hung twice', () => hung === 2, 60000);
  assert.deepEqual(stuck, []);
});

test('a player that cannot even start is tried again, and nothing waits for it', async t => {
  const node = process.execPath;
  t.after(() => {
    process.execPath = node;
  });
  process.execPath = path.join(os.tmpdir(), 'no-such-program');
  const never = await keep(t, SIMULATED, { show: from('candles') });
  const later = await keep(t, SIMULATED, { show: from('candles') });
  await pause(300);
  assert.deepEqual(later.players(), [null]);
  await never.close();
  process.execPath = node;
  await eventually('it plays', () => later.state()[0].playing, 20000);
});

test('a driver that never comes to an end: its player is started again, and the log says why', { timeout: 120000 }, async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-diary-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const tree = await keep(t, [{ driver: 'slow_starter', diary: path.join(folder, 'diary') }], { show: from('rings') });
  const string = () => tree.state()[0];
  // Its report comes from a timer, and that alone looked like life.
  await eventually('it was stopped twice', () => string().detail === 'no player', 60000);
  assert.match(recentLog(), /"slow_starter": start\(\) did not come to an end in 15 s/);
  await eventually('and the third one plays', () => string().playing, 40000);
  assert.equal(string().detail, '');
});

test('a string that is not to be played for now does not make its player fall', async t => {
  const { tree, lamps } = await twoStrings(t);
  const entries = lamps.map(({ id, address }) => ({ driver: 'govee', id, address, leds: 200 }));
  const [player] = tree.players();
  // So it is told of one that another string is in the way of (player/supervisor/overlaps.js).
  await tree.configure([{ ...entries[0], isAside: true }, entries[1]]);
  await pause(2500);
  assert.equal(tree.players()[0], player, 'it is still the same one');
  forget(lamps);
  await eventually('the other one plays', () => flowing(lamps[1]));
  assert.equal(lamps[0].frames.length, 0);
  // Nor one that begins with such a string.
  process.kill(player, 'SIGKILL');
  const next = () => tree.players()[0] !== player && tree.players()[0];
  await eventually('a new player', next, 15000);
  const second = next();
  await pause(2500);
  assert.equal(tree.players()[0], second);
  await tree.configure(entries);
  await eventually('and it plays again when nothing is in its way', () => flowing(lamps[0]), 15000);
  assert.equal(tree.players()[0], second);
});
