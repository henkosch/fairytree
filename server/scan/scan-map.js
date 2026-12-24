/* What the solver made of the videos: where the LEDs are, and how sure that is.
 *
 * A tree and its mirror image look nearly the same in videos (server/scan/worker/solve.js). If
 * both fit, both are kept, and the map is the one that goes round as somebody
 * said, here or when setting up the lights. That can be corrected at any time.
 *
 * scans/map.json holds what solve() returned, with
 *   of      the ids of the videos it is made of
 *   told    the direction somebody had said by then
 */
import { whereNext } from './scan-advice.js';
import { tryWrite } from '../storage/store.js';

export const isSame = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** Which videos these are, as a text that can be compared. */
export const idsOf = videos => videos.map(video => video.id).join(' ');

/** Whether somebody said which way the wire goes round: true is clockwise, and false an answer, too. */
const isSaid = clockwise => typeof clockwise === 'boolean';

/** Whether it may as well be its mirror image: 'ask', or 'told' if somebody said which one it is. */
function mirrorOf({ other, told }) {
  if (!other) return null;
  return isSaid(told) ? 'told' : 'ask';
}

/** `store` is that of the tree. */
export function openMap(store) {
  const kept = store.has('scans/list') ? store.read('scans/map') : null;
  let map = kept?.layout ? kept : null;
  let lastTold = map?.told ?? null;      // the direction, for as long as there is no layout to keep it with
  const save = () => tryWrite(store, 'scans/map', map ?? {});
  const inUse = () => store.read('layout');

  /** Which way the wire goes round, null if nobody said it. It is kept with the layout,
   * whether it was said here or when setting up the lights: the last word counts. */
  const direction = () => inUse()?.wound?.clockwise ?? lastTold;
  /** The map. If it may as well be its mirror image: the one that goes round as somebody said by now. */
  function asTold() {
    const clockwise = direction();
    if (!map?.other || !isSaid(clockwise) || clockwise === map.told) return map;
    const { other, of, told, ...one } = map, isRight = one.clockwise === clockwise;
    return { ...(isRight ? one : other), other: isRight ? other : one, of, told: clockwise };
  }
  /** Keeps it that way round. */
  function turnAsTold() {
    const turned = asTold();
    if (turned === map) return;
    map = turned;
    save();
  }

  return {
    direction, turnAsTold, save,
    /** The whole of it, null if there is none. */
    get: asTold,
    /** Whether it is made of just these videos. */
    isOf: videos => map?.of === idsOf(videos),
    /** Whether there is one for strings of these lengths. */
    fits: leds => map !== null && isSame(map.layout.strings.map(string => string.points.length), leds),
    /** The solver made it of these videos, and was told this direction. */
    take(found, videos, told) {
      map = { of: idsOf(videos), ...(isSaid(told) && { told }), ...found };
      save();
      turnAsTold();                      // it may have been said again meanwhile
    },
    /** It is of no use any more, and neither is what was said about it. */
    forget() {
      map = null;
      lastTold = null;
    },
    /** Somebody looked, and says which way it goes. */
    settle(clockwise) {
      const changes = [];
      // The layout to go back to is of the same strings: the mistake would come back with it.
      for (const name of ['layout_before', 'layout']) {
        const layout = store.has(name) ? store.read(name) : null;
        const isMeant = name === 'layout' || isSaid(layout?.wound?.clockwise);
        if (layout && isMeant) changes.push(store.asChange(name, { ...layout, wound: { ...layout.wound, clockwise } }));
      }
      store.writeAll(changes);
      lastTold = clockwise;
      turnAsTold();
    },
    /** A layout with what the owner said about the winding. Where that is the other way
     * round than it turned out, it was a mistake. */
    withWound({ strings }, clockwise) {
      const wound = { ...inUse()?.wound };
      if (isSaid(direction())) wound.clockwise = clockwise;
      return Object.keys(wound).length ? { strings, wound } : { strings };
    },
    /** For the page. `isOld`: a better one is on its way. */
    state(isOld) {
      const now = asTold(), count = isSo => now.seen.filter(isSo).length;
      return {
        id: `${now.of} ${now.clockwise}`,
        old: isOld,
        used: isSame(now.layout.strings, inUse()?.strings),
        poor: !!now.poor,
        mirror: mirrorOf(now),
        well: count(directions => directions > 1),
        once: count(directions => directions === 1),
        guessed: count(directions => directions === 0),
        turns: now.turns,
        clockwise: now.clockwise,
      };
    },
    /** Where to film from next, to make it better. */
    next() {
      const { sides, layout, seen } = asTold();
      return whereNext(sides, layout, seen);
    },
  };
}
