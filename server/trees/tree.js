/* One tree: puts its parts together and has them know of each other. A home can
 * have several; what they share is handed in as `home` (home.js).
 *
 *   treeLayout   its strings, where their LEDs are, how it looks
 *   show, lights what is on, and how bright
 *   scheduler    what comes next: by hand, by the timetable, or a group taking turns
 *   selection    what somebody can choose by hand
 *   moments      an effect or a brightness for a moment, over all the others
 *   live         pictures from a browser, over the show
 *   received     pictures from another light program, over the show
 *   lightShow    the pictures of a light show, over the show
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
import { now } from '../../shared/node/clock.js';
import livingRoom from '../../shared/trees/living_room.js';
import { same } from '../../effects/engine/catalogue/settings.js';
import { openBrightness, readKept } from '../playback/brightness-flashing-frame-rate.js';
import { find, isMeasuring, shows } from '../shows/catalogue.js';
import { openShowSelection } from '../playback/show-selection.js';
import { openTreeLayout } from './tree-layout.js';
import { openFlashChecks } from '../playback/flash-checks.js';
import { Refused } from '../lib/http.js';
import { openEditorPictures } from '../inputs/editor-pictures.js';
import { openMoments } from '../playback/moment.js';
import { openHeardTopic, openPictureTopic } from '../inputs/picture-stream.js';
import { openScheduler } from '../playback/scheduler.js';
import { openExternalPictures, portFor } from '../inputs/external-pictures.js';
import { openScan } from '../scan/scan.js';
import { endOldPattern } from '../scan/scan-pattern.js';
import { openSetup } from './setup.js';
import { openCurrentShow } from '../playback/current-show.js';
import { saveInto } from '../storage/store.js';
import { openTreeSound } from '../inputs/tree-sound.js';
import { openLightShowOnTree } from '../light-shows/on-tree.js';

/** Of a string that nobody knows anything about. */
const USUAL_LEDS = 100;

/**
 * What is this tree's own:
 *   store, strings    its files (storage/store.js), and its strings (strings.js)
 *   lightsFile        the file in which its brightness is kept, whether other programs may send pictures, and which
 *                     microphone it follows
 *   book              the groups, with the one that takes turns on this tree
 *   label             stands before its strings in the log
 * and what it shares with the others:
 *   player        what brings it to the lights (docs/architecture/player-api.md)
 *   flashing      { mayFlash(), wouldFlash(show, params), isCalm(show, params), flashesAfterAll({ id, params }),
 *                 version, onMarks(marks), onNewTree() }: whether anything may flash, whether a show does on any
 *                 tree, whether it is known by now that it does not, that one was seen to flash (`flashes`), and
 *                 the rest is for openFlashChecks (playback/flash-checks.js)
 *   ownEffects    { codeOf(id), tryAgain() }: the text of what somebody wrote, and that all of it has to be tried on
 *                 another layout
 *   otherTrees    { whoHas(string), strings(), planTakingOff(strings) }: the one that has a string, what hangs on
 *                 each, and the plans of those that have some of these (tree-layout.js)
 *   tellStrings() tells the player what hangs on all trees now. Resolves when it plays on them
 *   hideAddresses()   keeps those of all strings out of the log; for when ours are others now
 *   jobs          the heavy work of the scan (scan/scan-jobs.js)
 *   microphones   where microphone devices are heard (inputs/microphone-devices.js)
 *   fps()         how many frames a second its strings get at most (playback/brightness-flashing-frame-rate.js)
 *
 * @typedef {ReturnType<typeof openTree>} Tree
 */
export function openTree(id, { store, strings, lightsFile, book, label, ...shared }) {
  const { player, flashing, ownEffects, otherTrees, tellStrings, hideAddresses, jobs, fps, microphones } = shared;
  let isPlayed = false, isClosed = false, isLetGo = false;
  let toldStrings = [];                  // how its strings are, as the player has said it last
  const treeLayout = openTreeLayout({ store, strings, onStrings, onLayout });
  /** Has the player do something with this tree: `tellPlayer('setShow', show)`. Not any more once it was let go, for then
   * another one may have its place, and whoever still holds this one must not change what that shows. */
  const tellPlayer = (command, ...what) => {
    if (!isLetGo) player[command](id, ...what);
  };
  const mayPlay = (one, params) => flashing.mayFlash() || flashing.isCalm(one, params);
  const show = openCurrentShow(store, find, { codeOf: ownEffects.codeOf, mayPlay, mayFlash: flashing.mayFlash });
  const lights = openBrightness(store, { file: lightsFile, mayFlash: flashing.mayFlash });
  player.openTree(id, { label, layout: treeLayout.layout() });
  const marks = openFlashChecks({ store, shows, check, ...flashing });
  marks.useLayout(strings.layout());
  endOldPattern(store, show, find);
  // Before the players start: they begin with what is due now.
  const scheduler = openScheduler({ store, show, book, lights, find, isMeasuring });
  const moments = openMoments({
    show, lights, scheduler, isMeasuring, mayStay: (one, params) => !!find(one) && mayPlay(find(one), params),
  });
  const { isCovering: isCovered } = moments;
  const pictureTopic = openPictureTopic();
  /** Finished pictures over the show that come ahead of their time: for the lights alone. */
  const aheadOfTime = {
    showPictures: what => tellPlayer('showPictures', what),
    endPictures: how => tellPlayer('endPictures', how),
  };
  /** Those that are seen as soon as they come, also on the pages that are open. */
  const atOnce = {
    showPictures(what) {
      tellPlayer('showPictures', what);
      pictureTopic.hear(what);
    },
    endPictures(how) {
      tellPlayer('endPictures', how);
      pictureTopic.hear({ end: how });
    },
  };
  const live = openEditorPictures({
    show, lights, isMeasuring, layout: strings.layout, isPlayed: () => isPlayed, ...aheadOfTime,
    gently: scheduler.gently, isCovered,
  });
  const lightShow = openLightShowOnTree({
    show, isMeasuring, mayFlash: flashing.mayFlash, ...aheadOfTime, tellPages: pictureTopic.hear,
    gently: scheduler.gently, isCovered,
  });
  const received = openExternalPictures({
    show, isMeasuring, layout: treeLayout.layout, isPlayed: () => isPlayed, ...atOnce, mayFlash: flashing.mayFlash,
    kept: {
      read: () => readKept(store, lightsFile).receive ?? {},
      write: receive => saveInto(store, lightsFile, { receive }),
    },
    usualPort: portFor(id),
    isTrying: live.on, isLightShow: lightShow.isOn, isCovered,
  });
  const heardTopic = openHeardTopic();
  const sound = openTreeSound({
    microphones, isPlayed: () => isPlayed, movesToSound,
    kept: {
      read: () => readKept(store, lightsFile).microphone ?? {},
      write: microphone => saveInto(store, lightsFile, { microphone }),
    },
    tell(pieces) {
      tellPlayer('setSound', pieces);
      heardTopic.hear(pieces);
    },
  });
  /** What a page or a light show has on the tree makes way for whatever somebody chooses. */
  const ownPictures = {
    end(why) {
      live.end(why);
      lightShow.end(why);
    },
  };
  const selection = openShowSelection({ show, scheduler, live: ownPictures, received, moments, find, wouldFlash: flashing.wouldFlash });
  const scan = openScan(store, { show, find, ledsNow, sharingTold, setLayout: treeLayout.lookAgain, jobs });
  const setup = openSetup({
    id,
    strings: strings.own,
    layout: () => store.read('layout'),
    places: () => treeLayout.layout() ?? livingRoom,
    place: treeLayout.place,
    player,
    isPlayed: () => isPlayed,
    elsewhere: otherTrees.whoHas,
    onOtherTrees: otherTrees.strings,
    hang,
  });

  // From here to the lights: whoever changed the show or the brightness, the player hears of it at once.
  const tellShow = () => tellPlayer('setShow', show.forPlayers());
  const tellLight = () => tellPlayer('setBrightness', lights.forPlayers());
  const tellFps = () => tellPlayer('setFrameRate', fps());
  show.onChange(tellShow);
  lights.onChange(tellLight);
  for (const tell of [tellShow, tellLight, tellFps]) tell();
  show.onChange(sound.follow);
  // Whoever put it on: what is held back has to be checked.
  show.onChange(selection.checkHeldBack);
  selection.checkHeldBack();

  /** Whether what is to be seen of the show moves to sound. */
  function movesToSound() {
    const { id: seen } = show.asSeen();
    return seen !== null && !!find(seen)?.effect.sound;
  }
  /** Resolves to whether an effect flashes on this tree, see playback/flash-checks.js. An error if it makes a mistake,
   * or if the tree is closed meanwhile. */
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
    const plans = [...otherTrees.planTakingOff(next), treeLayout.plan(next, layout)];
    store.writeAll(plans.flatMap(plan => plan.changes));
    for (const plan of plans) plan.use();
    return tellStrings();
  }

  function onStrings(before, next) {
    ownPictures.end('setup');
    received.startOver();
    scan.reordered(before, next);
    hideAddresses();
  }
  /** After a scan or the setup the players and what is known about flashing go by the new layout. */
  function onLayout(layout) {
    ownPictures.end('setup');
    received.startOver();
    tellPlayer('setLayout', layout);
    marks.useLayout(layout);
    ownEffects.tryAgain();
  }
  /** What the player says about this tree (docs/architecture/player-api.md). */
  function hearPlayer({ type, ...what }) {
    if (type === 'strings') {
      toldStrings = what.strings;
      if (!isClosed) scan.countAnew();
    }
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
    lightShow.end('closed');
    const parts = [marks, moments, live, received, sound, scan, selection, scheduler, show, lights, strings];
    for (const part of parts) part.close();
    isPlayed = false;
    isLetGo = true;                      // only now: some of them had something to end on the lights
  }

  /** LEDs on each string: what the lights say, else what the layout has. */
  function ledsNow() {
    const placed = (strings.layout() || livingRoom).strings.map(string => string.points.length);
    return isPlayed ? strings.all().map((_, i) => toldStrings[i]?.leds || placed[i] || USUAL_LEDS) : placed;
  }
  /** For each string, how many LEDs next to each other always show one colour; null as long as it is not known. */
  function sharingTold() {
    return ledsNow().map((_, i) => toldStrings[i]?.sharing ?? null);
  }

  return {
    id,
    state: () => ({
      set_up: strings.setUp(),
      measured: treeLayout.isMeasured(),
      look: treeLayout.look(),
      drawn: treeLayout.drawn(),
      show: show.asSeen(),
      shown_s: show.seconds(),
      live: live.on() && !isCovered(),
      received: received.state(),
      microphone: sound.state(),
      brightness: lights.asSeen(),
      moment: moments.state(),
      unsaved: [lights.isUnsaved() && 'brightness', show.isUnsaved() && 'show'].filter(Boolean),
      ...scheduler.state(),
      strings: toldStrings.map(({ seen, ...string }) => ({ ...string, seen_s: seen === null ? null : Math.round(now() - seen) })),
    }),
    ...selection,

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
      if (!flashing.mayFlash()) for (const part of [live, received, lightShow]) part.calm();
      show.renewed();
      await selection.checkHeldBack();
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
      if (shown !== null && !find(shown)) scheduler.another();
      else if (playing.includes(effect)) show.renewed();
    },
    /** Somebody has changed or removed effects of their own. What is on was told already (goOnAs). */
    momentsChanged: moments.check,
    /** What is meant by a moment of which nobody said the effect: { id, params }, or {} for what is on. */
    meantForAMoment: moments.meant,
    /** Resolves to whether an effect flashes on this tree, see playback/flash-checks.js. */
    check,
    /** One of ours flashes on this tree after all. */
    markFlashing: marks.flashesAfterAll,
    slots: () => scheduler.state().timetable.slots,
    hasTimetable: scheduler.hasTimetable,
    /** Pictures of what somebody is writing: begin, pictures, stop (inputs/editor-pictures.js). */
    live: {
      async begin() {
        lightShow.end('chosen');
        const begun = await live.begin();
        moments.makeWay();
        return begun;
      },
      pictures: live.pictures,
      stop: live.stop,
    },
    /** The finished pictures of a light show (light-shows/on-tree.js). */
    lightShow: {
      ...lightShow,
      reserve(over) {
        const isFree = lightShow.reserve(why => {
          scheduler.pauseTurns('light show', false);
          over(why);
        });
        if (isFree) live.end('chosen');
        return isFree;
      },
      soonest: () => Math.max(lightShow.soonest(), live.gone()),
      begin(...how) {
        moments.makeWay();
        scheduler.pauseTurns('light show', true);
        lightShow.begin(...how);
      },
    },

    /** What covers the show on the lights, as a topic for the pages (lib/message-stream.js). */
    pictures: pictureTopic,
    /** Whether other light programs may send pictures: { on, port, resume } (inputs/external-pictures.js). */
    setReceived(settings) {
      received.set(settings);
      if (settings.resume) moments.makeWay();
    },
    /** What it hears, as another topic for them. */
    heard: heardTopic,
    /** Which microphone it follows: { device, sensitivity } (inputs/tree-sound.js). */
    setMicrophone: sound.set,
    /** What a page hears, and that it does not listen any more. */
    hearPage: sound.hearPage,
    endPage: sound.endPage,

    // ------------------------------------------------ its strings and places
    strings: strings.own,
    layout: strings.layout,
    isMeasured: treeLayout.isMeasured,
    setLook: treeLayout.setLook,
    /** It is as that sample at once, or that is an error. Resolves when the player knows it. */
    become(sample) {
      treeLayout.become(sample);
      return tellStrings();
    },
    /** The plan to take these off, null if none of them hangs here (tree-layout.js). */
    planWithout: treeLayout.planWithout,
    /** All that hangs on it for the player: simulated strings, too, as long as there are no others. */
    allStrings: strings.all,
    /** What the page asks of them (routes/). */
    scan, setup,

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
