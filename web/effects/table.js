/* Plays the animation tables made for Matt Parker's 2021 tree and others like
 * it: a line for every frame, `FRAME_ID,R_0,G_0,B_0,R_1,...`, with the colours
 * of every LED of the tree the table was made for. A table is turned into an
 * ordinary effect for any tree: each LED takes a blend of the nearest places
 * on that tree.
 */
import { TAU } from './lib/math.js';
import { finish } from './lib/light.js';
import { geo, standard, strings } from './lib/tree.js';

/** So many of the nearest places are blended. */
const NEAREST = 4;

/**
 * The effect a table shows. `csv` is the text or the bytes of the file,
 * `layout` the tree it was made for, with its LEDs in the table's order.
 */
export function fromTable(csv, layout) {
  const { frames, leds, colours } = readTable(csv);
  const points = layout.strings.flatMap(s => s.points);
  if (leds !== points.length) throw new Error(`the table has colours for ${leds} LEDs, but the tree it should be for has ${points.length}`);
  const places = distinct(points);

  // For the LEDs of each string: which LEDs of the table, and how much of each.
  const mixes = new WeakMap();
  const mixOf = (G, turn) => {
    let mix = mixes.get(G);
    if (mix?.turn !== turn) mixes.set(G, mix = { turn, ...blend(G, places, turn) });
    return mix;
  };
  return {
    id: 'table',
    // Turning helps when the table shows a picture: it is best seen from one side.
    defaults: { fps: 30, turn_deg: 0 },
    colors(t, p) {
      const G = geo(p), { from, share } = mixOf(G, p.turn_deg / 360 * TAU), row = 3 * leds;
      const at = ((t * p.fps) % frames + frames) % frames, f = Math.floor(at), u = at - f;
      const now = f % frames * row, next = (f + 1) % frames * row;           // the last frame blends into the first
      return finish(G.map((_, i) => {
        const px = [0, 0, 0];
        for (let k = i * NEAREST; k < (i + 1) * NEAREST; k++) {
          const a = now + 3 * from[k], b = next + 3 * from[k];
          for (let c = 0; c < 3; c++) px[c] += share[k] * (colours[a + c] + (colours[b + c] - colours[a + c]) * u);
        }
        return px;
      }));
    },
  };
}

/** The LEDs with their numbers, one for each place: several at the same one
 * would weigh too much in a blend. */
function distinct(points) {
  const numbers = new Map(points.map((P, i) => [P.join(), i]));
  const [places] = standard({ strings: [{ points: [...numbers.values()].map(i => points[i]) }] });
  return [...numbers.values()].map((i, k) => ({ i, x: places[k][2], y: places[k][3], z: places[k][4] }));
}

/** How far the LEDs are from the trunk, on average. */
const girth = list => Math.sqrt(list.reduce((a, [x, y]) => a + x * x + y * y, 0) / list.length) || 1;

function blend(G, places, turn) {
  // Trees are slimmer or wider: the table's tree is made as wide as ours, so
  // nothing at its edges gets lost.
  const wider = girth(strings.flat().map(L => [L[2], L[3]])) / girth(places.map(P => [P.x, P.y]));
  const c = wider * Math.cos(turn), s = wider * Math.sin(turn), there = places.map(P => ({ i: P.i, x: c * P.x - s * P.y, y: s * P.x + c * P.y, z: P.z }));
  const from = new Uint32Array(NEAREST * G.length), share = new Float32Array(NEAREST * G.length);
  G.forEach(([, , x, y, z], i) => {
    // The nearest places, nearest first, and one more to say where their influence ends.
    const near = [];
    for (const P of there) {
      const d = (P.x - x) ** 2 + (P.y - y) ** 2 + (P.z - z) ** 2;
      if (near.length > NEAREST && d >= near[NEAREST].d) continue;
      let k = near.length;
      while (k > 0 && near[k - 1].d > d) k--;
      near.splice(k, 0, { d, i: P.i });
      near.length = Math.min(near.length, NEAREST + 1);
    }
    const end = near.length > NEAREST ? Math.sqrt(near.pop().d) : Infinity;
    const weights = near.map(({ d }) => { const far = Math.max(Math.sqrt(d), 1e-3); return end < Infinity ? (Math.max(0, end - far) / (end * far)) ** 2 + 1e-9 : 1 / far ** 2; });
    const total = weights.reduce((a, w) => a + w, 0);
    near.forEach((P, k) => { from[i * NEAREST + k] = P.i; share[i * NEAREST + k] = weights[k] / total; });
  });
  return { from, share };
}

const COMMA = 44, LF = 10, SPACE = 32, ZERO = 48, NINE = 57;

/** The frames of a table as one row of bytes. Files have millions of numbers,
 * so they are read digit by digit, without cutting the text into pieces. */
function readTable(csv) {
  const text = typeof csv === 'string' ? csv : new TextDecoder().decode(csv);
  let at = text.charCodeAt(0) === 0xFEFF ? 1 : 0;
  while (at < text.length && text.charCodeAt(at) <= SPACE) at++;
  let end = text.indexOf('\n', at);
  if (end < 0) end = text.length;
  if (end - at > 1e6) throw new Error('this is not an animation table: its first line has no end');
  // Which colour each column holds; -1 for the frame number and anything else.
  const names = text.slice(at, end).split(',').map(s => s.trim().replace(/"/g, ''));
  let leds = 0;
  const columns = names.map(name => {
    const [, colour, led] = /^([RGB])_(\d{1,5})$/i.exec(name) || [];
    if (!colour) return -1;
    leds = Math.max(leds, +led + 1);
    return 3 * led + 'RGB'.indexOf(colour.toUpperCase());
  });
  const known = new Set(columns.filter(c => c >= 0));
  if (!leds) throw new Error('this is not an animation table: its first line must name the columns, FRAME_ID,R_0,G_0,B_0,R_1,...');
  if (known.size !== 3 * leds || known.size !== columns.filter(c => c >= 0).length) throw new Error(`the first line should name R, G and B of each of the ${leds} LEDs once`);

  const row = 3 * leds, room = Math.ceil((text.length - end) / (2 * row)) + 1;   // a number takes two characters or more
  const colours = new Uint8Array(room * row);
  let frames = 0, line = 1;
  for (at = end + 1; at < text.length;) {
    line++;
    let column = 0, start = at, code = 0, empty = true;
    for (; ; at++) {
      code = at < text.length ? text.charCodeAt(at) : LF;
      if (code !== COMMA && code !== LF) { if (code > SPACE) empty = false; continue; }
      if (code === LF && empty && !column) break;                                 // an empty line
      if (column < columns.length) {
        const where = columns[column];
        if (where >= 0) colours[frames * row + where] = number(text, start, at, line, names[column]);
      } else if (text.slice(start, at).trim()) throw new Error(`line ${line} of the table has more than ${columns.length} columns`);
      column++; start = at + 1;
      if (code === LF) break;
    }
    at++;
    if (!column) continue;
    if (column < columns.length) throw new Error(`line ${line} of the table has only ${column} of ${columns.length} columns`);
    frames++;
  }
  if (!frames) throw new Error('the table has no frames');
  return { frames, leds, colours: colours.slice(0, frames * row) };
}

/** The number between two places of the text, as a whole one from 0 to 255. */
function number(text, from, to, line, name) {
  while (from < to && text.charCodeAt(from) <= SPACE) from++;
  while (to > from && text.charCodeAt(to - 1) <= SPACE) to--;
  let value = 0, k = from;
  for (; k < to; k++) {
    const digit = text.charCodeAt(k);
    if (digit < ZERO || digit > NINE) break;
    value = 10 * value + digit - ZERO;
  }
  if (k < to || k === from) {                                                     // 210.0, -0.5, 1e2, or no number at all
    const rest = text.slice(from, to);
    value = rest ? Number(rest) : NaN;
    if (!Number.isFinite(value)) throw new Error(`line ${line} of the table, ${name}: "${rest.slice(0, 20)}" is not a number`);
  }
  return Math.min(255, Math.max(0, Math.round(value)));
}
