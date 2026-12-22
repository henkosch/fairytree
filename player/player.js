#!/usr/bin/env node
/* Plays the chosen effect on one of the two Govee H80C4 strings.
 *
 * The server (node server.js) starts one player per string, watches the
 * strings and restarts a player that stops; a player ends with its server,
 * so none can be left running on its own. By hand:
 *
 *   node player/player.js list
 *   node player/player.js select NAME       switch the tree (the server does the same)
 *   node player/player.js stop              dark tree until the next select
 *
 * Parameters tuned in the simulator (its Copy button) can be saved in
 * presets.json as {"candles": {...}, "echoes": {...}}. Saving that file or
 * any effect reloads the running effect within a second.
 */
import dgram from 'node:dgram';
import fs from 'node:fs';
import path from 'node:path';
import { LAMPS, Lamp, sleep } from './lamp.js';
import { chosen, chosenAt, choose } from './choice.js';
import { names, find, onEdit } from './effects.js';

// A string needs about 29 ms for one frame, keeps one more waiting and drops
// the rest (measured 2026-12-21), so this is the most it can take. 20 a second
// was tried and looked worse.
const FPS = 30;
const FADE_S = 3;                 // a switch blends the old effect into the new one over this long
const PRESETS = path.join(import.meta.dirname, '..', 'presets.json');
// The LEDs stay dark below a few steps of red and blue, while green lights
// from 1 (measured with the levels pattern on 2026-12-19; blue needed 4, not 3). So dim colours
// turned green, and red or blue dropped out as a light faded. Each colour is
// lifted by its dead zone, so what the effect asks for is what the tree shows.
const DEAD_ZONE = [2, 0, 4];
const RAW = process.argv.includes('--raw');          // to measure the dead zone again
const lift = (v, c) => v <= 0 ? 0 : Math.round(DEAD_ZONE[c] + v * (255 - DEAD_ZONE[c]) / 255);
// The lift makes even the faintest step a visible one, so a colour wavering
// between 0 and 1 would blink: it comes on from 2 and goes out at 0.
const lit = new Uint8Array(600);
const steady = (v, j) => { if (v <= 0) lit[j] = 0; else if (v >= 2) lit[j] = 1; return lit[j] ? v : 0; };
const correct = pixels => RAW ? pixels : pixels.map((px, i) => px.map((v, c) => lift(steady(v, 3 * i + c), c)));

// ---------------------------------------------------------------- effects
/** Frame function for one string, with presets.json applied. */
function render(name, string) {
  const fx = find(name);
  if (!fx) throw new Error('No effect ' + name);
  let preset = {};
  try { preset = JSON.parse(fs.readFileSync(PRESETS, 'utf8'))[name] || {}; } catch (e) { /* none */ }
  let p = {...fx.defaults, ...preset};
  if (string > 1 && fx.second) p = fx.second(p);
  return t => fx.colors(t, p);
}
const presetsSaved = () => { try { return fs.statSync(PRESETS).mtimeMs; } catch (e) { return 0; } };

// --------------------------------------------------------------- playback
const now = () => Number(process.hrtime.bigint()) / 1e9;
/** Shared clock: both players count an effect's time from the moment it was
 * chosen, so they stay in step, and a player restarted halfway falls back in
 * step instead of starting the effect over. */
const effectStart = () => now() - Math.max(0, Date.now() / 1000 - chosenAt());

/** Wait until the deadline: a timer for most of it, then a few short
 * yields, because Windows timers can be 15 ms late. */
async function until(deadline) {
  const wait = (deadline - now()) * 1000;
  if (wait > 17) await sleep(wait - 16);
  while (now() < deadline) await new Promise(r => setImmediate(r));
}

/** Plays whatever is chosen on one string until the server goes away.
 * The server watches the string; when it comes back from a power cut or a
 * Wi-Fi drop it is out of DreamView, and the server says 'stream'. */
async function play(string) {
  const { ip, id } = LAMPS[string - 1];
  const sock = dgram.createSocket('udp4');
  await new Promise((res, rej) => { sock.once('error', rej); sock.bind(0, res); });
  const lamp = new Lamp(ip, id, sock);
  let restream = 3;           // frames still to begin with "DreamView on": said a few times, Wi-Fi may lose one
  let stopping = false;
  process.on('message', m => { if (m === 'stream') restream = 3; });
  process.on('disconnect', () => { stopping = true; });
  process.on('SIGINT', () => { stopping = true; });
  let edited = false, presets = presetsSaved();
  onEdit(() => { edited = true; });

  let name = null, fn = null, leaving = null;
  let start = 0, began = 0, tick = 0, sent = 0, prev = null, peak = 0;
  console.log('string', string, 'player', process.pid);
  try {
    while (!stopping) {
      if (sent % 6 === 0) {
        const target = chosen();
        if (target === 'stop' && name !== 'stop') {
          // Dark tree: the string goes back to its own mode until the next choice.
          for (let i = 0; i < 3; i++) { lamp.stream(false); await sleep(100); }
          name = 'stop'; fn = null; leaving = null;
          console.log('stopped');
        } else if (target && target !== 'stop' && target !== name && names().includes(target)) {
          try {
            const next = render(target, string); next(0);
            const old = fn && { fn, from: tick / FPS };
            if (name === 'stop') restream = 3;
            fn = next; name = target;
            start = effectStart(); began = now(); tick = Math.round((now() - start) * FPS); sent = 0; prev = null; peak = 0;
            leaving = old && { ...old, at: tick };
            console.log('playing', name);
          } catch (e) {
            console.log('load error', target, e.message);
          }
        } else if (fn && (edited || (sent % 30 === 0 && presetsSaved() !== presets))) {
          // Edited effects or presets take over where the effect is now.
          edited = false; presets = presetsSaved();
          try { const next = render(name, string); next(tick / FPS); fn = next; console.log('reloaded', name); }
          catch (e) { console.log('load error', e.message); }
        }
      }
      if (!fn) { await sleep(200); sent += 6; continue; }   // stopped, or nothing chosen yet
      const deadline = start + tick / FPS;
      let pixels = fn(tick / FPS);
      if (leaving) {
        const since = (tick - leaving.at) / FPS, w = Math.min(1, since / FADE_S), keep = 1 - w * w * (3 - 2 * w);
        if (keep <= 0) leaving = null;
        else {
          const old = leaving.fn(leaving.from + since);
          pixels = pixels.map((px, i) => px.map((v, c) => Math.round(v + (old[i][c] - v) * keep)));
        }
      }
      await until(deadline);
      if (restream > 0) { lamp.stream(true); restream--; }
      lamp.paint(correct(pixels));
      const t = now();
      if (prev !== null) peak = Math.max(peak, t - prev);
      prev = t; sent++;
      if (sent === 151 || sent === 301 || (sent > 1 && (sent - 1) % 1800 === 0)) {
        console.log(`${name} fps=${((sent - 1) / (t - began)).toFixed(2)} max_gap_ms=${(peak * 1000).toFixed(1)} skipped=${Math.round((t - began) * FPS) + 1 - sent}`);
        peak = 0;
      }
      // Skip stale frames after a delay instead of sending a burst.
      tick = Math.max(tick + 1, Math.round((t - start) * FPS) + 1);
    }
  } finally {
    lamp.stream(false);
    await sleep(100);
    sock.close();
  }
}

// -------------------------------------------------------------------- cli
const [action, name, ...rest] = process.argv.slice(2);
if (action === 'list') console.log(names().join('\n'));
else if (action === 'stop') choose('stop');
else if (action === 'select' && names().includes(name)) choose(name);
else if (action === 'run' && process.send && LAMPS[parseInt(name, 10) - 1]) {
  play(parseInt(name, 10)).catch(e => { console.error(e.message); process.exitCode = 1; });
} else if (action === 'run' || action === 'play') {
  console.error('The players run under the server now: node server.js (it starts both strings).');
  process.exitCode = 2;
} else {
  console.error('node player/player.js list | select NAME | stop\neffects: ' + names().join(', '));
  process.exitCode = 2;
}
