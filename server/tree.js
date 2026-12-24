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
 *   sound        what it hears, for the effects that move to sound
 *   heardTopic   tells the pages that are open what that is
 *   pictureTopic tells the pages that are open what covers the show
 *   scan, setup  the phone scan, and setting up the lights
 *
 * What is on, how bright it is, where the LEDs are and what covers the show is told to the player
 * (player/index.js), which knows this tree by its id.
 *
 * The way of a choice through these parts is in docs/architecture.md.
 */
import { now } from '../shared/node/clock.js';
import livingRoom from '../shared/trees/living_room.js';
import { same } from '../effects/engine/catalogue/settings.js';
import { openBrightness, readKept } from './brightness.js';
import { find, isMeasuring, shows } from './catalogue.js';
import { openChoosing } from './choosing.js';
import { openDecoration } from './decoration.js';
import { openMarks } from './flashing.js';
import { Refused } from './http.js';
import { openLive } from './live.js';
import { openMoments } from './moment.js';
import { carryOverMusic } from './former-music.js';
import { openHeardTopic, openPictureTopic } from './picture-stream.js';
import { openProgram } from './program.js';
import { openReceived, portFor } from './received.js';
import { openScan } from './scan.js';
import { endOldPattern } from './scan-pattern.js';
import { openSetup } from './setup.js';
import { openShow } from './show.js';
import { saveInto } from './store.js';
import { openTreeSound } from './tree-sound.js';

/** Of a string that nobody knows anything about. */
const USUAL_LEDS = 100;

/**
 * What is this tree's own:
 *   store, strings    its files (store.js), and its strings (strings.js)
 *   lightsFile        the file in which its brightness is kept, whether other programs may send pictures, and which
 *                     microphone it follows
 *   turnsFile         the file that says whether a group takes turns
 *   book              the groups, with the one that takes turns on this tree
 *   label             stands before its strings in the log
 * and what it shares with the others:
 *   player        what brings it to the lights (docs/architecture/player-api.md)
 *   flashing      { mayFlash(), wouldFlash(show, params), isCalm(show, params), flashesAfterAll({ id, params }),
 *                 version, onMarks(marks), onNewTree() }: whether anything may flash, whether a show does on any
 *                 tree, whether it is known by now that it does not, that one was seen to flash (`flashes`), and
 *                 the rest is for openMarks (flashing.js)
 *   ownEffects    { codeOf(id), tryAgain() }: the text of what somebody wrote, and that all of it has to be tried on
 *                 another layout
 *   otherTrees    { whoHas(string), strings(), planTakingOff(strings) }: the one that has a string, what hangs on
 *                 each, and the plans of those that have some of these (decoration.js)
 *   tellStrings() tells the player what hangs on all trees now. Resolves when it plays on them
 *   hideAddresses()   keeps those of all strings out of the log; for when ours are others now
 *   jobs          the heavy work of the scan (scan-jobs.js)
 *   soundPort     where microphone devices are heard (sound-port.js)
 *   fps()         how many frames a second its strings get at most (brightness.js)
 *
 * @typedef {ReturnType<typeof openTree>} Tree
 */
export function openTree(id, { store, strings, lightsFile, turnsFile, book, label, ...shared }) {
  const { player, flashing, ownEffects, otherTrees, tellStrings, hideAddresses, jobs, fps, soundPort } = shared;
  let isPlayed = false, isClosed = false;
  let toldStrings = [];                  // how its strings are, as the player has said it last
  carryOverMusic(store, { lightsFile, turnsFile });
  const decoration = openDecoration({ store, strings, onStrings, onLayout });
  const mayPlay = (one, params) => flashing.mayFlash() || flashing.isCalm(one, params);
  const show = openShow(store, find, { codeOf: ownEffects.codeOf, mayPlay, mayFlash: flashing.mayFlash });
  const lights = openBrightness(store, { file: lightsFile, mayFlash: flashing.mayFlash });
  player.openTree(id, { label, layout: decoration.layout() });
  const marks = openMarks({ store, shows, check, ...flashing });
  marks.useLayout(strings.layout());
  endOldPattern(store, show, find);
  // Before the players start: they begin with what is due now.
  const program = openProgram({ store, show, book, lights, find, isMeasuring });
  const moments = openMoments({
    show, lights, program, isMeasuring, mayStay: (one, params) => !!find(one) && mayPlay(find(one), params),
  });
  const { isCovering: isCovered } = moments;
  const pictures = { isPlayed: () => isPlayed, showPictures, endPictures };
  const live = openLive({ show, lights, isMeasuring, layout: strings.layout, ...pictures, gently: program.gently, isCovered });
  const received = openReceived({
    show, isMeasuring, layout: decoration.layout, ...pictures, mayFlash: flashing.mayFlash,
    kept: {
      read: () => readKept(store, lightsFile).receive ?? {},
      write: receive => saveInto(store, lightsFile, { receive }),
    },
    usualPort: portFor(id),
    isTrying: live.on, isCovered,
  });
  const heardTopic = openHeardTopic();
  const sound = openTreeSound({
    soundPort, isPlayed: () => isPlayed, movesToSound,
    kept: {
      read: () => readKept(store, lightsFile).microphone ?? {},
      write: microphone => saveInto(store, lightsFile, { microphone }),
    },
    tell(pieces) {
      player.setSound(id, pieces);
      heardTopic.hear(pieces);
    },
  });
  const pictureTopic = openPictureTopic();
  const choosing = openChoosing({ show, program, live, received, moments, find, wouldFlash: flashing.wouldFlash });
  const scan = openScan(store, { show, find, ledsNow, setLayout: decoration.lookAgain, jobs });
  const setup = openSetup({
    id,
    strings: strings.own,
    layout: () => store.read('layout'),
    places: () => decoration.layout() ?? livingRoom,
    place: decoration.place,
    player,
    isPlayed: () => isPlayed,
    elsewhere: otherTrees.whoHas,
    onOtherTrees: otherTrees.strings,
    hang,
  });

  // From here to the lights: whoever changed the show or the brightness, the player hears of it at once.
  const tellShow = () => player.setShow(id, show.forPlayers());
  const tellLight = () => player.setBrightness(id, lights.forPlayers());
  const tellFps = () => player.setFrameRate(id, fps());
  show.onChange(tellShow);
  lights.onChange(tellLight);
  for (const tell of [tellShow, tellLight, tellFps]) tell();
  show.onChange(sound.follow);
  // Whoever put it on: what is held back has to be checked.
  show.onChange(choosing.checkHeldBack);
  choosing.checkHeldBack();

  /** Whether what is to be seen of the show moves to sound. */
  function movesToSound() {
    const { id: seen } = show.asSeen();
    return seen !== null && !!find(seen)?.effect.sound;
  }
  /** Finished pictures over the show: for the lights and, if they are to be seen at once, for the pages that are open. */
  function showPictures(what) {
    player.showPictures(id, what);
    if (what.start === undefined) pictureTopic.hear({ parts: what.parts });
  }
  function endPictures({ start, rest_s, fade_s }) {
    player.endPictures(id, { start, rest_s, fade_s });
    if (start === undefined) pictureTopic.hear({ end: { rest_s, fade_s } });
  }
  /** Resolves to whether an effect flashes on this tree, see flashing.js. An error if it makes a mistake, or if the tree
   * is closed meanwhile. */
  async function check(effect, params, how) {
    const answer = isClosed ? null : await player.checkFlashing(id, { effect, code: ownEffects.codeOf(effect), params, ...how });
    if (isClosed || !answer) throw new Refused(409, 'changed meanwhile');
    const { problem, flashes } = answer;
    if (problem) throw Object.assign(new Error(problem.message), { problem });
    return flashes;
  }
  /** Puts strings on this tree, with this layout, and takes them off the others: all of it, or an error and
   * nothing has changed. Resolves when they play here. */
  function hang(next, layout) {
    const plans = [...otherTrees.planTakingOff(next), decoration.plan(next, layout)];
    store.writeAll(plans.flatMap(plan => plan.changes));
    for (const plan of plans) plan.use();
    return tellStrings();
  }

  function onStrings(before, next) {
    live.end('setup');
    received.startOver();
    scan.reordered(before, next);
    hideAddresses();
  }
  /** After a scan or the setup the players and what is known about flashing go by the new layout. */
  function onLayout(layout) {
    live.end('setup');
    received.startOver();
    player.setLayout(id, layout);
    marks.useLayout(layout);
    ownEffects.tryAgain();
  }
  /** What the player says about this tree (docs/architecture/player-api.md). */
  function hearPlayer({ type, ...what }) {
    if (type === 'strings') toldStrings = what.strings;
    if (type === 'stringFound') {
      strings.found(what);
      hideAddresses();
    }
    if (type === 'flashes') flashesAfterAll(what);
  }
  /** With other settings than those of now it is not seen any more. */
  function flashesAfterAll({ id: flashed, params }) {
    const seen = show.asSeen();
    if (seen.id === flashed && same(show.forPlayers().params, params)) flashing.flashesAfterAll(seen);
  }
  /** Ends everything here, but not in the player: this tree may be opened anew with other files, and then its lights
   * just go on. */
  function letGo() {
    isClosed = true;
    for (const part of [marks, moments, live, received, sound, scan, choosing, program, show, lights, strings]) part.close();
    isPlayed = false;
  }

  /** LEDs on each string: what the lights say, else what the layout has. */
  function ledsNow() {
    const placed = (strings.layout() || livingRoom).strings.map(string => string.points.length);
    return isPlayed ? strings.all().map((_, i) => toldStrings[i]?.leds || placed[i] || USUAL_LEDS) : placed;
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
      received: received.state(),
      microphone: sound.state(),
      brightness: lights.asSeen(),
      moment: moments.state(),
      unsaved: [lights.isUnsaved() && 'brightness', show.isUnsaved() && 'show'].filter(Boolean),
      ...program.state(),
      strings: toldStrings.map(({ seen, ...string }) => ({ ...string, seen_s: seen === null ? null : Math.round(now() - seen) })),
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
    },
    /** Whether anything may flash, or the trees, are other ones now. Resolves when what is on is known. */
    async lookAgain() {
      moments.check();
      if (!flashing.mayFlash()) for (const part of [live, received]) part.calm();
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
    /** One of ours flashes on this tree after all. */
    markFlashing: marks.flashesAfterAll,
    slots: () => program.state().timetable.slots,
    hasTimetable: program.hasTimetable,
    /** Pictures of what somebody is writing: begin, pictures, stop (live.js). */
    live: {
      async begin() {
        const begun = await live.begin();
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
    /** What it hears, as another topic for them. */
    heard: heardTopic,
    /** Which microphone it follows: { device, sensitivity } (tree-sound.js). */
    setMicrophone: sound.set,
    /** What a page hears, and that it does not listen any more. */
    hearPage: sound.hearPage,
    endPage: sound.endPage,

    // ------------------------------------------------ its strings and places
    strings: strings.own,
    layout: strings.layout,
    isMeasured: decoration.isMeasured,
    setLook: decoration.setLook,
    async become(sample) {
      decoration.become(sample);
      await tellStrings();
    },
    /** The plan to take these off, null if none of them hangs here (decoration.js). */
    planWithout: decoration.planWithout,
    /** All that hangs on it for the player: simulated strings, too, as long as there are no others. */
    allStrings: strings.all,
    /** What the page asks of the scan and of the setup: request -> handler (http.js). */
    requests: { ...scan.requests, ...setup },

    // --------------------------------------------------------------- playing
    /** Its lights are played from here: from now on others may send pictures for them. */
    allowPictures() {
      isPlayed = true;
      received.follow();
      sound.follow();
    },
    hear: hearPlayer,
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
    /** Its lights are given back. */
    close() {
      letGo();
      return player.closeTree(id);
    },
  };
}
