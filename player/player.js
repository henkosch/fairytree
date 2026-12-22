/* Plays the show on one string. The supervisor (keeper.js) starts one of these
 * per string and tells it everything over their channel; when that closes, the
 * player gives the lights back and ends, so none is left running on its own.
 *
 * What it is told, each of these when it changes:
 *   config   the string's entry in strings.json
 *   layout   where the LEDs are, or null for the ready-made tree
 *   show     { id, params, start }: what to play, and since when on our clock
 *   start    the lights lost the picture (a power cut, Wi-Fi): get them ready again
 *   hold     send nothing for now, the lights are not ours
 */
import { findDrivers } from '../drivers/index.js';
import { now, sleep, until } from './clock.js';
import { drawing, load, onEdit, pointsOf } from './effects.js';

const FADE_S = 3;                 // a switch blends the old show into the new one over this long
const ASLEEP_S = 5;               // a longer gap is the computer sleeping, not late frames
const BLACK = [0, 0, 0];

const n = parseInt(process.argv[2], 10);
if (!process.send || !n) {
  console.error('The players run under the server: node server.js');
  process.exit(2);
}

let news = {}, stopping = false;
process.on('message', message => { Object.assign(news, message); });
process.on('disconnect', () => { stopping = true; });
process.on('SIGINT', () => { stopping = true; });
process.on('SIGTERM', () => { stopping = true; });

const drivers = await findDrivers();
let light = null, raw = false, held = false;
let show = null, draw = null;     // what plays, and its frames by the seconds since its start
let start = 0, tick = 0;          // the show's start on our clock, and the frame being made
let leaving = null;               // the show fading out: { draw, from, at }
let shown = [];                   // the last picture
// For the log and the page.
let late = 0, sent = 0, began = 0, prev = 0, gap = 0, lateBefore = 0;
let painted = 0, paintedBefore = 0, reportedAt = now();

const make = ({ id, params }) => (id === null ? () => [] : drawing(id, params, n));
const second = () => tick / light.fps;
/** The frame that is due now. */
const catchUp = () => { tick = Math.max(0, Math.round((now() - start) * light.fps)); };

async function openLight(config) {
  const next = await drivers.find(d => d.id === config.driver).open(config);
  light?.close();
  light = next;
  // For measuring the LEDs themselves, with the levels pattern.
  raw = !!config.raw || !light.correct;
  await light.start();
  if (show) catchUp();
}
async function useLayout(layout) {
  try { await load(layout); }
  catch (e) { console.log('this layout cannot be used:', e.message); await load(null).catch(() => {}); }
}
/** Tries it before it goes on the tree, so a mistake never stops what plays. */
function tried(next, at) {
  const drawNext = make(next);
  drawNext(at);
  return drawNext;
}
function switchTo(next) {
  if (show && next.id === show.id && next.start === show.start) { draw = tried(next, second()); show = next; return; }
  const drawNext = tried(next, 0);
  // A switch in the middle of a fade: the picture of this moment fades out.
  const picture = shown;
  const old = draw && { draw: leaving ? () => picture : draw, from: second() };
  show = next; draw = drawNext; start = next.start;
  catchUp();
  leaving = old && { ...old, at: tick };
  sent = 0; gap = 0; prev = 0; lateBefore = late;
  console.log(show.id === null ? 'lights off' : 'playing ' + show.id);
}
async function hear() {
  const { config, layout, show: next, start: again, hold, edited } = news;
  news = {};
  if (layout !== undefined) await useLayout(layout);
  if (config) await openLight(config);
  try {
    if (next) switchTo(next);
    else if (show && (edited || layout !== undefined)) { draw = tried(show, second()); console.log('reloaded', show.id); }
  } catch (e) { console.log('cannot play', (next || show).id + ':', e.message); }
  if (hold !== undefined) { if (held && !hold) { await light.start(); catchUp(); } held = hold; }
  if (again) await light.start();
}

/** The picture of this tick: the show, with the one before it fading out. */
function picture() {
  let pixels;
  try { pixels = draw(second()); }
  catch (e) {
    // Its own mistake shows only now: hold the last picture until something else is chosen.
    console.log('error in', show.id + ':', e.message);
    const last = shown;
    draw = () => last;
    pixels = last;
  }
  if (leaving) {
    const since = (tick - leaving.at) / light.fps, w = Math.min(1, since / FADE_S), keep = 1 - w * w * (3 - 2 * w);
    if (keep <= 0) leaving = null;
    else {
      let old;
      try { old = leaving.draw(leaving.from + since); } catch (e) { old = shown; }
      pixels = Array.from({ length: Math.max(pixels.length, old.length) }, (_, i) => {
        const px = pixels[i] || BLACK, was = old[i] || BLACK;
        return px.map((v, c) => Math.round(v + (was[c] - v) * keep));
      });
    }
  }
  return pixels;
}
/** As many LEDs as the string has: the rest of the picture is left out, missing LEDs stay dark. */
function frameOf(pixels) {
  const frame = new Uint8Array(light.leds * 3);
  for (let i = 0; i < Math.min(light.leds, pixels.length); i++)
    for (let c = 0; c < 3; c++) frame[3 * i + c] = Math.min(255, Math.max(0, Math.round(pixels[i][c])));
  return raw ? frame : light.correct(frame);
}

/** Once a second to the supervisor; it also shows that this player is alive. */
function report() {
  const t = now(), playing = light && show && !held;
  process.send?.({ fps: playing ? Math.round((painted - paintedBefore) / (t - reportedAt)) : 0, late, points: light ? pointsOf(n) : 0 }, () => {});
  paintedBefore = painted; reportedAt = t;
}
/** To the log: after the first seconds of a show, then only if something was late. */
function note(t) {
  if (sent === 1) { began = t; return; }
  gap = Math.max(gap, t - prev);
  const minute = sent % (60 * light.fps) === 0;
  if (sent !== 5 * light.fps && !(minute && late > lateBefore)) return;
  console.log(`${show.id ?? 'lights off'}: ${((sent - 1) / (t - began)).toFixed(1)} frames/s, longest gap ${Math.round(gap * 1000)} ms, ${late - lateBefore} late`);
  gap = 0; lateBefore = late;
}

onEdit(() => { news.edited = true; }, (...what) => console.log(...what));
setInterval(() => { if (process.connected) report(); }, 1000);
process.send({ ready: true });     // now it can be told what to play

while (!stopping) {
  if (Object.keys(news).length) await hear();
  if (!light || !show || held) { await sleep(50); continue; }
  const dark = show.id === null && !leaving;
  shown = picture();
  const frame = frameOf(shown);
  // In the dark there is no hurry, only a reminder that the lights are ours.
  if (dark) await sleep(1000 / light.fps); else await until(start + second());
  const t = now();
  if (!dark || t - prev > 0.5) { light.paint(frame); painted++; sent++; note(t); prev = t; }
  // Skip stale frames after a delay instead of sending a burst.
  const next = Math.max(tick + 1, Math.round((t - start) * light.fps) + 1), skipped = next - tick - 1;
  if (!dark && skipped < ASLEEP_S * light.fps) late += skipped;
  tick = next;
}
if (light && !held) await light.stop();
light?.close();
process.exit(0);
