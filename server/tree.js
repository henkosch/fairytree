/* One tree: puts its parts together and has them know of each other. A home can
 * have several; what they share is handed in as `home` (home.js).
 *
 *   decoration   its strings, where their LEDs are, how it looks
 *   show, lights what is on, and how bright
 *   program      what comes next: by hand, by the timetable, or a group taking turns
 *   choosing     what somebody can choose by hand
 *   live         pictures from a browser, over the show
 *   scan, setup  the phone scan, and setting up the lights
 *   players      the supervisor: plays it on the lights
 */
import { find, isMeasuring, shows } from '../player/effects.js';
import livingRoom from '../web/trees/living_room.js';
import { openChoosing } from './choosing.js';
import { openDecoration } from './decoration.js';
import { openMarks } from './flashing.js';
import { keep } from './keeper.js';
import { openLights } from './lights.js';
import { openLive } from './live.js';
import { measuringOn } from './measuring.js';
import { openProgram } from './program.js';
import { openScan } from './scan.js';
import { endOldPattern } from './scan-pattern.js';
import { openSetup } from './setup.js';
import { openShow } from './show.js';

/**
 * What is this tree's own:
 *   store, strings    its files (store.js), and its strings (strings.js)
 *   lightsFile        the file in which its brightness is kept
 *   book              the groups, with the one that takes turns on this tree
 *   measuring         our effects on this tree (measuring.js)
 *   label             stands before its strings in the log
 * and `home`, what it shares with the others:
 *   mayFlash()                 whether anything may flash
 *   flashes(show, params)      measures on all trees whether a show flashes
 *   codeOf(id), tryAgain()     of own effects: the text, and that they have to be tried on another layout
 *   mistake(...), stuck(...)   what the players say about own effects (keeper.js)
 *   onMarks(ids), onNewTree()  see openMarks
 *   onStrings()                something about the strings has changed
 *   elsewhere(string)          the other tree that has it, see openSetup
 *   planTakingOff(strings)     the plans of the other trees that have some of these (decoration.js)
 *
 * @typedef {ReturnType<typeof openTree>} Tree
 */
export function openTree(id, { store, strings, lightsFile, book, measuring, label, home }) {
  let players = null, closed = false;
  const decoration = openDecoration({ store, strings, onStrings, onLayout });
  const show = openShow(store, find, { codeOf: home.codeOf });
  const lights = openLights(store, { file: lightsFile, mayFlash: home.mayFlash });
  const { onMarks, onNewTree } = home;
  const flashes = measuringOn(measuring, home.codeOf);
  const marks = openMarks({ store, shows, flashes, onMarks, onNewTree });
  marks.useTree(strings.layout());
  endOldPattern(store, show, find);
  // Before the players start: they begin with what is due now.
  const program = openProgram({ store, show, book, lights, find, isMeasuring });
  const live = openLive({
    show, lights, isMeasuring, layout: strings.layout, players: () => players, gently: program.gently,
  });
  const choosing = openChoosing({ show, program, live, find, isMeasuring, flashes: home.flashes });
  const scan = openScan(store, { show, find, ledsNow, setLayout: decoration.lookAgain, jobs: home.jobs });
  const setup = openSetup({
    strings: strings.own,
    layout: () => store.read('layout'),
    tree: () => players,
    elsewhere: home.elsewhere,
    hang,
  });
  /** Puts strings on this tree, with this layout, and takes them off the others: all of it, or an error and
   * nothing has changed. Resolves when they play here. */
  function hang(next, layout) {
    const plans = [...home.planTakingOff(next), decoration.plan(next, layout)];
    store.writeAll(plans.flatMap(plan => plan.changes));
    // The players there let go of them before ours begins.
    const free = Promise.all(plans.map(plan => plan.use()));
    return free.then(() => players.configure(strings.all()));
  }

  function onStrings(before, now) {
    live.end('setup');
    scan.reordered(before, now);
    home.onStrings();
  }
  /** After a scan or the setup the players, our own effects and what is known about flashing go by the new layout. */
  function onLayout(layout) {
    live.end('setup');
    players?.setLayout(layout);
    measuring.use(layout).then(() => {
      marks.useTree(layout);
      home.tryAgain();
    });
  }
  /** LEDs on each string: what the lights say, else what the layout has. */
  function ledsNow() {
    const placed = (strings.layout() || livingRoom).strings.map(string => string.points.length);
    return players ? players.state().map((string, i) => string.leds || placed[i] || 100) : placed;
  }

  return {
    id,
    state: () => ({
      set_up: strings.setUp(),
      measured: decoration.isMeasured(),
      look: decoration.look(),
      drawn: decoration.drawn(),
      show: show.get(),
      shown_s: show.seconds(),
      live: live.on(),
      brightness: lights.brightness(),
      ...program.state(),
      strings: players ? players.state() : [],
    }),
    ...choosing,

    // --------------------------------------------------------- what is on it
    /** { id, params }: what is on, id null for lights off; and what comes back when they are switched on. */
    shown: show.get,
    shownBefore: show.last,
    /** All settings of what plays, as { effect, settings }, or null. */
    playing: show.playing,
    /** When it began, on the clock all processes share. */
    shownSince: show.start,
    /** The same picture goes on under another id. */
    goOnAs: show.rename,
    /** An own effect came, went or is another one now. What plays is drawn by the
     * new one from now on, or by something else if it is gone. */
    effectChanged(effect) {
      const { id: shown } = show.get();
      if (shown !== null && !find(shown)) program.another();
      else if (show.playing()?.effect === effect) show.renewed();
    },
    /** The files of our effects have changed. */
    renew: measuring.renew,
    /** Whether an effect flashes on this tree. */
    flashes,
    slots: () => program.state().timetable.slots,
    hasTimetable: program.hasTimetable,
    /** Pictures of what somebody is writing: begin, pictures, stop (live.js). */
    live: { begin: live.begin, pictures: live.pictures, stop: live.stop },

    // ------------------------------------------------ its strings and places
    strings: strings.own,
    layout: strings.layout,
    isMeasured: decoration.isMeasured,
    setLook: decoration.setLook,
    async become(sample) {
      decoration.become(sample);
      await players?.configure(strings.all());
    },
    /** The plan to take these off, null if none of them hangs here (decoration.js). Its use() resolves when
     * nobody here plays on them any more. */
    planWithout(taken) {
      const plan = decoration.planWithout(taken);
      return plan && {
        changes: plan.changes,
        use() {
          plan.use();
          return players?.configure(strings.all());
        },
      };
    },
    /** Lets a string blink. */
    blink: i => players?.blink(i),
    /** What the page asks of the scan and of the setup: request -> handler (http.js).
     * The setup has to find the drivers first, so that is a promise. */
    scanRequests: scan.requests,
    setupRequests: setup,

    // --------------------------------------------------------------- playing
    /** Starts the players; until then it only knows what to play. */
    async play() {
      players = await keep(strings.all(), {
        label,
        layout: strings.layout(),
        show: show.forPlayers(),
        light: lights.forPlayers(),
        save(changed) {
          strings.changed(changed);
          home.onStrings();
          store.write('strings', changed);
        },
        mistake: home.mistake,
        stuck: home.stuck,
      });
      if (closed) {
        await players.close();
        return;
      }
      show.onChange(() => players.setShow(show.forPlayers()));
      lights.onChange(() => players.setLight(lights.forPlayers()));
    },
    async close() {
      closed = true;
      for (const part of [marks, live, scan, program, show, lights]) part.close();
      await players?.close();
    },
  };
}
