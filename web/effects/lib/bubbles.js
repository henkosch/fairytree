/* Bubbles that climb through a liquid. */
import { Random, chanceOf } from './random.js';
import { TAU } from './math.js';
import { cycle } from './time.js';
import { pointAt, radiusAt } from './tree.js';

/** The points where `count` bubbles are just now. Each climbs from the foot to the height `top`, turning a
 * little round the trunk, and begins anew, on another way every time. The first takes `climb_s`
 * seconds, each other one `later_s` longer than the one before, so they never climb in step.
 * `seed` is for when they begin, `ways` for where. */
export function bubblesAt(time, { count, top, climb_s, later_s, seed, ways }) {
  return Array.from({ length: count }, (_, number) => {
    const lasts = climb_s + later_s * number, { round, share } = cycle(time, lasts, lasts * chanceOf(seed + number));
    const chance = Random(ways + number * 1000 + round), z = top * share;
    const angle = chance.uniform(0, TAU) + 2 * share, radius = radiusAt(z) * chance.uniform(0.3, 0.9);
    return pointAt(angle, radius, z);
  });
}
