/* Strings that lose power, answer late, lose messages and move, and a computer
 * with a wild clock: the picture always comes back.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { pathToFileURL } from 'node:url';
import { eventually, flowing, forget, keep, made, pause, picture, QUICK, RETURN_MS, show } from './made-up-tree.js';
import govee from '../drivers/govee.js';
import { now } from '../player/clock.js';
import { drawer, useTree } from '../web/effects/draw.js';
import { EFFECTS } from '../web/effects/index.js';
import livingRoom from '../web/trees/living_room.js';

// The players' computer clock jumps an hour every second, forward and back: nothing may show it.
const wild = path.join(os.tmpdir(), `tree-wild-clock-${process.pid}.mjs`);
fs.writeFileSync(wild, `const real = Date.now, began = real();
Date.now = () => { const t = real(); return t + (Math.floor((t - began) / 1000) % 2 ? 3600e3 : 0); };`);
process.env.NODE_OPTIONS = `--import=${pathToFileURL(wild).href}`;

const lamps = [made(1), made(2)], [one, two] = lamps;
const started = now();
let tree, saved = null;

before(async () => {
  await Promise.all(lamps.map(l => l.power()));
  tree = await keep([{ name: 'low', driver: 'govee', address: one.address, id: one.id.slice(-5), leds: 200 }, { driver: 'govee', address: two.address, leds: 200 }],
    { show: { id: 'rings', params: {}, start: started }, save: configs => { saved = configs; }, pace: QUICK });
  await eventually('both play', () => lamps.every(flowing));
});
after(async () => { await tree.close(); for (const l of lamps) await l.power(false); fs.rmSync(wild, { force: true }); });

test('both strings show the same moment, at 30 frames a second, whatever the clock says', async () => {
  forget(lamps);
  await pause(2500);
  // Now, before the comparing: it keeps this process busy, and what comes meanwhile would look late.
  const recorded = lamps.map(l => l.frames.slice());
  // Which moment each frame shows: the one it resembles most. No two moments of the rings look alike.
  useTree(livingRoom);
  const effect = EFFECTS.find(e => e.id === 'rings'), from = Math.floor((now() - started - 3.5) * 30), span = 150;
  const usual = [];
  for (const [k, lamp] of lamps.entries()) {
    assert.ok(recorded[k].length > 40 && recorded[k].length < 80, `${recorded[k].length} frames in 2.5 s`);
    assert.deepEqual(lamp.faults, []);
    const light = await govee.open({ address: lamp.address, leds: 200 }), draw = drawer(effect, {}, k + 1);
    const expected = Array.from({ length: span }, (_, i) => light.correct(Uint8Array.from(draw((from + i) / 30).flat())));
    light.close();
    const lag = recorded[k].map(({ at, rgb }) => {
      const off = expected.map(e => e.reduce((sum, v, j) => sum + Math.abs(v - rgb[j]), 0));
      return at / 1000 - (from + off.indexOf(Math.min(...off))) / 30;
    });
    usual[k] = lag.toSorted((a, b) => a - b)[lag.length >> 1];
    const strayed = lag.filter(l => Math.abs(l - usual[k]) > 0.1).length;
    assert.ok(strayed < lag.length / 10, `string ${k + 1}: ${strayed} of ${lag.length} frames show another moment`);
  }
  assert.ok(Math.abs(usual[0] - usual[1]) < 0.034, 'in step');
});

test('the page is told how they are', async () => {
  await eventually('reports', () => tree.state().every(s => s.fps > 20));
  const [a, b] = tree.state();
  assert.deepEqual([a.name, a.driver, a.leds, a.points, a.ok, a.detail, a.playing], ['low', 'govee', 200, 200, true, '', true]);
  assert.equal(b.name, '');
  assert.ok(a.seen_s <= 1);
  assert.equal(saved[1].id, two.id, 'a string given by its address only is remembered by its id');
});

test('a power cut: the other string goes on, and the picture comes back', async () => {
  await one.power(false);
  forget(lamps);
  await eventually('noticed', () => tree.state()[0].ok === false);
  assert.equal(tree.state()[0].detail, 'no answer');
  await pause(1500);
  assert.ok(tree.state()[1].ok);
  const longest = Math.max(...two.frames.slice(1).map((f, i) => f.at - two.frames[i].at));
  assert.ok(longest < 250, `the other string waited ${longest} ms`);
  one.on = 0;                              // it comes back switched off
  await one.power();
  await eventually('string 1 is back', () => flowing(one), RETURN_MS);
  await eventually('and known to be', () => tree.state()[0].ok, RETURN_MS);
});

test('late answers and lost messages: it goes on, or comes back', async () => {
  two.delay = 1e6;                         // later than anybody waits
  await eventually('given up on', () => tree.state()[1].ok === false);
  assert.ok(flowing(two), 'but it still gets its frames');
  two.delay = 0;
  await eventually('trusted again', () => tree.state()[1].ok, RETURN_MS);
  let k = 0;
  two.deaf = () => ++k % 3 === 0;
  await pause(1500);
  await eventually('still playing', () => flowing(two), 1000);
  two.deaf = () => false;
  await eventually('well', () => tree.state()[1].ok && flowing(two), RETURN_MS);
  assert.deepEqual(two.faults, []);
});

test('a string that moved is found by its id', async () => {
  await two.moveTo('127.0.0.4');
  forget([two]);
  await eventually('string 2 plays at its new address', () => flowing(two), RETURN_MS);
  assert.deepEqual(saved.map(s => s.address), ['127.0.0.2', '127.0.0.4']);
});

test('two strings that swapped their addresses both find their half again', async () => {
  await Promise.all(lamps.map(l => l.power(false)));
  await eventually('both gone', () => tree.state().every(s => s.ok === false));
  [one.address, two.address] = [two.address, one.address];
  forget(lamps);
  await Promise.all(lamps.map(l => l.power()));
  await eventually('both well', () => tree.state().every(s => s.ok) && lamps.every(flowing), 2 * RETURN_MS);
  assert.deepEqual(saved.map(s => s.address), [one.address, two.address]);
});

test('a player that dies or hangs is started again', async () => {
  const [first, second] = tree.players();
  process.kill(first, 'SIGKILL');
  await eventually('a new player', () => tree.players()[0] && tree.players()[0] !== first);
  forget([one]);
  await eventually('and it plays', () => flowing(one), RETURN_MS);
  assert.equal(tree.players()[1], second, 'the other one was left alone');
  show(tree, 'pine_mist', { berries: 1e15 });     // never done drawing
  await eventually('stopped', () => tree.players()[1] !== second);
  show(tree, 'space');
  forget(lamps);
  await eventually('playing again', () => lamps.every(flowing), 10000);
});

test('at the end the lights get their own mode back', async () => {
  await tree.close();
  await eventually('out of DreamView', () => lamps.every(l => l.streaming === 0), 1000);
});
