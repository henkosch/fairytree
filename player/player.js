/* Plays the show on one string. The supervisor (keeper.js) starts one of these
 * per string and tells it everything over their channel; when that closes, the
 * player gives the lights back and ends, so none is left running on its own.
 *
 * What it is told, each of these when it changes:
 *   config   the string's entry in strings.json; with `release` the lights before it
 *            are not wanted any more, and get their own mode back
 *   layout   where the LEDs are, or null for the ready-made tree
 *   show     { id, effect, params, start, fade_s }: what to play (without
 *            `effect` the id is one), since when on our clock, and how long the
 *            old show takes to fade into it; `code` is the text of an effect
 *            somebody wrote (loadOwn in effects.js). The same start with other
 *            parameters, or another id, goes on where it is.
 *   light    { level, over_s }: the overall brightness 0..1, and how soon
 *   session  what the lights gave the supervisor and only one can hold, such as a login
 *   start    the lights lost the picture (a power cut, Wi-Fi): get them ready again
 *   hold     send nothing for now, the lights are not ours
 *   blink    blink for a few seconds, to show which string this is
 *   live     { start, end, fade_s }: pictures from a browser cover the show from then to then (live.js)
 *   pictures { from, leds, rgb }: some of them
 */
import { findDrivers } from '../drivers/index.js';
import { createDimmer } from '../web/shared/dimmer.js';
import { now, sleep, until } from '../common/clock.js';
import { drawing, isMeasuring, load, loadOwn, onEdit, placeOf, pointsOf } from './effects.js';
import { evenness } from './evenness.js';
import { openLive } from './live.js';
import { goFirst } from '../common/priority.js';

const FADE_S = 1;                 // a switch blends the old show into the new one over this long, if nothing else is said
const COMPLAIN_S = 60;            // not more often about the same mistake
const BLACK = [0, 0, 0];
const BLINK_S = 4;                // on and off, twice a second

const n = parseInt(process.argv[2], 10);
if (!process.send || !n) {
  console.error('The players run under the server: node server.js');
  process.exit(2);
}

goFirst();
let news = {}, stopping = false;
const live = openLive();
process.on('message', ({ live: next, pictures, ...message }) => {
  if (next) live.set(next, now());
  if (pictures) live.add(pictures, now());
  Object.assign(news, message);
});
process.on('disconnect', () => { stopping = true; });
process.on('SIGINT', () => { stopping = true; });
process.on('SIGTERM', () => { stopping = true; });

const drivers = await findDrivers();
let light = null, raw = false, held = false;
let show = null, draw = null;     // what plays, and its frames by the seconds since its start
let start = 0, tick = 0;          // the show's start on our clock, and the frame being made
let leaving = null;               // the show fading out: { draw, from, at, lasts }
const dimmer = createDimmer();
let shown = [];                   // the last picture
let blinkUntil = 0;
let even = null, complained = -Infinity;
let painted = 0, paintedAt = 0, reported = 0, reportedAt = now();

const make = ({ id, effect = id, params }) => (id === null ? () => [] : drawing(effect, params, n));
const nameOf = show => show?.id ?? 'lights off';
const second = () => tick / light.fps;
/** The frame that is due now. */
const catchUp = () => { tick = Math.max(0, Math.round((now() - start) * light.fps)); };

async function openLight(config, session, release) {
  const next = await drivers.find(d => d.id === config.driver).open(config);
  if (release && !held) await light?.stop();
  light?.close();
  light = next;
  // For measuring the LEDs themselves, with the levels pattern.
  raw = !!config.raw;
  if (even?.fps !== light.fps) even = evenness(light.fps, line => console.log(line));
  even.begin(nameOf(show));
  if (session !== undefined) light.adopt?.(session);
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
  if (show && next.start === show.start && (next.id === null) === (show.id === null)) { draw = tried(next, second()); show = next; return; }
  const drawNext = tried(next, 0);
  // A switch in the middle of a fade: the picture of this moment fades out.
  const picture = shown;
  const old = draw && { draw: leaving ? () => picture : draw, from: second() };
  show = next; draw = drawNext; start = next.start;
  catchUp();
  const lasts = live.covers(now()) ? 0 : next.fade_s ?? FADE_S;    // under a browser's pictures nobody sees the change
  leaving = old && lasts > 0 ? { ...old, at: tick, lasts } : null;
  even.begin(nameOf(show));
  console.log(show.id === null ? 'lights off' : 'playing ' + show.id);
}
async function hear() {
  const { config, layout, show: next, light: brightness, start: again, hold, edited, session, release, blink } = news;
  news = {};
  if (brightness) dimmer.set(brightness.level, brightness.over_s, now());
  if (layout !== undefined) await useLayout(layout);
  if (config) await openLight(config, session, release);
  else if (session !== undefined) light.adopt?.(session);
  try {
    const code = (next || show)?.code;
    if (code) await loadOwn(code);
    if (next) switchTo(next);
    else if (show && (edited || layout !== undefined)) { draw = tried(show, second()); console.log('reloaded', show.id); }
  } catch (e) { console.log('cannot play', (next || show).id + ':', e.message); mistake(e, next || show); }
  if (hold !== undefined) { if (held && !hold) { await light.start(); catchUp(); } held = hold; even.pause(); }
  if (again) await light.start();
  if (blink) blinkUntil = now() + BLINK_S;
}

/** The picture of this tick: the show, with the one before it fading out. */
function picture() {
  let pixels = draw(second());
  if (leaving) {
    const since = (tick - leaving.at) / light.fps, w = Math.min(1, since / leaving.lasts), keep = 1 - w * w * (3 - 2 * w);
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
  // Whoever measures the LEDs or the tree needs them as bright as they are told.
  if (raw) return frame;
  const dimmed = isMeasuring(show.id) ? frame : dimmer.dim(frame, now());
  return light.correct ? light.correct(dimmed, dimmed !== frame) : dimmed;
}

/** Somebody who writes an effect wants to know: the page shows it. */
function mistake(e, { code }) {
  if (code) process.send?.({ mistake: { id: code.id, version: code.version, problem: { message: String(e?.message ?? e).split('\n')[0], ...placeOf(e, code) } } }, () => {});
}

/** The frame of this tick. A mistake in an effect may be about this moment only:
 * then the last picture stays, and the next frame is tried again. */
function nextFrame() {
  const blinking = blinkUntil - now();
  if (blinking > 0) return new Uint8Array(light.leds * 3).fill(Math.floor(blinking * 4) % 2 ? 0 : 160);
  const t = start + second();
  if (live.covers(t)) return frameOf(live.over([], t, light.fps));
  try {
    const pixels = picture(), frame = frameOf(live.over(pixels, t, light.fps));
    shown = pixels;
    return frame;
  } catch (e) {
    if (now() - complained > COMPLAIN_S) { console.log('error in', nameOf(show) + ':', e.message); mistake(e, show); complained = now(); }
    return frameOf(live.over(shown, t, light.fps));
  }
}

/** Once a second to the supervisor; it also shows that this player is alive. */
function report() {
  const t = now(), playing = light && show && !held;
  process.send?.({ fps: playing ? Math.round((painted - reported) / (t - reportedAt)) : 0, late: even?.late() ?? 0, points: light ? pointsOf(n) : 0 }, () => {});
  reported = painted; reportedAt = t;
}

onEdit(() => { news.edited = true; }, (...what) => console.log(...what));
setInterval(() => { if (process.connected) report(); }, 1000);
process.send({ ready: true });     // now it can be told what to play

while (!stopping) {
  if (Object.keys(news).length) await hear();
  if (!light || !show || held) { await sleep(50); continue; }
  const dark = show.id === null && !leaving && !live.on && now() > blinkUntil;
  const frame = nextFrame();
  // In the dark there is no hurry, only a reminder that the lights are ours.
  if (dark) await sleep(1000 / light.fps); else await until(start + second());
  const t = now();
  // Skip stale frames after a delay instead of sending a burst.
  const next = Math.max(tick + 1, Math.round((t - start) * light.fps) + 1);
  if (!dark || t - paintedAt > 0.5) { light.paint(frame); painted++; paintedAt = t; even.frame(t, dark ? 0 : next - tick - 1); }
  tick = next;
}
if (light && !(news.hold ?? held)) await light.stop();
light?.close();
process.exit(0);
