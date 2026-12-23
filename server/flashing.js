/* When nothing may flash: which shows do? Finding that out is called a check. It
 * looks at the pictures of half a minute, so it takes a while.
 *
 * Our own effects were checked on our own tree and carry a mark (tools/record.js).
 * On a tree of another shape they are checked again, once, because on few LEDs
 * more of them flash: that is openMarks, one for each tree. Profiles and recipes
 * are checked when they are saved, and what somebody is just tuning before it
 * goes on the tree: that is openOwnChecks, one for the home. What flashes on any
 * of its trees counts as flashing.
 *
 * Who asks whom: here it is decided what has to be checked, and the answers go to
 * the catalogue, by which playable.js goes. One check on one tree is made by
 * flash-check.js, and web/shared/flashing.js is the rule: it looks at pictures.
 *
 * check(id, params, { seconds, rest_ms }) resolves to whether an effect flashes
 * with these settings. The longer it rests between two bits of work, the less
 * anything else notices.
 */
import { createHash } from 'node:crypto';
import { log } from '../common/log.js';
import { tryWrite } from './store.js';

const SECONDS = 30, SECONDS_TUNING = 15;
/** When nobody is waiting for the answer. */
const REST_MS = 24;
/** So many answers about tuned shows are remembered. */
const MOST_KNOWN = 300;

/** Runs a job in the background, one at a time: called again while it runs, it only goes on. */
function background(job) {
  let running = null;
  return () => {
    running ??= job().catch(e => log('not checked for flashing:', e.message)).finally(() => {
      running = null;
    });
    return running;
  };
}
/** What cannot be checked counts as flashing. */
async function orFlashes(id, answer) {
  try {
    return await answer;
  } catch (e) {
    log('not checked for flashing:', id, e.message);
    return true;
  }
}
const hashOf = value => createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16);

/** Which of our effects flash on one tree. They are kept in flashing.json.
 *
 * version        of the program: with another one effects may draw something else
 * shows()        the catalogue's
 * check          on this tree
 * onMarks({ flashing, isUnchecked })   which of ours flash on it, whenever there is something new, and a
 *                function that tells whether that is not known yet of one
 * onNewTree()    the tree or the program is another one than last time: whatever else was checked is no
 *                longer true
 */
export function openMarks({ store, version, shows, check, onMarks, onNewTree }) {
  let marks = { tree: null, version, done: [], flashing: [] };       // `tree` is a hash of the layout, null for our own
  let round = 0;                 // another one with every layout: what was begun before does not count
  let isClosed = false;
  const isOpen = show => !show.name && !show.effect.flashes && !marks.done.includes(show.id);
  /** One nobody has checked on this tree. On our own tree all marks are known. */
  const next = () => (marks.tree ? shows().find(isOpen) : undefined);

  const isUnchecked = id => marks.tree !== null && !marks.done.includes(id);

  /** In a new home on our own tree there is nothing to forget, and nothing to be written. */
  const hasBeenUsed = () => ['flashing', 'profiles', 'recipes'].some(store.has);

  const checkAll = background(async () => {
    for (let show = next(); show && !isClosed; show = next()) {
      const mine = round, { id } = show;
      const flashes = await orFlashes(id, check(id, {}, { seconds: SECONDS, rest_ms: REST_MS }));
      if (mine !== round || isClosed) continue;
      marks.done.push(id);
      if (flashes) {
        marks.flashing.push(id);
        log('flashes on this tree:', id);
        onMarks({ flashing: marks.flashing, isUnchecked });
      }
    }
    // Once, at the end: a memory card does not like many writes.
    if (marks.tree && !isClosed) tryWrite(store, 'flashing', marks);
  });

  return {
    /** The tree has another layout: null is ours, where everything has its mark already.
     * Resolves when everything is checked on it. */
    useLayout(layout) {
      const tree = layout && hashOf(layout.strings), kept = store.read('flashing');
      const isKnown = kept.tree === tree && kept.version === version;
      const { done = [], flashing = [] } = isKnown ? kept : {};
      round++;
      marks = { tree, version, done: [...done], flashing: [...flashing] };
      if (!isKnown && (tree || hasBeenUsed())) {
        onNewTree();
        tryWrite(store, 'flashing', marks);
      }
      onMarks({ flashing: marks.flashing, isUnchecked });
      return next() ? checkAll() : Promise.resolve();
    },
    close() {
      isClosed = true;
    },
  };
}

/** Which shows somebody made or is just tuning flash on any tree of the home.
 *
 * book              the profiles and recipes (web/shared/book.js); it keeps the answers
 * checkEverywhere   on all trees; with `tuning` newer settings may take the place of these
 * isMeasuring(id)   whether a show is a measuring pattern: those are never asked about
 * versionOf(id)     of an effect somebody wrote: with another text it may flash
 */
export function openOwnChecks({ book, checkEverywhere, isMeasuring, versionOf = () => '' }) {
  let round = 0;                 // another one whenever the trees are others: what was begun before does not count
  let latest = { key: null, answer: null };                  // the settings that were asked about last
  const known = new Map();       // an effect with all its settings -> whether it flashes, the oldest first
  let isClosed = false;

  const checkAll = background(async () => {
    for (let own = book.unmeasured(); own && !isClosed; own = book.unmeasured()) {
      const mine = round, { entry, effect, params } = own;
      const flashes = await orFlashes(entry.id, checkEverywhere(effect, params, { seconds: SECONDS }));
      if (mine === round && !isClosed) book.measured(entry, flashes);
    }
  });

  /** An effect with all its settings, as a text. */
  function keyOf({ effect, params }, changes) {
    const settings = { ...effect.defaults, ...params, ...changes };
    return [effect.id, versionOf(effect.id), JSON.stringify(settings)].join(' ');
  }
  /** What the catalogue knows, undefined if that is not enough. */
  function toldByCatalogue(show, changes) {
    if (isMeasuring(show.id)) return false;
    return show.measured && (show.flashes || !Object.keys(changes).length) ? show.flashes : undefined;
  }
  /** A slider asks for the same again and again. */
  function askOnce(show, changes, tuning) {
    const key = keyOf(show, changes);
    if (latest.key !== key) {
      const how = { seconds: SECONDS_TUNING, rest_ms: 0, tuning };
      latest = { key, answer: checkEverywhere(show.effect.id, { ...show.params, ...changes }, how) };
    }
    return latest.answer;
  }
  function remember(key, flashes) {
    known.delete(key);
    known.set(key, flashes);
    if (known.size > MOST_KNOWN) known.delete(known.keys().next().value);
  }

  return {
    /** Checks in the background what nobody has checked yet. */
    checkAll,
    /** The trees are others now: everything is checked again. */
    forget() {
      round++;
      latest = { key: null, answer: null };
      known.clear();
      book.forgetMeasured();
      checkAll();
    },
    /** Resolves to whether a show (from the catalogue) would flash, tuned with `params`.
     * `tuning`: newer settings may take the place of these; then it is an error with `replaced`. */
    async wouldFlash(show, params, { tuning = false } = {}) {
      const told = toldByCatalogue(show, params) ?? known.get(keyOf(show, params));
      if (told !== undefined) return told;
      let answer, asked, key;
      do {
        asked = round;
        key = keyOf(show, params);
        answer = await askOnce(show, params, tuning);
      } while (asked !== round || key !== keyOf(show, params));      // the trees or the effect are others by now
      remember(key, answer);
      return answer;
    },
    /** Whether it is known by now that a show does not flash, tuned with `params`. */
    isCalm: (show, params) => (toldByCatalogue(show, params) ?? known.get(keyOf(show, params))) === false,
    close() {
      isClosed = true;
    },
  };
}
