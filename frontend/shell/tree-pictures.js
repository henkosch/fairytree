/* While the real tree shows pictures that no page could draw, because they follow a
 * microphone or come from another light program, the tree in the picture shows them, too:
 * they lie over the current show, and that goes on below. So both begin and end with a
 * fade, like on the lights.
 *
 * They are only asked for while somebody sees them: not in another tab, not while the
 * picture is scrolled away, stands still or shows something else than the real tree.
 */
const FADE_S = 1; // when they are not wanted any more
const HUSH_S = 1.5; // something was chosen here: what still comes is from before that

/** `isStill()`: the picture stands still or is filmed. */
export function openTreePictures({ view, realTree, news, current, borrowing, isStill }) {
  let watching = null; // { connection, stop }
  let isCovering = false;
  let hushedUntil = 0;

  /** Whether there is something to see, or may be in a moment: a microphone device begins by itself. */
  function mayCover({ music, received, music_device: device }) {
    return music || !!received?.shown || !!device?.on;
  }
  function isWanted() {
    const { connection, state, going } = realTree;
    const isSeen = !document.hidden && view.isInSight && !isStill();
    return isSeen && !going && !!state && !!connection.watchPictures && realTree.plays() && mayCover(state)
      && current.isInStep() && !borrowing.guest;
  }
  function uncover(how) {
    if (isCovering) view.uncover(how);
    isCovering = false;
  }
  function hear({ bytes, rest_s, fade_s }) {
    if (!bytes) uncover({ rest_s, fade_s });
    else if (performance.now() > hushedUntil) isCovering = view.cover(bytes);
  }
  function follow() {
    const isOn = isWanted();
    if (watching && (!isOn || watching.connection !== realTree.connection)) {
      watching.stop();
      watching = null;
      uncover({ rest_s: 0, fade_s: FADE_S });
    }
    if (!isOn || watching) return;
    const { connection } = realTree;
    watching = { connection, stop: connection.watchPictures(hear) };
  }

  realTree.listen(follow);
  news.listen(what => {
    if (what === 'chosen') {
      hushedUntil = performance.now() + 1000 * HUSH_S;
      uncover({ rest_s: 0, fade_s: FADE_S });
    }
    follow();
  });
  document.addEventListener('visibilitychange', follow);
  view.watchSight?.(follow);
  return { follow };
}
