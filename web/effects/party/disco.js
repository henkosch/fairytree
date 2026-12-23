/* A mirror ball: spots of light glide round the tree in rows and swell on the
 * beat. Every eight beats a new colour climbs up through them.
 */
import { TAU, addTo, beatAt, bell, cycle, mix, mod, paintBy, pulse, radiusAt, rise, shade, wide } from '../helpers.js';
import { pick } from '../lib/colour.js';

export default {
  id: 'disco',
  mood: 'party',
  flashes: true,
  defaults: {
    bpm: 116,
    spots: 4,                         // in each row
    row_leds: 5.4,                    // from one row to the next
    turn_s: 9,
    seed: 944,
  },
  colors(time, settings) {
    const beats = beatAt(time, settings), swell = pulse(beats, 1.7), size = wide(0.85 + 0.4 * swell);
    const { round: phrase, age: since } = cycle(beats, 8);
    const now = pick(COLOURS, phrase), before = pick(COLOURS, phrase - 1);
    const climbed = 0.7 * since - 0.2;                       // so high the new colour has come: in two beats to the top
    return paintBy(settings, (height, angle, { z }) => {
      const spot = bell(fromSpot(angle, z, time, settings), size);
      const isNew = 1 - rise(height, climbed - 0.1, climbed + 0.1), edge = bell(height - climbed, 0.07);
      const colour = shade(now, 0.02);
      addTo(colour, mix(before, now, isNew), spot * (0.75 + 0.55 * swell));
      addTo(colour, WHITE, 0.9 * edge * (0.25 + spot) + 0.35 * swell * spot ** 3);
      return colour;
    });
  },
};
const COLOURS = [[255, 165, 70], [70, 110, 255], [255, 30, 120], [0, 205, 190]];
/** The edge of a new colour, and the middle of a spot on the beat. */
const WHITE = [255, 240, 220];

/** How far a place is from the middle of the nearest spot, in LED spacings. The rows sway up and down,
 * and in every other row the spots are between those of its neighbours. */
function fromSpot(angle, z, time, { spots, row_leds, turn_s }) {
  const rows = z / row_leds + 0.12 * Math.sin(0.4 * time), row = Math.floor(rows);
  const alongRow = spots * (angle / TAU - time / turn_s) + 0.5 * mod(row, 2);
  const fromSpotToSpot = TAU * Math.max(radiusAt(z), 2.4) / spots;
  return Math.hypot(fromMiddleOf(alongRow) * fromSpotToSpot, fromMiddleOf(rows) * row_leds);
}
/** Things in a row, one from each whole number to the next: how far x is from the middle of its own, -0.5 to 0.5. */
const fromMiddleOf = x => x - Math.floor(x) - 0.5;
