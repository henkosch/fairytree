/* What somebody can choose on one tree, by hand on a page. Three things have to
 * agree about it, so nobody asks them directly:
 *
 *   program   goes on with it, and knows what comes after it (program.js)
 *   live      what a browser is trying on the tree makes way (live.js), and so do the
 *             pictures of another program (received.js), and the music (music-mode.js)
 *   moments   so does an effect that is only there for a moment (moment.js). It goes last: what was chosen is there
 *             by then, and what was on before is not seen in between
 *   choices   it may take a moment until it is known whether a show flashes. What was
 *             chosen in the meantime, on whichever phone, must not be undone by it
 */
import { openHeldBack } from '../effects/engine/catalogue/held-back.js';

/**
 * show, program, live, received, music, moments      the parts of the tree
 * find                       the catalogue's
 * wouldFlash(show, params)   whether a show flashes on any tree of the home
 */
export function openChoosing({ show, program, live, received, music, moments, find, wouldFlash }) {
  let choices = 0;                       // counts them: the latest one wins
  let asked = 0;                         // counts the moments that were asked for, the same way
  const heldBack = openHeldBack({ show, find, wouldFlash, replace: program.replace });

  function makeWay() {
    live.end('chosen');
    received.makeWay();
    music.makeWay();
  }
  /** Puts a show on, null for lights off. `from`: in step with other trees, which began with it then.
   * `goOn`: only a step back in what was on, so a group that takes turns goes on after it. */
  function put(id, params, { from, goOn, upTo } = {}) {
    makeWay();
    program.pick(id, params, { from, goOn });
    if (id === null) moments.end();
    else moments.makeWay(upTo);
  }

  return {
    /** Somebody chose a show. It counts from now on; it is put on when it is known that it may be:
     * then, if it still is the latest choice. */
    chooseShow() {
      const mine = ++choices, upTo = moments.latest();
      return {
        isLatest: () => mine === choices,
        // A moment that has begun since then was asked for later. It goes on, and this is what comes after it.
        put: (id, params, how) => put(id, params, { ...how, upTo }),
      };
    },
    /** Somebody wants something for a moment. The same as with a show, but it is no choice of what is on: one that is
     * just being checked comes after it, and one that was made meanwhile wins. */
    chooseMoment() {
      const mine = ++asked, before = choices;
      return { isLatest: () => mine === asked && before === choices, begin: moments.begin };
    },
    /** Back from it now. */
    endMoments() {
      asked++;
      moments.end();
    },
    /** Lights on brings back what was on, in step with `from` if it is given. */
    switchLights(on, { from } = {}) {
      choices++;
      live.end(on ? 'chosen' : 'lights');
      // On: what is there for a moment goes on, and they stay on after it.
      if (on) program.switchOn({ from });
      else {
        program.switchOff();
        moments.end();
      }
    },
    /** A group takes turns, or not any more. Then what is on stays, also what a browser is trying. `lightsOn`: it
     * switches on lights that are off. */
    rotate(on, group, { lightsOn = false } = {}) {
      // Whoever chooses it while something is seen for a moment wants to see it, too.
      program.setRotation(on, group, on ? makeWay : undefined, { lightsOn: lightsOn || moments.isCovering() });
      choices++;
      if (on) moments.makeWay();
    },
    /** The next one of the group that takes turns. */
    next() {
      choices++;
      makeWay();
      program.next();
      moments.makeWay();
    },
    /** Back to the timetable. */
    followTimetable() {
      choices++;
      makeWay();
      program.follow();
      moments.end();
    },
    /** Changes the timetable (see openProgram). False if they make no sense. */
    setTimetable(changes) {
      const makeSense = program.setTimetable(changes);
      choices++;
      return makeSense;
    },
    setBrightness(percent) {
      program.setBrightness(percent);
      moments.dimmed();
    },
    /** If what is on is held back, because nothing may flash, it is found out whether it does. */
    checkHeldBack: heldBack.check,
    close() {
      choices++;                           // what is still being measured is not put on any more
      heldBack.close();
    },
  };
}
