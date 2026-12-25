/* Reads a phone video of the scan pattern: finds the LEDs in the picture
 * and the number each one blinks.
 *
 *   node server/scan/worker/decode.js VIDEO LEDS [OUT.json]       LEDS: on all strings together
 *
 * Where a few LEDs share a colour they blink one number (shared-colours.js): then their middle is read, and `leds` and
 * the ids count the numbers.
 *
 * Result: { leds, width, height, cycles, points, maybe, shake, lost, room, glare }
 *   width, height   the analysed picture, see frames.js
 *   cycles  how many times the pattern went through
 *   points  [{ id, u, v }]: the LEDs read, and where they are in the picture
 *   maybe   [{ u, v, ids }]: lights whose number is not clear, and what it could be
 *   shake   how far the picture usually moves from one frame to the next, in pixels
 *   lost    the part of the frames that did not match the others: too blurred, or turned away
 *   room    how bright the room is while the pattern is dark, 0 to 255
 *   glare   how many pixels are burnt out white around a light; a small dot has a few
 */
import fs from 'node:fs';
import { SCAN, codeFor } from '../../../effects/measuring/scan.js';
import { mod } from '../../../shared/math/math.js';
import { FPS, ScanError, play } from './frames.js';
import { brightest, peaksOf, RING } from './dots.js';
import { follow, inFrame, nearestMove, overlay } from './camera-motion.js';

export { FPS };

const MOST_CYCLES = 4;       // more only costs time and memory
const FEWEST_CYCLES = 1.5;
/** The pattern begins with four slots for finding its start: all on, all off, on, off. Then two for each bit. */
const HEADER = 4;
const isHeader = slot => slot >= 0 && slot < HEADER, isLit = slot => slot % 2 === 0;
/** Only frames well inside a slot count, in parts of its time: the lights and the camera need a moment. */
const INSIDE = { from: 0.3, to: 0.8 };
/** How much brighter than its neighbourhood a light must be: in a frame, and in the sum of many. */
const LEAST = { frame: 25, sum: 12 };
const MOST_IN_FRAME = 400;   // lights: enough to follow the motion
const FEWEST_LIGHTS = 8;
const BURNT_OUT = 240, NOT_BRIGHT = 150;
const BLOB = 45;             // burnt-out pixels around a light: from here on it is a blob, not a dot
/** Of reading a number: how much a light must change between on and off, how clear its bits must be,
 * and how much better the best number must fit than the next. */
const READING = { swing: 8, clear: 0.3, margin: 0.25, mostGuesses: 8 };
/** Of LEDs that blink one number: how clear the weaker ones must be beside the clearest, and how far from it, compared
 * with what is usual in this video. What is farther is a reflection. */
const TOGETHER = { clear: 0.4, far: 2.5 };

/** A plain loop, because it also goes over every pixel of every frame. */
function sumOf(list) {
  let total = 0;
  for (let i = 0; i < list.length; i++) total += list[i];
  return total;
}

/** `together`: how many LEDs blink each number, a list. */
export async function decode(file, leds, progress = () => {}, together = new Array(leds).fill(1)) {
  const code = codeFor(leds), cycle_s = code.slots * SCAN.slot_s, seconds = MOST_CYCLES * cycle_s;
  // Twice through the video: keeping all pictures from the start would take too much memory.
  const seen = await lookThrough(file, seconds, part => progress(0.45 * part));
  const { lights, width, height } = seen, count = lights.length;
  if (count < FEWEST_CYCLES * cycle_s * FPS) throw new ScanError('short');
  const light = lights.map(list => sumOf(list.map(peak => peak.out))), start = light.indexOf(Math.max(...light));
  const glare = glareOf(seen, lights[start].length);
  // Lights that are white blobs have no place and no number.
  const failed = word => new ScanError(glare > BLOB ? 'too_bright' : word);
  if (lights[start].length < FEWEST_LIGHTS) throw failed('no_lights');

  const slots = slotsOf(light, cycle_s);
  const frames = await framesIn(slots, file, seconds, part => progress(0.45 + 0.3 * part));

  // Between the long steps there is a moment to tell how far it is.
  const tell = part => {
    progress(part);
    return new Promise(setImmediate);
  };
  // The second time all frames are laid over a better reference.
  let moves = follow(lights, lights[start], start);
  const most = 2 * sumOf(together) + 200;
  const rough = findLeds({ frames, slots, moves, width, height, most });
  if (!rough) throw failed('shaky');
  moves = follow(lights, rough.peaks, start);
  await tell(0.8);
  const found = findLeds({ frames, slots, moves, width, height, most });
  if (!found) throw failed('shaky');
  await tell(0.85);

  const lost = lostPart(moves, slots);
  moves = moves.map((move, k) => move ?? nearestMove(moves, k));
  const measured = measure(found.peaks, { frames, slots, moves, width, height, code });
  const { points, maybe } = readNumbers(measured, code, together);
  progress(1);
  return {
    leds, width, height,
    cycles: Number((count / FPS / cycle_s).toFixed(1)),
    points, maybe,
    shake: Number(shakeOf(moves, width, height).toFixed(2)),
    lost: Number(lost.toFixed(2)),
    room: Math.round(found.room),
    glare: Math.round(glare),
  };
}

// ----------------------------------------------------- the first time through
/** The lights of every frame, and the brightest and the darkest frame. */
async function lookThrough(file, seconds, progress) {
  const lights = [], lit = { light: -1, frame: null }, dark = { light: 256, frame: null };
  let width = 0, height = 0;
  await play(file, seconds, (k, frame, itsWidth, itsHeight) => {
    width = itsWidth;
    height = itsHeight;
    lights.push(brightest(peaksOf(frame, width, height, LEAST.frame), MOST_IN_FRAME));
    const light = sumOf(frame) / frame.length;
    if (light > lit.light) Object.assign(lit, { light, frame: Uint8Array.from(frame) });
    if (light < dark.light) Object.assign(dark, { light, frame: Uint8Array.from(frame) });
    if (k % FPS === 0) progress(k / FPS / seconds);
  });
  return { lights, lit: lit.frame, dark: dark.frame, width, height };
}
/** How many pixels for each light are burnt out while most is lit, and not while most is dark. */
function glareOf({ lit, dark }, lights) {
  const burnt = lit.reduce((count, light, i) => count + (light > BURNT_OUT && dark[i] < NOT_BRIGHT ? 1 : 0), 0);
  return burnt / Math.max(4, lights);
}

// ------------------------------------------------------------------ the time
/** The slot of the pattern in every frame, -1 between two. `light`: how bright each frame is. */
function slotsOf(light, cycle_s) {
  const phase = phaseOf(light, cycle_s);
  return light.map((_, k) => {
    const slots = mod(k / FPS + phase, cycle_s) / SCAN.slot_s, slot = Math.floor(slots), inside = slots - slot;
    return inside > INSIDE.from && inside < INSIDE.to ? slot : -1;
  });
}
/** Where in its cycle the pattern was when the video began, in seconds: what matches the brightness best. */
function phaseOf(light, cycle_s) {
  const mean = sumOf(light) / light.length;
  let best = 0, most = -Infinity;
  for (let phase = 0; phase < cycle_s; phase += 1 / 120) {
    let score = 0;
    light.forEach((value, k) => {
      const slot = Math.floor(mod(k / FPS + phase, cycle_s) / SCAN.slot_s);
      // Only the header is all on or all off; in the bit slots about half is on.
      if (isHeader(slot)) score += (value - mean) * (isLit(slot) ? 1 : -1);
    });
    if (score > most) {
      most = score;
      best = phase;
    }
  }
  return best;
}
/** The second time through: the frames inside a slot, by their number. Half of them, some 200 MB. */
async function framesIn(slots, file, seconds, progress) {
  const frames = [];
  await play(file, seconds, (k, frame) => {
    if (slots[k] >= 0) frames[k] = Uint8Array.from(frame);
    if (k % FPS === 0) progress(k / slots.length);
  });
  return frames;
}

// ------------------------------------------------------------ where they are
/** On minus off in the header, all frames laid over each other: bright where an LED is, dark
 * elsewhere. { peaks, room }, or null if there is nothing to compare. */
function findLeds({ frames, slots, moves, width, height, most }) {
  const pixels = width * height;
  const on = { sum: new Float32Array(pixels), count: 0 }, off = { sum: new Float32Array(pixels), count: 0 };
  frames.forEach((frame, k) => {
    // In the dark there is nothing to follow; the frame before knows best.
    if (!isHeader(slots[k]) || (!moves[k] && isLit(slots[k]))) return;
    const picture = isLit(slots[k]) ? on : off;
    overlay(frame, moves[k] ?? nearestMove(moves, k), picture.sum, width, height);
    picture.count++;
  });
  if (!on.count || !off.count) return null;
  const difference = on.sum.map((light, i) => Math.max(0, light / on.count - off.sum[i] / off.count));
  return {
    peaks: brightest(peaksOf(difference, width, height, LEAST.sum), most),
    room: sumOf(off.sum) / off.count / pixels,
  };
}
/** A dark or half-lit moment gives too little to go by; only what is lost when all is lit counts. */
function lostPart(moves, slots) {
  const allLit = moves.filter((_, k) => isHeader(slots[k]) && isLit(slots[k]));
  return allLit.filter(move => !move).length / Math.max(1, allLit.length);
}
/** How far the middle of the picture moves from one frame to the next, in nine of ten. */
function shakeOf(moves, width, height) {
  const middle = moves.map(move => inFrame(move, width / 2, height / 2));
  const steps = middle.slice(1).map(([u, v], k) => Math.hypot(u - middle[k][0], v - middle[k][1]));
  return steps.sort((a, b) => a - b)[Math.floor(0.9 * steps.length)];
}

// --------------------------------------------------------------- the numbers
/** How bright each peak is in each slot, on average: [{ u, v, bright: [...] }]. */
function measure(peaks, { frames, slots, moves, width, height, code }) {
  const angles = Array.from({ length: 12 }, (_, k) => k / 6 * Math.PI);
  const ring = angles.map(angle => [RING * Math.cos(angle), RING * Math.sin(angle)]);
  const sums = peaks.map(() => new Float64Array(code.slots)), counts = new Float64Array(code.slots);
  frames.forEach((frame, k) => {
    const at = (x, y) => (x < 0 || y < 0 || x >= width || y >= height ? 0 : frame[y * width + x]);
    counts[slots[k]]++;
    peaks.forEach((peak, i) => {
      const [u, v] = inFrame(moves[k], peak.u, peak.v), x = Math.round(u), y = Math.round(v);
      // Light scattered in the needles from other LEDs lies over the whole
      // neighbourhood; what a ring around the peak gets is taken away.
      const around = ring.reduce((sum, [dx, dy]) => sum + at(Math.round(u + dx), Math.round(v + dy)), 0);
      const here = (at(x, y) + at(x + 1, y) + at(x - 1, y) + at(x, y + 1) + at(x, y - 1)) / 5;
      sums[i][slots[k]] += here - around / ring.length;
    });
  });
  const means = sums.map(sum => sum.map((total, slot) => total / Math.max(1, counts[slot])));
  return peaks.map(({ u, v }, i) => ({ u, v, bright: means[i] }));
}

/** The number each light blinks: { points, maybe }, as in the result. */
export function readNumbers(lights, code, together) {
  const found = new Map(), maybe = [];
  for (const { u, v, bright } of lights) {
    const swing = (bright[0] + bright[2] - bright[1] - bright[3]) / 2;
    if (swing < READING.swing) continue;
    const pairs = Array.from({ length: code.bits }, (_, b) => HEADER + 2 * b);
    const bits = pairs.map(slot => (bright[slot] - bright[slot + 1]) / swing);
    const { id, sure, guesses } = bestNumber(bits, code), here = { u: Number(u.toFixed(2)), v: Number(v.toFixed(2)) };
    const clear = sumOf(bits.map(Math.abs)) / code.bits;
    if (sure < READING.margin || clear < READING.clear) {
      if (clear > READING.clear) maybe.push({ ...here, ids: guesses });
      continue;
    }
    if (!found.has(id)) found.set(id, []);
    found.get(id).push({ ...here, trust: swing * sure });
  }
  return { points: placesIn(found, together), maybe };
}
/** Where each number is. The needles around an LED blink its number too, only weaker: so the clearest light counts, or
 * where some LEDs blink together the middle of as many. */
function placesIn(found, together) {
  const away = (a, b) => Math.hypot(a.u - b.u, a.v - b.v);
  const numbers = [...found].sort(([a], [b]) => a - b).map(([id, lights]) => {
    const [clearest, ...others] = lights.sort((a, b) => b.trust - a.trust).slice(0, together[id]);
    return { id, clearest, others: others.filter(({ trust }) => trust >= TOGETHER.clear * clearest.trust) };
  });
  const gaps = numbers.flatMap(({ clearest, others }) => others.map(other => away(clearest, other))).sort((a, b) => a - b);
  const farthest = TOGETHER.far * (gaps[gaps.length >> 1] ?? 0);
  return numbers.map(({ id, clearest, others }) => {
    const lights = [clearest, ...others.filter(other => away(clearest, other) <= farthest)];
    const middle = axis => Number((sumOf(lights.map(light => light[axis])) / lights.length).toFixed(2));
    return { id, u: middle('u'), v: middle('v') };
  });
}
/** Of all the numbers, the one whose blinking matches best. A single unclear bit is
 * then settled by the parity bit; the runner-up must be clearly worse (`sure`), or
 * the light is two LEDs mixed, or noise. `guesses`: all that match nearly as well. */
function bestNumber(bits, code) {
  const scoreOf = ones => ones.reduce((score, one, b) => score + (one ? bits[b] : -bits[b]), 0);
  const scores = code.codes.map((ones, id) => ({ id, score: scoreOf(ones) })).sort((a, b) => b.score - a.score);
  const [best, next] = scores, near = scores.filter(({ score }) => best.score - score < 2 * READING.margin);
  return {
    id: best.id,
    sure: next ? (best.score - next.score) / 2 : 1,
    guesses: near.slice(0, READING.mostGuesses).map(({ id }) => id),
  };
}

if (process.argv[1] === import.meta.filename) {
  const [file, leds, out] = process.argv.slice(2);
  decode(file, Number(leds)).then(view => {
    if (out) fs.writeFileSync(out, JSON.stringify(view));
    const { points, maybe, ...rest } = view;
    console.log(`${points.length} LEDs read, ${maybe.length} unclear`, JSON.stringify(rest));
  }).catch(e => {
    console.error(e.message);
    process.exitCode = 1;
  });
}
