/* When things happen. Nothing is remembered from one picture to the next: what
 * began a moment ago is worked out again from the time, and chance comes from
 * the number of the event, so every string and every browser sees the same.
 */
import { clamp } from '../../../shared/math/math.js';
import { blink, hit } from '../../../shared/math/curves.js';
import { Random, chanceOf, noise, seedOf } from '../../../shared/math/random.js';
import { ZTOP, onSurface, somewhere } from './tree.js';

/** Something that begins again and again, every `lasts` seconds: which `round`
 * it is in, its `age` in seconds since that began, and the `share` of it that is over, 0 to 1.
 * `shift` puts it so many seconds ahead. */
export function cycle(time, lasts, shift = 0) {
  const turns = (time + shift) / lasts, round = Math.floor(turns);
  return { round, age: time + shift - round * lasts, share: turns - round };
}
// ------------------------------------------------------------- what is wrong in a call
/** An error in our own words: the page says it in its language (shared/locales/LANGUAGE/own.js). */
const refusal = (reason, values) => Object.assign(new Error(`${reason}: ${values.given}`), { known: { reason, values } });
/** A misspelt name would do nothing without a word, so it is refused. */
function checkNames(helper, events, names) {
  const isObject = typeof events === 'object' && events !== null;
  const unknown = isObject ? Object.keys(events).find(name => !names.includes(name)) : String(events);
  if (unknown !== undefined) throw refusal('unknown_name', { helper, given: unknown, names: `{ ${names.join(', ')} }` });
}
function checkTimes(helper, every, lasts) {
  const refuse = (name, value) => refusal('no_time', { helper, name, given: String(value) });
  if (!(every > 0 && every < Infinity)) throw refuse('every', every);
  if (!(lasts >= 0 && lasts < Infinity)) throw refuse('lasts', lasts);                 // 0: there is nothing to see
}
/** `every` and `lasts` of some events, with their usual values where they are left out. */
function timesOf(helper, wanted) {
  const { every, lasts } = { every: 5, lasts: wanted.every ?? 5, ...wanted };
  checkTimes(helper, every, lasts);
  return { every: notTooOften(every, lasts), lasts };
}
/** More at a time than anybody can see would only take all the memory. */
const MOST_AT_ONCE = 2000;
const notTooOften = (every, lasts) => Math.max(every, lasts / MOST_AT_ONCE);

// --------------------------------------------------------------------- what is there now
/** Events: about every `every` seconds something begins and lasts `lasts`. Those that are there now, the
 * oldest first: { number, age, chance }. `age` is in seconds since it began, and `chance` its own Random,
 * for all else that is its own:
 *   for (const { age, chance } of recent(time, { every: 5, lasts: 3, seed: settings.seed }))
 * They do not tick: each is up to `late` times `every` late; with 0 they come evenly. Another kind of events in
 * the same effect needs another seed, far from the first (seed * 100), or the two would do the same.
 * Those from before the start are there, too, so an effect does not begin empty. */
export function recent(time, wanted) {
  checkNames('recent', wanted, ['every', 'lasts', 'seed', 'late']);
  const { seed = 1, late = 0.8 } = wanted, { every, lasts } = timesOf('recent', wanted), events = [];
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
  checkTimes('trail', every, lasts);
  const pause = notTooOften(every, lasts), grains = [];
  for (let number = Math.max(0, Math.ceil((time - lasts) / pause)); number * pause < time; number++) {
    grains.push({ number, born: number * pause, age: time - number * pause });
  }
  return grains;
}
/** Gusts, waves, touches: at irregular moments, sometimes twice in quick succession, something begins at a point
 * of the tree. Those that are there now, each { number, age, angle, point, size }: a whole number of its
 * own, the seconds since it began, where, and 1 or a little less. */
export function happenings(time, wanted) {
  checkNames('happenings', wanted, ['every', 'lasts', 'seed']);
  const { seed = 1 } = wanted, { every, lasts } = timesOf('happenings', wanted), events = [];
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
