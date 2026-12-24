/* While nothing may flash: looks at the pictures of what plays on one tree, some
 * seconds before the lights show them, for as long as it plays.
 *
 * A check (flash-check.js) sees the first half a minute of a show, or one song. One that flashes
 * later passes it, and so does one whose settings are changed in the middle. Here
 * the same pictures are drawn that the players will draw: an effect depends on
 * nothing but the time, its settings and the tree. So the server hears of what would
 * flash, and takes it off before anybody has seen it. The players could not do that:
 * they draw a picture when it is due, and none of them sees the whole tree.
 *
 * An effect that follows a microphone is not looked at: nobody knows what will be heard, and
 * whoever draws it makes it soft (effects/engine/hearing/calming.js). What it would show to the
 * made-up rhythm is seen by nobody just then.
 *
 * It looks at the shows themselves, not at how one fades into another, nor at lights
 * that are switched on: those are slow by themselves (string/mixer.js).
 *
 * It costs as much as playing on one more string that is as long as all of them.
 */
import { setTimeout as sleep } from 'node:timers/promises';
import { now } from '../../shared/node/clock.js';
import { log } from '../../shared/node/log.js';
import { placesOf } from '../../effects/engine/draw.js';
import { flashWatcher, picturesFlash } from '../../effects/engine/flashing.js';
import { same } from '../../effects/engine/catalogue/settings.js';
import { usable } from './flash-check.js';
import { openEffectRun } from './effect-run.js';

const FPS = 30;
const AHEAD_S = 8;
/** So many pictures at a time, half a second. */
const STEP = 15;
const LOOK_MS = 250;
/** After every bit of work, so that nothing else has to wait. */
const REST_MS = 4;
/** After a mistake in the effect, until it is looked at again. */
const AGAIN_S = 2;

/** `onFlash({ id, params })`: this show will flash in some seconds, with these settings. `isHeard()`: a microphone is
 * followed, and nothing of the made-up rhythm is seen. `open` is there instead of openEffectRun for the tests. */
export function openFlashMonitor({ onFlash, isHeard = () => false, open = openEffectRun }) {
  /** What is looked at: { id, effect, code, params, start, layout }, null if there is no need. */
  let subject = null;
  let drawn = null;              // what draws it: { effect, code, layout, run }
  let isLooking = false;
  let isClosed = false;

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
      if (isHeard()) {
        await sleep(LOOK_MS);
        continue;
      }
      const due = dueNow();
      // Too slow for this effect, or the computer slept: it goes on with what is due.
      if (number < due) return;
      if (number > due + AHEAD_S * FPS) await sleep(LOOK_MS);
      else {
        const flashes = await picturesFlash(runFor(mine), watch, mine.params, {
          from: number, to: number + STEP, rest: REST_MS,
        });
        if (flashes && mine === subject && !isHeard()) {
          subject = null;
          onFlash({ id: mine.id, params: mine.params });
        }
        number += STEP;
      }
    }
  }
  /** The players see the same, and tell the page what is wrong with the effect. */
  async function waitAfter(mistake, mine) {
    if (!mine.hasFailed) log('not looked at for flashing:', mine.id, mistake.message);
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
    /** What is on now, as the players get it, and on which tree: `layout` is the same object for as long as it is the
     * same layout. Where anything may flash there is nothing to be looked at. */
    follow({ id, effect, code, params, start, mayFlash }, layout) {
      const isLeft = isClosed || id === null || mayFlash, next = isLeft ? null : { id, effect, code, params, start, layout };
      if (isSame(subject, next)) {
        // Perhaps under another name: it was just saved as a profile, or that was removed.
        if (subject) subject.id = id;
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
