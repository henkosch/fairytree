/* When things happen. Nothing is remembered from one picture to the next: what
 * began a moment ago is worked out again from the time, and chance comes from
 * the number of the event, so every string and every browser sees the same.
 */
import { clamp } from './math.js';
import { blink, hit } from './curves.js';
import { Random, chanceOf, noise, seedOf } from './random.js';
import { ZTOP, onSurface, somewhere } from './tree.js';

/** Something that begins again and again, every `lasts` seconds: which `round`
 * it is in, its `age` in seconds since that began, and the `share` of it that is over, 0 to 1. */
export function cycle(time, lasts, shift = 0) {
  const turns = (time + shift) / lasts, round = Math.floor(turns);
  return { round, age: time + shift - round * lasts, share: turns - round };
}
/** Events: about every `every` seconds something begins and lasts `lasts`. Those that are there now, the
 * oldest first: { number, age, chance }. `age` is in seconds since it began, and `chance` its own Random,
 * for all else that is its own:
 *   for (const { age, chance } of recent(time, { every: 5, lasts: 3, seed: settings.seed }))
 * They do not tick: each is up to `late` times `every` late; with 0 they come evenly. Another kind of events in
 * the same effect needs another seed, far from the first (seed * 100), or the two would do the same.
 * Those from before the start are there, too, so an effect does not begin empty. */
export function recent(time, { every = 5, lasts = every, seed = 1, late = 0.8 }) {
  const events = [];
  for (let number = Math.floor((time - lasts) / every) - 1; number * every <= time; number++) {
    const chance = Random(seed + number), begins = number + (late > 0 ? chance.uniform(0, late) : 0);
    const age = time - begins * every;
    if (age >= 0 && age < lasts) events.push({ number, age, chance });
  }
  return events;
}
/** The grains that something moving has dropped, one every `every` seconds since time 0, the oldest
 * first: { number, born, age }. Each stays where it fell, so paint it at where(born), not behind the thing;
 * a tail that moves along would strobe from bulb to bulb. */
export function trail(time, every, lasts) {
  const grains = [];
  for (let number = Math.max(0, Math.ceil((time - lasts) / every)); number * every < time; number++) {
    grains.push({ number, born: number * every, age: time - number * every });
  }
  return grains;
}
/** Gusts, waves, touches: at irregular moments, sometimes twice in quick succession, something begins at a point
 * of the tree. Those that are there now, each { number, age, angle, point, size }: a whole number of its
 * own, the seconds since it began, where, and 1 or a little less. */
export function happenings(time, { every = 5, lasts = every, seed = 1 }) {
  const events = [];
  const add = (number, begins, angle, z, size) => {
    const age = time - begins;
    if (age >= 0 && age < lasts) events.push({ number, age, angle, point: onSurface(angle, z), size });
  };
  for (let round = Math.floor((time - lasts) / every) - 1; round * every <= time; round++) {
    const chance = Random(seed * 41 + round);
    if (chance.random() > 0.85) continue;                    // now and then it stays calm
    const { angle, z } = somewhere(chance), begins = (round + chance.uniform(0, 0.7)) * every;
    add(2 * round, begins, angle, z, 1);
    if (chance.random() >= 0.35) continue;
    const beside = angle + chance.uniform(-0.9, 0.9), above = clamp(z + chance.uniform(-6, 6), 1, ZTOP - 2);
    add(2 * round + 1, begins + chance.uniform(0.8, 1.5), beside, above, 0.7);
  }
  return events;
}

/** Nothing moves at an even pace: time that hurries and lingers by turns, but never goes back. */
export const uneven = (time, seed) => time + 3 * noise(seed, time / 7) - 1.5;
/** Each bulb breathes a little at its own pace, so nothing looks painted on: 1, or down to 1 - depth. */
export const alive = (time, settings, number, depth = 0.5) =>
  1 - depth * noise(seedOf(settings) * 100 + number, time * 1.3 + 10 * chanceOf(number));
/** Now-and-then sparkles of one bulb: about `share` of the times, `every` seconds
 * apart, hold a short glint, some of them double. 0 to about 1. */
export function glints(time, number, every, share, up = 0.02, down = 0.08) {
  const own = time + chanceOf(number + 7) * every, latest = Math.floor(own / every);
  let level = 0;
  for (let k = latest - 1; k <= latest; k++) {
    if (chanceOf(number * 31 + k) > share) continue;
    const since = own - (k + chanceOf(number * 37 + k)) * every;
    level += blink(since, up, down) * (0.5 + 0.5 * chanceOf(number * 43 + k));
    if (chanceOf(number * 41 + k) < 0.3) level += 0.7 * blink(since - 0.1, up, down);
  }
  return level;
}

/** The beats counted so far, at settings.bpm beats a minute, or 110. */
export const beatAt = (time, settings) => time * (settings.bpm ?? 110) / 60;
/** The strokes of a steady beat; the last one still fading as the next comes up. */
export function pulse(beats, fall) {
  const since = beats - Math.floor(beats);
  return Math.max(hit(since, fall), hit(since + 1, fall));
}
