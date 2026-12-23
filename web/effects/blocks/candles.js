/* Candles on the branches: each breathes, wavers and sputters, lights the
 * needles around it, burns down, and another is lit elsewhere. A draught bows
 * the flames it passes and nearly blows them out.
 */
import { allLeds, chanceOf, clamp, cycle, decay, distance, happenings, noise, rise } from '../helpers.js';
import { pick } from '../lib/colour.js';
import { amount, colors, number, size } from './settings.js';
import { spread } from './spread.js';

export default {
  id: 'candles', blend: 'cover', strength: 1,
  settings: [
    colors('#ff6412', '#ff7814'),
    amount(),
    size(),
    number('draught', 0, 1, 0.05, 0.5),
  ],
  paint(time, settings, canvas) {
    // On a few LEDs fewer candles, or it would be all flames.
    const count = Math.max(1, Math.round(Math.min(10 + 40 * settings.amount, allLeds.length / 7)));
    const spots = spread(settings.seed, 2 * count);
    const draughts = settings.draught ? happenings(time, 8, settings.seed * 7, 9) : [];
    for (let candle = 0; candle < count; candle++) {
      const lasts = 40 + 60 * chanceOf(settings.seed + 3 * candle);
      const { round, age } = cycle(time / lasts + chanceOf(settings.seed + 5 * candle + 1), 1);
      // Each has two spots: it burns down at one, then the other is lit.
      const spot = spots[candle + (round % 2 ? count : 0)], own = settings.seed * 1000 + 31 * candle + round * 7;
      const strength = flame(own, age * lasts, lasts, time) * inDraughts(spot, own, draughts, time, settings);
      if (strength > 0.01) paintFlame(canvas, spot, own, strength, pick(settings.colors, candle), time, settings);
    }
  },
};

/** How strong a flame is by itself: it breathes, wavers and shivers, now and then it sputters. */
function flame(own, age, lasts, time) {
  const wave = 0.45 * noise(own, 0.9 * time) + 0.55 * noise(own + 50, 2.8 * time) + 0.26 * noise(own + 90, 6 * time);
  const sputter = rise(noise(own + 210, 0.45 * time), 0.72, 1) * noise(own + 250, 7 * time);
  return (0.24 + wave - 0.5 * sputter) * rise(age, 0, 1.5) * rise(lasts - age, 0.3, 5);
}
/** What the draughts leave of it: they come from a point, weaker the farther, and the flame bows as one arrives. */
function inDraughts(spot, own, draughts, time, { draught }) {
  let left = 1;
  for (const { at, point, size: force } of draughts) {
    const away = distance(spot, point), since = time - at - away / 5;
    const bows = rise(since, 0, 0.4) * decay(Math.max(0, since), 0.8) * (0.65 + 0.35 * noise(own + 130, 7 * time));
    left *= 1 - draught * force * decay(away, 22) * bows;
  }
  return left;
}
/** The flame, which sways a little, and its light on the needles. Tall it burns pale, low it glows deep. */
function paintFlame(canvas, spot, own, strength, wax, time, settings) {
  const sway = pace => 1.1 * (noise(own + 300 + 10 * pace, pace * time) - 0.5);
  const point = { x: spot.x + sway(1.7), y: spot.y + sway(1.5), z: spot.z + 0.5 * sway(1.3) };
  const low = 1.5 * (1 - rise(strength, 0.35, 1.05)) + 0.3 * chanceOf(own);
  canvas.glow(point, 0.62 * settings.size ** 0.5, deepened(wax, low), 1.1 * strength);
  canvas.glow(point, 1.8 * settings.size ** 0.4, deepened(wax, 1.4), 0.2 * clamp(strength, 0, 1.2) ** 2);
}
/** A deeper colour: the weaker of its three parts fade first. */
function deepened(colour, much) {
  const strongest = Math.max(...colour, 1);
  return colour.map(part => part * (part / strongest) ** much);
}
