/* The watch over the lights of one string: asks them how they are, again and again,
 * one question after the other (string-lights.js). Between two questions nothing
 * is using the lights: only then other ones can take their place.
 */
import { RESULT } from './string-lights.js';

/** The pauses between the questions, in seconds. They grow while something is wrong. */
function openPauses(pace) {
  let next = pace.retry;
  return {
    startOver() {
      next = pace.retry;
    },
    after(result) {
      if (result === RESULT.WELL) return pace.check;
      // At its new address it is asked at once.
      if (result === RESULT.MOVED) return 0;
      const wait = next;
      if (result === RESULT.TROUBLE) next = Math.min(pace.longest, wait * 2);
      return wait;
    },
  };
}

/**
 * lights       of the string (string-lights.js)
 * player       plays on them (player-process.js); it ends when the string is not wanted any more
 * say          writes into the log
 * beforeEach() is called before every question
 * isClosing()  whether everything ends
 */
export function openWatch({ lights, player, pace, say, beforeEach, isClosing }) {
  const pauses = openPauses(pace);
  let next = null;                       // other lights are to take the place of these: { entry, release, done }
  let isLeaving = false;                 // nobody wants this string any more
  let endPause = () => {};
  let ended = null;                      // a promise: nobody asks these lights any more

  const pause = seconds => new Promise(resolve => {
    const timer = setTimeout(resolve, seconds * 1000);
    endPause = () => {
      clearTimeout(timer);
      resolve();
    };
  });
  function changeOver() {
    const { entry, release, done } = next;
    next = null;
    lights.become(entry, release);
    done();
  }
  /** One question. Whatever goes wrong with it is only trouble. */
  async function ask() {
    const wasAway = lights.isAway();
    let result = RESULT.TROUBLE;
    try {
      beforeEach();
      result = await lights.ask();
    } catch (e) {
      say('check failed:', e.message);
    }
    // Long pauses are for lights that are away, not for ones that just came back.
    if (result !== RESULT.TROUBLE || (wasAway && !lights.isAway())) pauses.startOver();
    return result;
  }
  const isOver = () => isLeaving || isClosing();
  async function watch() {
    while (!isOver()) {
      if (next) {
        changeOver();
        pauses.startOver();
      }
      const result = await ask();
      if (!isOver() && !next) await pause(pauses.after(result));
    }
    if (isLeaving) await player.end();
    lights.close();
    next?.done();
  }

  return {
    begin() {
      ended = watch();
    },
    ended: () => ended,
    /** The entry to be saved: what was just set up, not the lights it is taking the place of. */
    entryToKeep: () => next?.entry ?? lights.entry(),
    /** Other lights, or another name. `release`: the ones before get their own mode back. Resolves when it is done. */
    changeTo(entry, release) {
      return new Promise(done => {
        next?.done();
        next = { entry, release, done };
        endPause();
      });
    },
    /** Nobody wants this string any more. Resolves when its player has given the lights back. */
    leave() {
      isLeaving = true;
      player.retire();
      endPause();
      return ended;
    },
    wake: () => endPause(),
  };
}
