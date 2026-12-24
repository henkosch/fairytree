/* One tree: puts its parts together and has them know of each other. A home can
 * have several; what they share is handed in as `home` (home.js).
 *
 *   decoration   its strings, where their LEDs are, how it looks
 *   show, lights what is on, and how bright
 *   program      what comes next: by hand, by the timetable, or a group taking turns
 *   choosing     what somebody can choose by hand
 *   moments      an effect or a brightness for a moment, over all the others
 *   live         pictures from a browser, over the show
 *   received     pictures from another light program, over the show
 *   music        follows what a microphone device in the home hears, over the show
 *   pictureTopic tells the pages that are open what covers the show
 *   scan, setup  the phone scan, and setting up the lights
 *   lookout      if nothing may flash: looks at what plays, some seconds before the lights show it
 *   supervisor   has it played on the lights (keeper.js), once play() was called
 *
 * The way of a choice through these parts is in docs/architecture.md.
 */
import { log } from '../shared/node/log.js';
import { find, isMeasuring, shows } from '../player/effects.js';
import livingRoom from '../shared/trees/living_room.js';
import { openChoosing } from './choosing.js';
import { openDecoration } from './decoration.js';
import { openMarks } from './flashing.js';
import { openMusicMode } from './music-mode.js';
import { openBrightness, readKept } from './brightness.js';
import { openSupervisor } from './keeper.js';
import { openLive } from './live.js';
import { openLookout } from './lookout.js';
import { openMoments } from './moment.js';
import { asKept, asTold, isAside } from './overlaps.js';
import { checkOn } from './flash-check.js';
import { openPictureTopic } from './picture-stream.js';
import { openProgram } from './program.js';
import { openReceived, portFor } from './received.js';
import { openScan } from './scan.js';
import { endOldPattern } from './scan-pattern.js';
import { openSetup } from './setup.js';
import { openShow } from './show.js';
import { saveInto } from './store.js';

/** Of a string that nobody knows anything about. */
const USUAL_LEDS = 100;

/**
 * What is this tree's own:
 *   store, strings    its files (store.js), and its strings (strings.js)
 *   lightsFile        the file in which its brightness is kept, and whether other programs may send pictures
 *   book              the groups, with the one that takes turns on this tree
 *   label             stands before its strings in the log
 * and what it shares with the others:
 *   flashing      { mayFlash(), wouldFlash(show, params), isCalm(show, params), flashesAfterAll({ id, params }),
 *                 version, onMarks(marks), onNewTree() }: whether anything may flash, whether a show does on any
 *                 tree, whether it is known by now that it does not, that one was seen to flash (lookout.js), and
 *                 the rest is for openMarks (flashing.js)
 *   ownEffects    { codeOf(id), tryAgain(), mistake(...), stuck(...) }: the text of what somebody wrote, that all
 *                 of it has to be tried on another layout, and what the players say about it (keeper.js)
 *   otherTrees    { whoHas(string), strings(), planTakingOff(strings), toPlay(), playFreed() }: the one that has a
 *                 string, what hangs on each, the plans of those that have some of these (decoration.js), our strings
 *                 without those that another one is in the way of (overlaps.js), and that strings of ours are gone
 *   hideAddresses()   keeps those of all strings out of the log; for when ours are others now
 *   jobs          the heavy work of the scan (scan-jobs.js)
 *   soundPort     where microphone devices are heard (sound-port.js)
 *   fps()         how many frames a second its strings get at most (brightness.js)
 *
 * @typedef {ReturnType<typeof openTree>} Tree
 */
export function openTree(id, { store, strings, lightsFile, book, label, ...shared }) {
  const { flashing, ownEffects, otherTrees, hideAddresses, jobs, fps, soundPort } = shared;
  let supervisor = null, isClosed = false;
  const decoration = openDecoration({ store, strings, onStrings, onLayout });
  const mayPlay = (one, params) => flashing.mayFlash() || flashing.isCalm(one, params);
  const show = openShow(store, find, { codeOf: ownEffects.codeOf, mayPlay, mayFlash: flashing.mayFlash });
  const lights = openBrightness(store, { file: lightsFile, mayFlash: flashing.mayFlash });
  const check = checkOn(decoration.layout, ownEffects.codeOf, () => isClosed);
  const marks = openMarks({ store, shows, check, ...flashing });
  marks.useLayout(strings.layout());
  endOldPattern(store, show, find);
  // Before the players start: they begin with what is due now.
  const program = openProgram({ store, show, book, lights, find, isMeasuring });
  const moments = openMoments({
    show, lights, program, isMeasuring, mayStay: (one, params) => !!find(one) && mayPlay(find(one), params),
  });
  const { isCovering: isCovered } = moments;
  const live = openLive({
    show, lights, isMeasuring, layout: strings.layout, supervisor: () => supervisor, gently: program.gently, isCovered,
  });
  const received = openReceived({
    show, isMeasuring, layout: decoration.layout, supervisor: () => supervisor, mayFlash: flashing.mayFlash,
    kept: {
      read: () => readKept(store, lightsFile).receive ?? {},
      write: receive => saveInto(store, lightsFile, { receive }),
    },
    usualPort: portFor(id),
    isTrying: live.on, isCovered,
  });
  const music = openMusicMode({
    soundPort, show, isMeasuring, fps, layout: decoration.layout, supervisor: () => supervisor, mayFlash: flashing.mayFlash,
    kept: {
      read: () => readKept(store, lightsFile).music ?? {},
      write: settings => saveInto(store, lightsFile, { music: settings }),
    },
    whoElse() {
      if (isCovered()) return 'moment';
      if (live.on()) return live.isQuick() ? 'page' : 'code';
      return received.isShown() ? 'program' : null;
    },
  });
  const pictureTopic = openPictureTopic();
  const choosing = openChoosing({ show, program, live, received, music, moments, find, wouldFlash: flashing.wouldFlash });
  const lookout = openLookout({
    show, layout: decoration.layout, mayFlash: flashing.mayFlash, isMeasuring, onFlash: flashing.flashesAfterAll,
  });
  const scan = openScan(store, { show, find, ledsNow, setLayout: decoration.lookAgain, jobs });
  const setup = openSetup({
    id,
    strings: strings.own,
    layout: () => store.read('layout'),
    places: () => decoration.layout() ?? livingRoom,
    place: decoration.place,
    supervisor: () => supervisor,
    elsewhere: otherTrees.whoHas,
    onOtherTrees: otherTrees.strings,
    hang,
  });

  // From here to the lights: whoever changed the show or the brightness, the supervisor tells all players at once.
  const tellShow = () => supervisor?.setShow(show.forPlayers());
  const tellLight = () => supervisor?.setLight(lights.forPlayers());
  const tellFps = () => supervisor?.setFps(fps());
  show.onChange(tellShow);
  lights.onChange(tellLight);
  // Whoever put it on: what is held back has to be checked.
  show.onChange(choosing.checkHeldBack);
  choosing.checkHeldBack();
  show.onChange(lookout.follow);
  lookout.follow();

  let given = [];                        // what the supervisor has been given to play on
  function toPlay() {
    const before = given;
    given = otherTrees.toPlay();
    given.forEach((entry, i) => {
      const isNew = isAside(entry) && !(before[i] && isAside(before[i]));
      if (isNew) log(`[${label}string ${i + 1}] not played: another string has a part of its controller`);
    });
    return given;
  }
  /** Puts strings on this tree, with this layout, and takes them off the others: all of it, or an error and
   * nothing has changed. Resolves when they play here. */
  function hang(next, layout) {
    const plans = [...otherTrees.planTakingOff(next), decoration.plan(next, layout)];
    store.writeAll(plans.flatMap(plan => plan.changes));
    // The players there let go of them before ours begins.
    const free = Promise.all(plans.map(plan => plan.use()));
    return free.then(() => supervisor.configure(toPlay())).then(otherTrees.playFreed);
  }

  function onStrings(before, now) {
    live.end('setup');
    received.startOver();
    music.startOver();
    scan.reordered(before, now);
    hideAddresses();
  }
  /** After a scan or the setup the players and what is known about flashing go by the new layout. */
  function onLayout(layout) {
    live.end('setup');
    received.startOver();
    music.startOver();
    supervisor?.setLayout(layout);
    marks.useLayout(layout);
    lookout.follow();
    ownEffects.tryAgain();
  }
  /** What the supervisor says, see openSupervisor. */
  const hears = {
    save(entries) {
      const changed = entries.map(asKept);
      strings.changed(changed);
      hideAddresses();
      store.write('strings', changed);
    },
    mistake: ownEffects.mistake,
    stuck: ownEffects.stuck,
    received: pictureTopic.hear,
  };
  /** The supervisor of the same tree as it was before goes on, and its players never stop. `areFree`: see configure
   * in keeper.js. Resolves when it plays on the strings there are now. */
  function goOnWith(running, areFree) {
    running.goOnFor(hears);
    running.setLayout(strings.layout());
    return running.configure(toPlay(), areFree);
  }
  /** Ends everything here but the players: whoever plays on them from now on has them. Null if there are none. */
  function letGo() {
    isClosed = true;
    for (const part of [marks, moments, live, received, music, scan, lookout, choosing, program, show, lights]) part.close();
    const running = supervisor;
    supervisor = null;
    return running;
  }

  /** LEDs on each string: what the lights say, else what the layout has. */
  function ledsNow() {
    const placed = (strings.layout() || livingRoom).strings.map(string => string.points.length);
    return supervisor ? supervisor.state().map((string, i) => string.leds || placed[i] || USUAL_LEDS) : placed;
  }

  return {
    id,
    state: () => ({
      set_up: strings.setUp(),
      measured: decoration.isMeasured(),
      look: decoration.look(),
      drawn: decoration.drawn(),
      show: show.asSeen(),
      shown_s: show.seconds(),
      live: live.on() && !isCovered(),
      music: live.isQuick() && !isCovered(),
      received: received.state(),
      music_device: music.state(),
      brightness: lights.asSeen(),
      moment: moments.state(),
      unsaved: [lights.isUnsaved() && 'brightness', show.isUnsaved() && 'show'].filter(Boolean),
      ...program.state(),
      strings: supervisor?.state().map(asTold) ?? [],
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
    /** `hear()` is called after every change of the show or the brightness. */
    onChange(hear) {
      show.onChange(hear);
      lights.onChange(hear);
      music.onChange(hear);
    },
    /** Whether anything may flash, or the trees, are other ones now. Resolves when what is on is known. */
    async lookAgain() {
      moments.check();
      if (!flashing.mayFlash()) for (const pictures of [live, received, music]) pictures.calm();
      show.renewed();
      await choosing.checkHeldBack();
    },
    /** The home wants another number of frames a second. */
    followFps: tellFps,
    /** The same picture goes on under another id. */
    goOnAs: show.rename,
    /** An own effect came, went or is another one now. What plays is drawn by the
     * new one from now on, or by something else if it is gone. */
    effectChanged(effect) {
      moments.check();
      const { id: shown } = show.get(), playing = [show.playing()?.effect, show.forPlayers().effect];
      if (shown !== null && !find(shown)) program.another();
      else if (playing.includes(effect)) show.renewed();
    },
    /** Somebody has changed or removed effects of their own. What is on was told already (goOnAs). */
    momentsChanged: moments.check,
    /** What is meant by a moment of which nobody said the effect: { id, params }, or {} for what is on. */
    meantForAMoment: moments.meant,
    /** Resolves to whether an effect flashes on this tree, see flashing.js. */
    check,
    /** One of ours flashes on this tree after all (lookout.js). */
    markFlashing: marks.flashesAfterAll,
    slots: () => program.state().timetable.slots,
    hasTimetable: program.hasTimetable,
    /** Pictures of what somebody is writing: begin, pictures, stop (live.js). */
    live: {
      async begin(how) {
        const begun = await live.begin(how);
        moments.makeWay();
        return begun;
      },
      pictures: live.pictures,
      stop: live.stop,
    },

    /** What covers the show on the lights, as a topic for the pages (message-stream.js). */
    pictures: pictureTopic,
    /** Whether other light programs may send pictures: { on, port, resume } (received.js). */
    setReceived(settings) {
      received.set(settings);
      if (settings.resume) moments.makeWay();
    },
    /** Whether it follows a microphone device, and how: { on, effect, sensitivity, device } (music-mode.js). */
    setMusic(settings) {
      music.set(settings);
      if (settings.on) moments.makeWay();
    },
    music: music.state,

    // ------------------------------------------------ its strings and places
    strings: strings.own,
    layout: strings.layout,
    isMeasured: decoration.isMeasured,
    setLook: decoration.setLook,
    async become(sample) {
      decoration.become(sample);
      await supervisor?.configure(toPlay());
    },
    /** The plan to take these off, null if none of them hangs here (decoration.js). Its use() resolves when
     * nobody here plays on them any more. */
    planWithout(taken) {
      const plan = decoration.planWithout(taken);
      return plan && {
        changes: plan.changes,
        use() {
          plan.use();
          return supervisor?.configure(toPlay());
        },
      };
    },
    /** Begins to play on those that nothing is in the way of any more. */
    async playFreed() {
      const isFreed = otherTrees.toPlay().some((entry, i) => !isAside(entry) && given[i] && isAside(given[i]));
      if (isFreed) await supervisor?.configure(toPlay());
    },
    /** Lets a string blink. */
    blink: i => supervisor?.blink(i),
    /** What the page asks of the scan and of the setup: request -> handler (http.js).
     * The setup has to find the drivers first, so that is a promise. */
    scanRequests: scan.requests,
    setupRequests: setup,

    // --------------------------------------------------------------- playing
    /** Starts the players; until then it only knows what to play. With `running`, the supervisor of this tree from
     * before (letGo), they go on. `areFree`: whoever has some of its lights has let them go. */
    async play(running = null, areFree = null) {
      if (!running) await areFree;
      supervisor = running ?? await openSupervisor(toPlay(), {
        label,
        layout: strings.layout(),
        show: show.forPlayers(),
        light: lights.forPlayers(),
        fps: fps(),
        ...hears,
      });
      if (isClosed) {                    // while the drivers were being found
        await supervisor.close();
        return;
      }
      const inPlace = running && goOnWith(running, areFree);
      // What was chosen while the drivers were being found: until now nobody was there to hear it.
      tellShow();
      tellLight();
      tellFps();
      received.follow();
      music.follow();
      await inPlace;
    },
    /** What is dragged is kept only now and then: this keeps it at once. */
    saveNow() {
      show.saveNow();
      lights.saveNow();
    },
    /** What holds just now and could not be saved: { brightness, show }, as far as there is any. */
    notSaved: () => ({
      ...(lights.isUnsaved() && { brightness: lights.brightness() }),
      ...(show.isUnsaved() && { show: show.toKeep() }),
    }),
    letGo,
    close: async () => letGo()?.close(),
  };
}
