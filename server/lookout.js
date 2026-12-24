/* While nothing may flash: looks at the pictures of what plays on one tree, some
 * seconds before the lights show them, for as long as it plays.
 *
 * A check (flashing.js) sees the first half a minute of a show. One that flashes
 * later passes it, and so does one whose settings are changed in the middle. Here
 * the same pictures are drawn that the players will draw: an effect depends on
 * nothing but the time, its settings and the tree. So what would flash is off again
 * before anybody has seen it. The players could not do that: they draw a picture
 * when it is due, and none of them sees the whole tree.
 *
 * It looks at the shows themselves, not at how one fades into another, nor at lights
 * that are switched on: those are slow by themselves (player/mixer.js).
 *
 * It costs as much as playing on one more string that is as long as all of them.
 */
import { setTimeout as sleep } from 'node:timers/promises';
import { now } from '../shared/node/clock.js';
import { log } from '../shared/node/log.js';
import { openRun } from '../player/run.js';
import { placesOf } from '../effects/engine/draw.js';
import { flashWatcher, picturesFlash } from '../effects/engine/flashing.js';
import { same } from '../effects/engine/catalogue/settings.js';
import { usable } from './flash-check.js';

const FPS = 30;
const AHEAD_S = 8;
/** So many pictures at a time, half a second. */
const STEP = 15;
const LOOK_MS = 250;
/** After every bit of work, so that nothing else has to wait. */
const REST_MS = 4;
/** After a mistake in the effect, until it is looked at again. */
const AGAIN_S = 2;

/**
 * show              what is on the tree (show.js)
 * layout()          as for the players: the same object for as long as it is the same layout
 * mayFlash()        whether anything may flash: then there is nothing to be looked at
 * isMeasuring(id)   whether a show is a pattern for measuring
 * onFlash({ id, params })   this will flash in some seconds, with these changes to its settings
 * open              instead of openRun, for the tests
 */
export function openLookout({ show, layout, mayFlash, isMeasuring, onFlash, open = openRun }) {
  /** What is looked at: { seen: { id, params }, effect, code, params, start, layout }, null if there is no need. */
  let subject = null;
  let drawn = null;              // what draws it: { effect, code, layout, run }
  let isLooking = false;
  let isClosed = false;

  function subjectNow() {
    const { id, params } = show.asSeen();
    if (id === null || mayFlash() || isMeasuring(id)) return null;
    const { effect, code, params: settings, start } = show.forPlayers();
    return { seen: { id, params }, effect, code, params: settings, start, layout: layout() };
  }
  /** Whether the pictures are the same. */
  function isSame(a, b) {
    return a?.start === b?.start && isDrawnAlike(a, b) && same(a?.params, b?.params);
  }
  function isDrawnAlike(a, b) {
    return a?.effect === b?.effect && a?.code?.version === b?.code?.version && a?.layout === b?.layout;
  }

  function runFor({ effect, code, layout: its }) {
    if (drawn && !drawn.run.closed && isDrawnAlike(drawn, { effect, code, layout: its })) return drawn.run;
    putAway();
    drawn = { effect, code, layout: its, run: open({ effect, code }, { layout: usable(its), background: true }) };
    return drawn.run;
  }
  function putAway() {
    drawn?.run.close();
    drawn = null;
  }

  /** Looks at one subject until there is another one, or it flashes. */
  async function lookAt(mine) {
    const dueNow = () => Math.floor((now() - mine.start) * FPS);
    let number = Math.max(0, dueNow());
    const watch = flashWatcher(placesOf(usable(mine.layout)));
    while (mine === subject) {
      const due = dueNow();
      // Too slow for this effect, or the computer slept: it goes on with what is due.
      if (number < due) return;
      if (number > due + AHEAD_S * FPS) await sleep(LOOK_MS);
      else {
        const flashes = await picturesFlash(runFor(mine), watch, mine.params, {
          from: number, to: number + STEP, rest: REST_MS,
        });
        if (flashes && mine === subject) {
          subject = null;
          onFlash(mine.seen);
        }
        number += STEP;
      }
    }
  }
  /** The players see the same, and tell the page what is wrong with the effect. */
  async function waitAfter(mistake, mine) {
    if (!mine.hasFailed) log('not looked at for flashing:', mine.seen.id, mistake.message);
    mine.hasFailed = true;
    for (const again = now() + AGAIN_S; mine === subject && now() < again;) await sleep(LOOK_MS);
  }
  async function look() {
    if (isLooking) return;
    isLooking = true;
    while (subject) {
      const mine = subject;
      try {
        await lookAt(mine);
      } catch (e) {
        if (mine === subject) await waitAfter(e, mine);
      }
    }
    putAway();
    isLooking = false;
  }

  return {
    /** Something else may be on now, or on another tree. */
    follow() {
      const next = isClosed ? null : subjectNow();
      if (isSame(subject, next)) {
        // Perhaps under another name: it was just saved as a profile, or that was removed.
        if (subject) subject.seen = next.seen;
        return;
      }
      subject = next;
      // An own effect may hang, and the new show must not wait for its answer.
      if (drawn && !(next && isDrawnAlike(drawn, next))) putAway();
      look();
    },
    close() {
      isClosed = true;
      subject = null;
      putAway();
    },
  };
}
