/* What the effect on the screen moves to, if it moves to sound: the microphone of this page
 * while that listens (panels/music/listening.js), or else what the real tree hears, so that both
 * show the same. If there is neither, the effect has its made-up rhythm by itself.
 *
 * What the tree hears is only asked for while somebody sees it: not in another tab, nor while
 * the picture is scrolled away or shows something else than the real tree.
 */
import { find } from '../../effects/engine/catalogue/catalogue.js';
import { openContinuousSound } from '../../effects/engine/hearing/continuous-sound.js';
import { openLateness } from '../../shared/lateness.js';

const seconds = () => performance.now() / 1000;

/** Whether a show moves to sound; null is dark. */
export const isToSound = id => id !== null && !!find(id)?.effect.sound;

export function openSound({ view, realTree, current, screenOwner, news, redraw }) {
  let microphone = null; // of this page: { watchSound }, for the meter on the picture
  let watching = null; // { connection, stop }
  const line = openContinuousSound();

  /** Shows what somebody hears, its times `late_s` later on the clock of this page. Returns that. */
  function hear(from, pieces, late_s, how) {
    const here = pieces.map(piece => line(from, piece, late_s, how));
    view.hear(here);
    return here;
  }
  function watch(connection) {
    const lateness = openLateness();
    let told = -Infinity; // each message has some pieces of the one before
    return connection.watchHeard(({ pieces, made_s }) => {
      if (!pieces.length) return view.hear(null);
      const late_s = lateness(made_s, seconds());
      hear(connection, pieces.filter(({ at }) => at > told), late_s, { isOneLine: true });
      told = pieces.at(-1).at;
    });
  }
  function isWanted() {
    const { connection, state, going } = realTree;
    const isSeen = !document.hidden && view.isInSight && !microphone && !screenOwner.guest;
    const isThere = !going && realTree.plays() && !!connection.watchHeard && !!state?.microphone?.by;
    return isSeen && isThere && current.isInStep() && isToSound(current.show.id);
  }
  function follow() {
    const isOn = isWanted();
    if (watching && (!isOn || watching.connection !== realTree.connection)) {
      watching.stop();
      watching = null;
    }
    if (!isOn || watching) return;
    const { connection } = realTree;
    watching = { connection, stop: watch(connection) };
  }
  realTree.listen(follow);
  news.listen(follow);
  document.addEventListener('visibilitychange', follow);
  view.watchSight?.(follow);

  return {
    follow,
    get microphone() {
      return microphone;
    },
    /** The microphone of this page listens from now on, or with null not any more. */
    listenWith(next) {
      microphone = next;
      if (!next) view.hear(null);
      follow();
      redraw();
    },
    /** The next pieces it hears (effects/engine/hearing/sound.js). `late_s` is how much later than in them it is on the
     * clock of this page. Returns them by that clock. */
    hear: (pieces, late_s) => hear(microphone, pieces, late_s),
    /** Whether the real tree is to move to it, too. */
    isForTree() {
      const { connection, going } = realTree;
      return !going && realTree.plays() && !!connection.sendSound && current.isInStep() && isToSound(current.show.id);
    },
    /** Tells the real tree, resolves to who it follows (server/inputs/tree-sound.js). */
    send: body => realTree.connection.sendSound(body),
  };
}
