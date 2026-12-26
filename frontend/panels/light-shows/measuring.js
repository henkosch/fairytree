/* Hears how late and how loud the loudspeakers are: every device that plays the music beeps when it is its turn, and the
 * microphone of this one listens. How long the sound takes from the microphone to the page nobody knows, but it is the same for all of
 * them. So the quickest one counts as in time, and the others are so much later than that.
 *
 * The louder ones are turned down until they are as loud as the quietest, where the microphone is. This device itself is
 * left out of that: it is right beside its own microphone, not where people hear it.
 */
import { openMicrophone } from '../music/microphone.js';
import { agreed, findBeep } from './beeps.js';

/** The sound may reach the page a little before we think that it should: its clock is only guessed. */
const BEFORE_S = 0.1;
const AFTER_S = 0.5;                     // until the last of it has reached the page

/** What the microphone gives, one piece after the other. Returns { hear(samples), part(from_s, to_s) }, both on the
 * clock of the page. */
export function openRecording(rate, clock = () => performance.now() / 1000) {
  const pieces = [];                     // { at, samples }, at: how many came before
  let count = 0;
  let first_s = Infinity;                // when the very first sample came, by the piece that came quickest
  return {
    hear(samples) {
      pieces.push({ at: count, samples });
      count += samples.length;
      first_s = Math.min(first_s, clock() - count / rate);
    },
    part(from_s, to_s) {
      const from = Math.max(0, Math.round((from_s - first_s) * rate));
      const to = Math.min(count, Math.round((to_s - first_s) * rate));
      const part = new Float32Array(Math.max(0, to - from));
      for (const { at, samples } of pieces) {
        const start = Math.max(0, from - at), end = Math.min(samples.length, to - at);
        if (start < end) part.set(samples.subarray(start, end), at + start - from);
      }
      return { samples: part, from_s: first_s + from / rate };
    },
  };
}

/** Nothing is turned down to less than this, or one weak telephone would silence the hi-fi. */
const LEAST = 0.25;

/** What was recorded, and who beeped when, `starts_s` on the clock of the page: { found: [{ id, delay_s, volume }],
 * unheard: [id] }. `own` is the id of this device, which gets no volume. */
export function resultOf({ recording, rate, starts_s, turn_s, order, own = '' }) {
  const ids = [...new Set(order)];
  const beeps = order.map((_, turn) => {
    const due_s = starts_s + turn * turn_s;
    const { samples, from_s } = recording.part(due_s - BEFORE_S, due_s + turn_s - BEFORE_S);
    const found = findBeep(samples, rate);
    return found && { late_s: from_s + found.at_s - due_s, loudness: found.loudness };
  });
  const all = ids.map(id => ({ id, ...agreed(beeps.filter((_, turn) => order[turn] === id)) }));
  const heard = all.filter(({ late_s = null }) => late_s !== null), others = heard.filter(({ id }) => id !== own);
  const quickest = Math.min(...heard.map(({ late_s }) => late_s));
  const quietest = Math.min(...others.map(({ loudness }) => loudness));
  return {
    found: heard.map(({ id, late_s, loudness }) => ({
      id,
      delay_s: Math.round(1000 * (late_s - quickest)) / 1000,
      ...(id !== own && { volume: Math.round(100 * Math.max(LEAST, quietest / loudness)) / 100 }),
    })),
    unheard: all.filter(one => !heard.includes(one)).map(({ id }) => id),
  };
}

const until = (moment_s, signal) => new Promise((resolve, reject) => {
  if (signal.aborted) reject(signal.reason);
  const timer = setTimeout(resolve, 1000 * moment_s - performance.now());
  signal.addEventListener('abort', () => {
    clearTimeout(timer);
    reject(signal.reason);
  }, { once: true });
});
/** Asks for the microphone and has them beep. `letThemBeep()` resolves to who beeps when, `ahead_s()` is what the clock of
 * the server is ahead of ours. Resolves as resultOf does, or is an error with `why`, as from the microphone. */
export async function measureThem({ own, microphone, letThemBeep, ahead_s, signal }) {
  const ending = new AbortController();
  signal.throwIfAborted();
  signal.addEventListener('abort', () => ending.abort(signal.reason), { once: true });
  let recording = null, rate = 0;
  try {
    await openMicrophone({
      wanted: microphone,
      start(its) {
        rate = its;
        recording = openRecording(rate);
        return recording.hear;
      },
      lost: () => ending.abort(Object.assign(new Error('the microphone is gone'), { why: 'failed' })),
      signal: ending.signal,
    });
    const { starts_s, turn_s, order } = await letThemBeep();
    await until(starts_s + turn_s * order.length - ahead_s() + AFTER_S, ending.signal);
    return resultOf({ own, recording, rate, starts_s: starts_s - ahead_s(), turn_s, order });
  } finally {
    ending.abort();
  }
}
