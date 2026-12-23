/* What somebody can choose on one tree, by hand on a page. Three things have to
 * agree about it, so nobody asks them directly:
 *
 *   program   goes on with it, and knows what comes after it (program.js)
 *   live      what a browser is trying on the tree makes way (live.js)
 *   choices   it may take a moment until it is known whether a show flashes. What was
 *             chosen in the meantime, on whichever phone, must not be undone by it
 */
import { same } from '../web/shared/settings.js';

/**
 * show, program, live        the parts of the tree
 * find, isMeasuring          the catalogue's
 * wouldFlash(show, params)   whether a show flashes on any tree of the home
 */
export function openChoosing({ show, program, live, find, isMeasuring, wouldFlash }) {
  let choices = 0;                       // counts them: the latest one wins

  /** Puts a show on, null for lights off. `from`: in step with other trees, which began with it then.
   * `goOn`: only a step back in what was on, so a group that takes turns goes on after it. */
  function put(id, params, { from, goOn } = {}) {
    live.end('chosen');
    program.pick(id, params, { from, goOn });
  }

  return {
    /** Somebody chose a show. It counts from now on; it is put on when it is known that it may be:
     * then, if it still is the latest choice. */
    chooseShow() {
      const mine = ++choices;
      return { isLatest: () => mine === choices, put };
    },
    /** Lights on brings back what was on, in step with `from` if it is given. */
    switchLights(on, { from } = {}) {
      choices++;
      live.end(on ? 'chosen' : 'lights');
      if (on) program.switchOn({ from });
      else program.switchOff();
    },
    /** A group takes turns, or not any more. Then what is on stays, also what a browser is trying. */
    rotate(on, group) {
      choices++;
      if (on) live.end('chosen');
      program.setRotation(on, group);
    },
    /** The next one of the group that takes turns. */
    next() {
      choices++;
      live.end('chosen');
      program.next();
    },
    /** Back to the timetable. */
    followTimetable() {
      choices++;
      live.end('chosen');
      program.follow();
    },
    /** Changes the timetable (see openProgram). False if they make no sense. */
    setTimetable(changes) {
      choices++;
      return program.setTimetable(changes);
    },
    setBrightness: program.setBrightness,
    /** From now on nothing may flash: what does is taken off, as soon as that is known. */
    async calm() {
      live.calm();
      const { id, params } = show.get(), playing = id === null || isMeasuring(id) ? null : find(id);
      if (!playing) return;
      const mustGo = await wouldFlash(playing, params).catch(() => true);
      // By what plays then, not by what was chosen: a choice that was refused meanwhile leaves this one on.
      const now = show.get();
      if (mustGo && now.id === id && same(now.params, params)) program.replace();
    },
  };
}
