/* The watch over the lights of one string: asks them how they are, again and again,
 * one question after the other (string-lights.js). Between two questions nothing
 * is using the lights: only then other ones can take their place.
 */
import { LIT_UP_S, RESULT } from './string-lights.js';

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
      if (result === RESULT.BEGUN) return LIT_UP_S;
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
  let next = null;                       // other lights are to take the place of these, see changeTo()
  let isLeaving = false;                 // nobody wants this string any more
  let staysOurs = false;                 // but its lights: another string of ours has them now
  let endPause = () => {};
  let isWoken = false;                   // somebody wants them to be asked again, perhaps in the middle of a question
  let ended = null;                      // a promise: nobody asks these lights any more

  const pause = seconds => new Promise(resolve => {
    const timer = setTimeout(resolve, seconds * 1000);
    endPause = () => {
      clearTimeout(timer);
      resolve();
    };
  });
  /** Before other lights take the place of these: a player that was killed or hangs cannot give them back,
   * so it is done here. Meanwhile something else may be wanted: then they stay. */
  async function giveBackForPlayer() {
    await player.endIfHung();
    await lights.giveBack(() => !!next?.release);
  }
  /** First the lights of now are let go, and only then the next ones are waited for. So two strings that swap their
   * lights never wait for each other. */
  async function changeOver() {
    const { entry, release, letGo, areFree, done } = next;
    if (!lights.areThese(entry)) {
      if (!release) await lights.letGo();
      else if (!player.isHearing()) await giveBackForPlayer();
      letGo();
      await areFree;
    }
    if (isOver()) return;
    next = null;
    lights.become(entry, release);
    letGo();
    done();
  }
  /** One question. Whatever goes wrong with it is only trouble. */
  async function ask() {
    const wasAway = lights.isAway();
    isWoken = false;
    let result = RESULT.TROUBLE;
    try {
      beforeEach();
      result = await lights.ask();
    } catch (e) {
      say('check failed:', e.message);
    }
    // Long pauses are for lights that are away, not for ones that just came back.
    const isTrouble = [RESULT.TROUBLE, RESULT.BEGUN].includes(result);
    if (!isTrouble || (wasAway && !lights.isAway())) pauses.startOver();
    return result;
  }
  const isOver = () => isLeaving || isClosing();
  async function watch() {
    while (!isOver()) {
      if (next) {
        await changeOver();
        pauses.startOver();
        if (isOver()) break;
      }
      const result = await ask();
      if (!isOver() && !next && !isWoken) await pause(pauses.after(result));
    }
    await player.end();
    // The same at the end.
    if (!player.hasSaidGoodbye()) await lights.giveBack(() => !staysOurs);
    lights.close();
    next?.letGo();
    next?.done();
  }

  return {
    /** `areFree`: a promise, nobody else has these lights any more. */
    begin(areFree) {
      ended = areFree ? areFree.then(watch) : watch();
    },
    ended: () => ended,
    /** The entry to be saved: what was just set up, not the lights it is taking the place of. */
    entryToKeep: () => next?.entry ?? lights.entry(),
    /** Other lights, or another name. `release`: the ones before are given back. `areFree`: a promise,
     * nobody else has the new ones any more. `letGo()` is called when nobody here has the ones before any more.
     * Resolves when it is done. */
    changeTo(entry, { release, areFree, letGo }) {
      return new Promise(done => {
        next = { entry, release, areFree, letGo, done };
        endPause();
      });
    },
    /** Nobody wants this string any more. `isTaken`: another string of ours has its lights now. Resolves when
     * they were given back, or its player has ended. */
    leave(isTaken) {
      isLeaving = true;
      staysOurs = isTaken;
      player.retire();
      endPause();
      return ended;
    },
    wake() {
      isWoken = true;
      endPause();
    },
  };
}
