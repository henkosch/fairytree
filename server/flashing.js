/* Who decides whether a show may be played when nothing may flash.
 *
 * Our own effects are measured on our tree and carry a mark (tools/flashing.js).
 * On a tree of another shape they are measured again, once, because on few LEDs
 * more of them flash: that is openMarks, one for each tree. Profiles and recipes
 * are measured when they are saved, and what somebody is just tuning before it
 * goes on the tree: that is openOwnMeasuring, one for the home. What flashes on
 * any of its trees counts as flashing.
 */
import { createHash } from 'node:crypto';
import { log } from '../common/log.js';

const SECONDS = 30, SECONDS_TUNING = 15;
const REST_MS = 24;              // between two bits of work when nobody is waiting for the answer

/** Runs a job in the background, one at a time: called again while it runs, it only goes on. */
function background(job) {
  let running = null;
  return () => {
    running ??= job().catch(e => log('not measured:', e.message)).finally(() => {
      running = null;
    });
    return running;
  };
}
/** Whether something flashes. What cannot be measured counts as flashing. */
async function measured(id, measure) {
  try {
    return await measure();
  } catch (e) {
    log('not measured:', id, e.message);
    return true;
  }
}

/** Which of our effects flash on one tree.
 *
 * shows()          the catalogue's, of player/effects.js
 * flashes          measures on this tree
 * onMarks(ids)     which of ours flash on it, whenever there is something new
 * onNewTree()      the tree is another one than last time: whatever else was measured on it is no longer true
 */
export function openMarks({ store, shows, flashes, onMarks, onNewTree }) {
  let marks = { tree: null, done: [], flashing: [] };
  let round = 0;                 // another one with every tree: what was begun before does not count
  let closed = false;
  function save() {
    try {
      store.write('flashing', marks);
    } catch (e) {
      log('flashing.json not saved:', e.message);
    }
  }
  /** One nobody has measured on this tree. On our own tree all marks are known. */
  const isOpen = show => !show.name && !show.effect.flashes && !marks.done.includes(show.id);
  const next = () => (marks.tree ? shows().find(isOpen) : undefined);

  const measureAll = background(async () => {
    for (let show = next(); show && !closed; show = next()) {
      const mine = round, { id } = show, result = await measured(id, () => flashes(id, {}, SECONDS, REST_MS));
      if (mine !== round || closed) continue;
      marks.done.push(id);
      if (result) {
        marks.flashing.push(id);
        log('flashes on this tree:', id);
        onMarks(marks.flashing);
      }
    }
    // Once, at the end: a memory card does not like many writes.
    if (marks.tree && !closed) save();
  });

  return {
    /** Another tree is in use: null is ours, where everything has its mark already.
     * Resolves when everything is measured on it. */
    useTree(layout) {
      const tree = layout && hashOf(layout.strings), kept = store.read('flashing');
      const isKnown = (kept.tree ?? null) === tree, { done = [], flashing = [] } = isKnown ? kept : {};
      round++;
      marks = { tree, done: [...done], flashing: [...flashing] };
      if (!isKnown) {
        onNewTree();
        save();
      }
      onMarks(marks.flashing);
      return next() ? measureAll() : Promise.resolve();
    },
    close() {
      closed = true;
    },
  };
}

/** Which shows somebody made or is just tuning flash on any tree of the home.
 *
 * book             the profiles and recipes (web/shared/book.js); it keeps the answers
 * flashesAnywhere  measures on all trees
 * isMeasuring(id)  whether a show is a pattern for measuring: those are not asked
 */
export function openOwnMeasuring({ book, flashesAnywhere, isMeasuring }) {
  let round = 0;                 // another one whenever the trees are others: what was begun before does not count
  let latest = { key: null, answer: null };                  // the settings that were asked about last
  let closed = false;

  const measure = background(async () => {
    for (let own = book.unmeasured(); own && !closed; own = book.unmeasured()) {
      const mine = round, { entry, effect, params } = own;
      const result = await measured(entry.id, () => flashesAnywhere(effect, params, SECONDS));
      if (mine === round && !closed) book.measured(entry, result);
    }
  });

  return {
    /** Measures in the background what nobody has measured yet. */
    measure,
    /** The trees are others now: everything is measured again. */
    forget() {
      round++;
      latest = { key: null, answer: null };
      book.forgetMeasured();
      measure();
    },
    /** Resolves to whether a show (from the catalogue) flashes, tuned with `params`.
     * `tuning`: newer settings may take the place of these; then it is an error with `replaced`. */
    async flashes(show, params, { tuning = false } = {}) {
      if (isMeasuring(show.id)) return false;
      if (show.measured && (show.flashes || !Object.keys(params).length)) return show.flashes;
      const settings = { ...show.params, ...params }, key = show.effect.id + JSON.stringify(settings);
      // A slider asks for the same again and again.
      if (latest.key !== key) {
        latest = { key, answer: flashesAnywhere(show.effect.id, settings, SECONDS_TUNING, 0, tuning) };
      }
      return latest.answer;
    },
    close() {
      closed = true;
    },
  };
}

const hashOf = value => createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16);
