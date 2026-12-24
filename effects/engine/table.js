/* Plays the animation tables made for Matt Parker's 2021 tree and others like
 * it: a line for every frame, with the colours of every LED of the tree the
 * table was made for. A table is turned into an ordinary effect for any tree:
 * each LED takes a blend of the nearest places on that tree.
 */
import { TAU, cycle, mod, placesOf, strings, turned } from '../helpers.js';
import { finish } from './lib/light.js';
import { squareDistance } from '../../shared/math/math.js';
import { standard } from './lib/tree.js';
import { readTable } from './read-table.js';

/**
 * The effect a table shows. `csv` is the text or the bytes of the file,
 * `layout` the tree it was made for, with its LEDs in the table's order.
 */
export function fromTable(csv, layout) {
  const { frames, leds, colours } = readTable(csv), points = layout.strings.flatMap(string => string.points);
  if (leds !== points.length) {
    throw new Error(`the table has colours for ${leds} LEDs, but the tree it should be for has ${points.length}`);
  }
  const blendsOf = blends(distinct(points));
  /** Adds the colour that an LED of the table has in a frame. */
  function addColour(colour, frame, led, strength) {
    const at = 3 * (leds * frame + led);
    for (let part = 0; part < 3; part++) colour[part] += colours[at + part] * strength;
  }
  return {
    id: 'table',
    defaults: {
      fps: 30,
      turn_deg: 0,                    // for a table that shows a picture: it is best seen from one side
    },
    colors(time, settings) {
      const { round, share } = cycle(time * settings.fps, 1);
      const frame = mod(round, frames), next = (frame + 1) % frames;       // the last frame blends into the first
      return finish(blendsOf(placesOf(settings), settings.turn_deg / 360 * TAU).map(blend => {
        const colour = [0, 0, 0];
        for (const { led, weight } of blend) {
          addColour(colour, frame, led, weight * (1 - share));
          addColour(colour, next, led, weight * share);
        }
        return colour;
      }));
    },
  };
}

/** The LEDs of the table with their numbers, one for each place: several at the same one
 * would weigh too much in a blend. */
function distinct(points) {
  const numbers = [...new Map(points.map((point, led) => [point.join(), led])).values()];
  const [places] = standard({ strings: [{ points: numbers.map(led => points[led]) }] });
  return places.map(({ x, y, z }, k) => ({ led: numbers[k], x, y, z }));
}

/** From which LEDs of the table each LED of a string takes its colour, when the table's tree is turned
 * by an angle: a function (places, turn). What it has found it keeps, for this takes a moment. */
function blends(table) {
  const kept = new WeakMap();
  return (places, turn) => {
    if (kept.get(places)?.turn !== turn) {
      const there = fitted(table, turn);
      kept.set(places, { turn, list: places.map(place => blendAt(place, there)) });
    }
    return kept.get(places).list;
  };
}
/** Trees are slimmer or wider: the table's tree is made as wide as ours, so nothing at its edges gets lost. */
function fitted(table, turn) {
  const wider = girth(strings.flat()) / girth(table);
  return table.map(place => {
    const { x, y, z } = turned(place, turn);
    return { led: place.led, x: wider * x, y: wider * y, z };
  });
}
/** How far the LEDs are from the trunk, on average. */
const girth = places => Math.sqrt(places.reduce((sum, { x, y }) => sum + x * x + y * y, 0) / places.length) || 1;

/** So many of the nearest places are blended. */
const NEAREST = 4;
/** The nearest LEDs of the table, each with its `weight`: the nearer, the more. Together they weigh 1. */
function blendAt(place, there) {
  const near = nearest(place, there, NEAREST + 1);
  // One more says where their influence ends, so nothing jumps where another becomes the nearest.
  const end = near.length > NEAREST ? near.pop().away : Infinity;
  const weights = near.map(({ away }) => {
    if (end === Infinity) return 1 / away ** 2;
    return (Math.max(0, end - away) / (end * away)) ** 2 + 1e-9;
  });
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  return near.map(({ led }, k) => ({ led, weight: weights[k] / total }));
}
/** The nearest of the places, the first the nearest: { led, away }. */
function nearest(place, there, count) {
  const near = [];
  for (const other of there) {
    const away2 = squareDistance(other, place);
    if (near.length === count && away2 >= near.at(-1).away2) continue;
    let k = near.length;
    while (k > 0 && near[k - 1].away2 > away2) k--;
    near.splice(k, 0, { led: other.led, away2 });
    near.length = Math.min(near.length, count);
  }
  return near.map(({ led, away2 }) => ({ led, away: Math.max(Math.sqrt(away2), 1e-3) }));
}
