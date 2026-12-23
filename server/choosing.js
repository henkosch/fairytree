/* What somebody can choose on one tree, by hand on a page. Three parts have to
 * agree about it, so nobody asks them directly:
 *
 *   program   goes on with it, and knows what comes after it (program.js)
 *   live      what a browser is trying on the tree makes way (live.js)
 *   choices   measuring whether a show flashes takes a moment. What was chosen in
 *             the meantime, on whichever phone, must not be undone by it
 */
import { same } from '../web/shared/settings.js';

/**
 * show, program, live   the parts of the tree
 * find, isMeasuring     the catalogue's
 * flashes(show, params) measures on all trees of the home whether a show flashes
 */
export function openChoosing({ show, program, live, find, isMeasuring, flashes }) {
  let choices = 0;

  /** Somebody chose something. Returns a function that tells whether it is still the latest choice. */
  function nextChoice() {
    const mine = ++choices;
    return () => mine === choices;
  }
  /** The same, and what a browser is trying makes way: `why` is what its page hears. */
  function decide(why = 'chosen') {
    nextChoice();
    live.end(why);
  }

  return {
    nextChoice,
    /** Puts a show on, null for lights off. `from`: in step with other trees, which began with it then.
     * `goOn`: only a step back in what was on, so a group that takes turns goes on after it. */
    choose(id, params, { from, goOn } = {}) {
      decide();
      program.pick(id, params, { from, goOn });
    },
    /** Lights on brings back what was on, in step with `from` if it is given. */
    switchLights(on, { from } = {}) {
      decide(on ? 'chosen' : 'lights');
      if (on) program.switchOn({ from });
      else program.switchOff();
    },
    /** A group takes turns, or not any more. Then what is on stays, also what a browser is trying. */
    rotate(on, group) {
      if (on) decide();
      else nextChoice();
      program.setRotation(on, group);
    },
    /** The next one of the group that takes turns. */
    next() {
      decide();
      program.next();
    },
    setBrightness: program.setBrightness,
    /** Changes the timetable (see openProgram). False if they make no sense. */
    setTimetable(changes) {
      nextChoice();
      return program.setTimetable(changes);
    },
    /** Back to the timetable. */
    followTimetable() {
      decide();
      program.follow();
    },
    /** From now on nothing may flash: what does is taken off, as soon as that is known. */
    async calm() {
      live.calm();
      const { id, params } = show.get(), playing = id === null || isMeasuring(id) ? null : find(id);
      if (!playing) return;
      const mustGo = await flashes(playing, params).catch(() => true);
      // By what plays then, not by what was chosen: a choice that was refused meanwhile leaves this one on.
      const now = show.get();
      if (mustGo && now.id === id && same(now.params, params)) program.replace();
    },
  };
}
