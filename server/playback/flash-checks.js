/* When nothing may flash: which shows do? Finding that out is called a check. It
 * looks at the pictures of half a minute, or of a whole made-up song, so it takes a while.
 *
 * Our own effects were checked on our own tree and carry a mark (tools/record.js).
 * On a tree of another shape they are checked again, once, because on few LEDs
 * more of them flash: that is openFlashChecks, one for each tree. Profiles and recipes
 * are checked when they are saved, and what somebody is just tuning before it
 * goes on the tree: that is openOwnFlashChecks (shared/own-flash-checks.js), one for the
 * home. What flashes on any of its trees counts as flashing.
 *
 * A check sees no more than that. What flashes later is found while it plays, some
 * seconds before the lights show it: that is the player's (player/drawing/flash-monitor.js).
 *
 * Who asks whom: here it is decided what has to be checked, and the answers go to
 * the catalogue, by which flash-filter.js goes. One check on one tree is made by the
 * player, and effects/engine/flashing.js is the rule: it looks at pictures.
 *
 * check(id, params, { seconds, rest_ms }) resolves to whether an effect flashes
 * with these settings. The longer it rests between two bits of work, the less
 * anything else notices.
 */
import { createHash } from 'node:crypto';
import { log } from '../../shared/node/log.js';
import { openBackground } from '../../shared/own-flash-checks.js';
import { openSaveWithRetry } from '../storage/save-with-retry.js';

const SECONDS = 30;
/** When nobody is waiting for the answer. */
const REST_MS = 24;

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
export function openFlashChecks({ store, version, shows, check, onMarks, onNewTree, again_ms }) {
  let marks = { tree: null, version, done: [], flashing: [] };       // `tree` is a hash of the layout, null for our own
  let round = 0;                 // another one with every layout: what was begun before does not count
  let isClosed = false;
  const isUnchecked = id => marks.tree !== null && !marks.done.includes(id);
  /** One nobody has checked on this tree. On our own tree all marks are known. */
  function next(isLeftOut) {
    const isNext = ({ id, name, effect }) => !name && !effect.flashes && isUnchecked(id) && !isLeftOut(id);
    const show = shows().find(isNext);
    return show && { id: show.id, key: show.id };
  }

  /** In a new home on our own tree there is nothing to forget, and nothing to be written. */
  const hasBeenUsed = () => ['flashing', 'profiles', 'recipes'].some(store.has);
  const notes = openSaveWithRetry(() => store.write('flashing', marks)), keep = notes.tryIt;

  async function checkOne({ id }) {
    const mine = round;
    const flashes = await check(id, {}, { seconds: SECONDS, rest_ms: REST_MS });
    if (mine !== round || isClosed) return;
    marks.done.push(id);
    if (flashes) mark(id);
  }
  function mark(id) {
    marks.flashing.push(id);
    log('flashes on this tree:', id);
    onMarks({ flashing: marks.flashing, isUnchecked });
  }
  /** Written once, at the end: a memory card does not like many writes. */
  function done() {
    if (marks.tree) keep();
  }
  const background = openBackground({ next, check: checkOne, done, log, again_ms });

  return {
    /** The tree has another layout: null is ours, where everything has its mark already.
     * Resolves when everything is checked on it. */
    useLayout(layout) {
      const tree = layout && hashOf(layout.strings), kept = store.read('flashing');
      const isKnown = kept.tree === tree && kept.version === version;
      const { done: checked = [], flashing = [] } = isKnown ? kept : {};
      round++;
      marks = { tree, version, done: [...checked], flashing: [...flashing] };
      if (!isKnown && (tree || hasBeenUsed())) {
        onNewTree();
        keep();
      }
      onMarks({ flashing: marks.flashing, isUnchecked });
      return next(() => false) ? background.run() : Promise.resolve();
    },
    /** One of ours that seemed harmless flashes on this tree all the same. */
    flashesAfterAll(id) {
      if (marks.flashing.includes(id)) return;
      if (!marks.done.includes(id)) marks.done.push(id);
      mark(id);
      keep();
    },
    close() {
      isClosed = true;
      background.close();
      notes.close();
    },
  };
}
