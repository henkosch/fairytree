/* Who decides whether a show may be played when nothing may flash. Effects are
 * measured by us (tools/flashing.js), profiles when they are saved, and what
 * somebody is just tuning before it goes on the tree.
 */
import { flashes, isMeasuring } from '../player/effects.js';
import { log } from './log.js';

const SECONDS = 30, SECONDS_TUNING = 15;

/** `own` are the effects somebody wrote: they are measured in a process of their own. */
export function openFlashing(book, own) {
  const measured = (id, params, seconds) => (own.has(id) ? own.measure(id, params) : flashes(id, params, seconds));
  let busy = null, lately = {};
  return {
    /** Measures the profiles and recipes nobody has measured yet, one after the other. */
    measure() {
      return busy ??= (async () => {
        for (let next; (next = book.unmeasured());) {
          const { entry, effect, params } = next;
          let result = false;
          try { result = await measured(effect, params, SECONDS); } catch (e) { log('not measured:', entry.id, e.message); result = true; }
          book.measured(entry, result);
        }
      })().catch(e => log('not measured:', e.message)).finally(() => { busy = null; });
    },
    /** Resolves to whether `show` (from the catalogue) flashes, tuned with `params`. */
    async of(show, params) {
      if (isMeasuring(show.id)) return false;
      if (show.flashes || !Object.keys(params).length) return show.flashes;
      const { effect } = show, settings = { ...show.params, ...params }, key = effect.id + JSON.stringify(settings);
      // A slider asks for the same again and again.
      if (lately.key !== key) lately = { key, answer: measured(effect.id, settings, SECONDS_TUNING) };
      return lately.answer;
    },
  };
}
