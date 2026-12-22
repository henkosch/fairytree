#!/usr/bin/env node
/* Test pattern for measuring how smoothly the strings show frames.
 *
 * Every 20th LED is lit and the lit ones step along by one LED per frame, on
 * string 1 in red and on string 2 in blue, so a phone video tells which frame
 * each string was showing at any moment. It loops through a few sections, each
 * announced by that many green flashes:
 *   1: 30 frames/s   2: 30/s, string 1 only   3: 20/s   4: 15/s   5: 10/s
 *
 *   node tools/smoothness.js [minutes]     (the server must be running)
 *
 * Meanwhile the players are stopped and the rotation is off; both are put
 * back at the end, or as soon as an effect is chosen on the page.
 */
import dgram from 'node:dgram';
import { LAMPS, Lamp, sleep } from '../player/lamp.js';
import { chosen, choose } from '../player/choice.js';

const PAGE = 'http://localhost:8765/api/';
const SECTIONS = [{ fps: 30, on: [0, 1] }, { fps: 30, on: [0] }, { fps: 20, on: [0, 1] }, { fps: 15, on: [0, 1] }, { fps: 10, on: [0, 1] }];
const SECTION_S = 10, EVERY = 20;
const COLOR = [[255, 0, 0], [0, 0, 255]];
const now = () => Number(process.hrtime.bigint()) / 1e9;
const post = (what, body) => fetch(PAGE + what, { method: 'POST', body: JSON.stringify(body) });
const fill = c => Array.from({ length: 200 }, () => c);
const chase = (n, c) => Array.from({ length: 200 }, (_, i) => i % EVERY === n % EVERY ? c : [0, 0, 0]);

async function until(t) {
  const wait = (t - now()) * 1000;
  if (wait > 17) await sleep(wait - 16);
  while (now() < t) await new Promise(r => setImmediate(r));
}

(async () => {
  const before = await (await fetch(PAGE + 'state')).json();
  if (before.rotate) await post('rotate', { on: false });
  choose('stop');
  await sleep(1500);
  const sock = dgram.createSocket('udp4');
  await new Promise(r => sock.bind(0, r));
  const lamps = LAMPS.map(({ ip, id }) => new Lamp(ip, id, sock));
  const all = c => lamps.forEach(l => l.paint(fill(c)));
  for (let i = 0; i < 3; i++) { lamps.forEach(l => l.stream(true)); await sleep(50); }
  const end = now() + 60 * (parseFloat(process.argv[2]) || 10);
  let worst = 0;
  const going = () => now() < end && chosen() === 'stop';
  while (going()) {
    for (let s = 0; s < SECTIONS.length && going(); s++) {
      all([0, 0, 0]); await sleep(500);
      for (let k = 0; k <= s; k++) { all([0, 90, 0]); await sleep(200); all([0, 0, 0]); await sleep(200); }
      await sleep(400);
      const { fps, on } = SECTIONS[s], start = now();
      let prev = start;
      for (let n = 0; n < SECTION_S * fps; n++) {
        await until(start + n / fps);
        for (const i of on) lamps[i].paint(chase(n, COLOR[i]));
        const t = now(); if (n) worst = Math.max(worst, t - prev - 1 / fps); prev = t;
        if (n % fps === 0 && !going()) break;
      }
    }
  }
  console.log('latest frame was sent', (worst * 1000).toFixed(1), 'ms late');
  sock.close();
  if (chosen() === 'stop') await post('select', { effect: before.effect });
  if (before.rotate) await post('rotate', { on: true });
  console.log('effect and rotation are back');
})();
