/* Who decides whether a show may be played when nothing may flash. Our own
 * effects are measured on our tree and carry a mark (tools/flashing.js). On a
 * tree of another shape they are measured again, once, because on few LEDs more
 * of them flash. Profiles and recipes are measured when they are saved, and what
 * somebody is just tuning before it goes on the tree.
 *
 * A home may have several trees: there is one of these for each. What flashes on
 * any of them counts as flashing.
 */
import { createHash } from 'node:crypto';
import { log } from '../common/log.js';

const SECONDS = 30, SECONDS_TUNING = 15;
const REST_MS = 24;              // between two bits of work when nobody is waiting for the answer

/** `flashes`, `shows` and `isMeasuring` are those of player/effects.js, and `anywhere`
 * measures on all trees of the home, for what they share. `onMarks` is called
 * with the ids of our shows that flash on this tree. */
export function openFlashing({ store, book, flashes, anywhere = flashes, shows, isMeasuring = () => false, onMarks }) {
  let marks = { tree: null, done: [], flashing: [] };
  let busy = null, lately = {}, trees = 0, closed = false;
  const save = () => { try { store.write('flashing', marks); } catch (e) { log('flashing.json not saved:', e.message); } };

  /** One of ours nobody has measured on this tree: only if it is not our own tree. */
  const ours = () => marks.tree && shows().find(s => !s.name && !s.effect.flashes && !marks.done.includes(s.id));
  async function measureAll() {
    while (!closed) {
      const mine = trees, own = book.unmeasured(), one = own ? null : ours();
      if (!own && !one) break;
      let result = false;
      try { result = own ? await anywhere(own.effect, own.params, SECONDS) : await flashes(one.id, {}, SECONDS, REST_MS); }
      catch (e) { log('not measured:', own ? own.entry.id : one.id, e.message); result = true; }
      if (mine !== trees || closed) continue;                  // another tree in the meantime
      if (own) { book.measured(own.entry, result); continue; }
      marks.done.push(one.id);
      if (result) { marks.flashing.push(one.id); log('flashes on this tree:', one.id); onMarks(marks.flashing); }
      if (!ours()) save();                           // once, at the end: a memory card does not like many writes
    }
  }
  return {
    /** Measures what nobody has measured yet, one after the other. */
    measure() { return busy ??= measureAll().catch(e => log('not measured:', e.message)).finally(() => { busy = null; }); },
    /** Another tree is in use: null is ours, where everything has its mark already. */
    useTree(layout) {
      const tree = layout && createHash('sha256').update(JSON.stringify(layout.strings)).digest('hex').slice(0, 16), kept = store.read('flashing');
      trees++; lately = {};
      const known = (kept.tree ?? null) === tree;
      marks = known ? { tree, done: [...kept.done || []], flashing: [...kept.flashing || []] } : { tree, done: [], flashing: [] };
      if (!known) { book.forgetMeasured(); save(); }
      onMarks(marks.flashing);
      return this.measure();
    },
    /** Resolves to whether `show` (from the catalogue) flashes, tuned with `params`.
     * `tuning`: newer settings may take the place of these; then it is an error with `replaced`. */
    async of(show, params, { tuning = false } = {}) {
      if (isMeasuring(show.id)) return false;
      if (show.measured && (show.flashes || !Object.keys(params).length)) return show.flashes;
      const settings = { ...show.params, ...params }, key = show.effect.id + JSON.stringify(settings);
      // A slider asks for the same again and again.
      if (lately.key !== key) lately = { key, answer: anywhere(show.effect.id, settings, SECONDS_TUNING, 0, tuning) };
      return lately.answer;
    },
    /** What was measured for all trees, and is just being measured, was for other ones. */
    forget() { trees++; lately = {}; },
    close() { closed = true; },
  };
}
