/* The page's only way to its data. The same methods come in two forms: one
 * asks the server that runs the lights, the other keeps everything in this
 * browser (the online demo, and working on effects).
 *
 * A home can have several trees. Then there is one connection for each, made when
 * somebody looks at it (lookAt), so nothing said about one is taken for another.
 *
 *   can                what this form is able to do; the page hides the rest
 *   watch(tell)        calls tell(state) now and whenever something may have changed
 *   show(id, params, { goOn })   plays a show; the one that is on takes over new parameters.
 *                      `goOn`: a group that takes turns goes on after it
 *   lights({ on, brightness, flashing, fps })
 *   favourite(id, on, group), rotate(on, group)
 *   next()             the next one of the group that takes turns
 *   endMoment()        back now from what is only there for a moment; there if can.tree is
 *   saveProfile(profile), saveRecipe(recipe), saveGroup(group)     without an id a new one; resolves to its id
 *   remove(id)         a profile, a recipe or a group
 *   saveMicrophone({ device, sensitivity })   which microphone device the tree follows; there if can.tree is
 *   sendSound(body)    what the microphone of this page hears, for the tree: see POST api/sound. Resolves to { by }, who
 *                      the tree follows; there with a server
 *   timetable({ on, slots, slot, remove, was, follow })
 *   layout()           the tree's own layout, null if it has none
 *   saveClip(id, video)
 *   setup              what the setup panel asks, and saveTree, removeTree; there if can.setup is
 *   scan               what the phone scan asks, or null
 *   live               what trying code on the real tree asks (live-requests.js), or null
 *   watchHeard(see)    what the effect on the tree moves to: see({ pieces, made_s }), the last pieces of the sound
 *                      (effects/engine/hearing/sound.js), and when that was, on the clock of the server. Returns what ends
 *                      it; there with a server
 *   watchPictures(see)   what covers the show on the lights and no page can draw: see({ bytes }) for each picture, r, g, b
 *                      of every LED, and see({ rest_s, fade_s }) at the end. Returns what ends it; there with a server
 *   watchSound(see)    what the microphone devices in the home say, some 20 times a second: see([{ id, name, ours,
 *                      address, bands }]), whoever speaks (effects/engine/hearing/device-ear.js), or see(null) while
 *                      there is no
 *                      connection for it. Returns what ends it; there with a server
 *   lightShows         shows written to a song: list(), play(id, from_s), pause(), still(id, at_s), one picture on the
 *                      lights, stop(), strip(id), the picture of a whole one, song(id), the file; watch(see), what the server
 *                      says of them and of the devices that play the music; and for those announce(how), set(listeners)
 *                      and measure(), see api/light-shows; there with a server
 *   broker             the connection to Home Assistant: get(), change(settings), see api/mqtt; or null
 *   backup             all settings as one file: get(), check(file), restore(file), before(), undo(), see
 *                      api/settings-backup; or null
 *   setPassword(password)     for the page, null for none; there if can.password is
 *   signOut()
 *
 * The state is the one in docs/api/openapi.json, and besides:
 *   show.seconds   for how long the show has been on
 *   answers        false while the server does not answer; the rest is then what it last said
 *   isShutOut      true if that is because Home Assistant does not let the page in just now (sign-in-again.js)
 *   gone           true when this tree was removed
 * The catalogue knows the own shows in it by the time it is told. What the
 * server refuses is an error, with its word for it as `reason`.
 */
import { setOwn } from '../../effects/engine/catalogue/catalogue.js';
import { guarded } from './announcer.js';
import { PATIENCE_MS, about, ask, post } from './ask.js';
import { inBrowser } from './in-browser.js';
import { openLastState } from './last-state.js';
import { ownShows } from './own-shows.js';
import { liveRequests } from './live-requests.js';
import { lightShowRequests } from './light-show-requests.js';
import { LOST, OPEN, openPageStream } from './page-stream.js';
import { scanRequests } from './scan-requests.js';

const POLL_MS = 3000; // pause between two questions
const AGAIN_MS = 1000; // until the next try without one
const JUST_AFTER_MS = 200;
/** What goes to all trees, if all of them are meant; the choice of a show does, too. */
const TO_ALL = ['lights', 'moment', 'light-shows/play'];
const ALL_ANEW_MS = 60000; // for other settings everywhere: all lights are asked, and some take their time

/** Our own address, and those of forks: files on GitHub Pages have no server behind them. */
const isWithoutServer = host => host === 'fairytree.app' || host.endsWith('.github.io');

/** Finds out which form applies. Without a server there is nothing to ask. `at` is as for lookAt. */
export async function connect(at = {}) {
  if (isWithoutServer(location.hostname) || new URLSearchParams(location.search).has('demo')) return inBrowser();
  for (let tries = 0; tries < 3; tries++) {
    try {
      return onServer((await ask(about(at.tree)('state'))).body, at);
    } catch (e) {
      if (e.reason === 'unknown tree') {
        // It was removed meanwhile.
        at = { ...at, tree: null };
        continue;
      }
      if (e.refused || e instanceof SyntaxError) break; // somebody else serves these files
      await new Promise(r => setTimeout(r, AGAIN_MS)); // ours is slow, or the Wi-Fi is
    }
  }
  return inBrowser();
}

/** The same server, with another tree: `tree` is its id. With `all`, what is
 * chosen goes to all trees; everything else is still about that one. It is over
 * when `signal` says so, but a choice on its way still arrives. An error if
 * nobody answers. */
export const lookAt = async at => onServer((await ask(about(at.tree)('state'))).body, at);

/** Sends a value, and while that is on its way only the newest of those that come meanwhile. Resolves when none
 * is left. */
function newestOnly(send) {
  let next = null;
  let running = null;
  async function run() {
    try {
      while (next) {
        const value = next;
        next = null;
        await send(value);
      }
    } finally {
      running = null;
    }
  }
  return value => {
    next = value;
    running ??= run();
    return running;
  };
}

const heardIn = ({ bytes, made_s }) => ({ pieces: JSON.parse(new TextDecoder().decode(bytes)), made_s });
const devicesIn = ({ bytes }) => (bytes ? JSON.parse(new TextDecoder().decode(bytes)) : []);

function onServer(first, { tree, all = false, signal }) {
  const of = about(tree);
  const more = tree ? '&all' : '?all';
  const toAll = path => of(path) + (all ? more : '');
  // Without lights of its own the server plays on made-up strings, and the
  // page is all there is to see. While it starts it does not know them yet.
  function isReal({ players, strings, trees }) {
    if (players === false) return false;
    const hasLights = !strings.length || strings.some(string => string.driver !== 'simulated');
    return hasLights || (all && !!trees?.some(one => one.real));
  }
  // Another server plays the lights if this one does not, and that is the one to be connected.
  const isPlayedHere = first.players !== false;
  const can = {
    tree: isReal(first),
    setup: isPlayedHere,
    broker: isPlayedHere,
    backup: isPlayedHere,
    scan: true,
    timetable: true,
    clips: true,
    lightShows: isPlayedHere,
    // Home Assistant has asked already who it is, and here is no other way in.
    password: first.home_assistant !== 'only',
  };
  const watchStream = openPageStream({ of });
  let tell = () => {};
  const said = openLastState(first);
  let answers = true;
  let isShutOut = false;
  let waiting = null; // the choice that is on its way, or waits for the server

  function report() {
    can.tree = isReal(said.last);
    if (signal?.aborted) return;
    setOwn({ ...said.last, effects: ownShows(said.last.effects) });
    tell({ ...said.state(), answers, isShutOut });
  }
  /** An answer to the question with that number, asked in that turn (last-state.js). */
  function hear(answer, number, turn) {
    said.hear(answer, { number, turn, isChoosing: !!waiting });
    answers = true;
    isShutOut = false;
    report();
  }
  /** Nobody answered, and this is the error. */
  function silent(e) {
    if (!answers && isShutOut === !!e.isShutOut) return;
    answers = false;
    isShutOut = !!e.isShutOut;
    report();
  }

  // ------------------------------------------------------------- choices
  // One at a time, and always the newest: while a slider is dragged the ones
  // between are skipped. Without an answer it waits here until the server is back.
  let isSending = false;
  let chosen = null; // resolves when the newest one has arrived
  /** Nothing waits any more, unless another one was chosen meanwhile. */
  function settle(choice) {
    if (waiting !== choice) return false;
    waiting = null;
    said.settle();
    return true;
  }
  async function send() {
    if (isSending || !waiting) return;
    isSending = true;
    const choice = waiting;
    const { id, params, goOn } = choice;
    const number = said.nextNumber();
    try {
      const answer = await post(toAll('show'), { id, params, ...(goOn && { go_on: true }) });
      if (settle(choice)) hear(answer, number, said.turn);
      choice.done();
    } catch (e) {
      if (e.refused) {
        settle(choice);
        choice.failed(e);
      } else silent(e);
      poll(); // is it there again, and what does it show?
    }
    isSending = false;
    if (waiting && answers) setTimeout(send, 100);
  }
  /** Any other change. Resolves to the server's answer. That counts as the
   * newest: a question asked after it may have overtaken it on the way. */
  async function change(path, body, patience = null) {
    const { turn } = said;
    try {
      const answer = await post((TO_ALL.includes(path) ? toAll : of)(path), body, patience ?? PATIENCE_MS);
      hear(answer, said.nextNumber(), turn);
      return answer.body;
    } catch (e) {
      if (!e.refused) silent(e);
      throw e;
    }
  }
  /** Saving goes by what the tree shows: a choice still on its way comes first. */
  async function save(path, body) {
    await chosen?.catch(() => {});
    return (await change(path, body)).saved;
  }
  const dim = newestOnly(level => change('lights', level)); // the brightness is dragged, too

  // ----------------------------------------------------------- questions
  let timer = 0;
  let isPolling = false;
  let misses = 0;
  async function poll() {
    clearTimeout(timer);
    if (isPolling || (signal?.aborted && !waiting)) return;
    isPolling = true;
    const number = said.nextNumber();
    const { turn } = said;
    try {
      hear(await ask(of('state')), number, turn);
      misses = 0;
      send();
    } catch (e) {
      if (e.reason === 'unknown tree') {
        waiting?.done();
        waiting = null;
        if (!signal?.aborted) tell({ ...said.last, answers, gone: true });
      }
      if (++misses > 1) silent(e);
    }
    isPolling = false;
    clearTimeout(timer);
    // What is there for a moment is asked for again as soon as it is over.
    const pause_ms = Math.min(POLL_MS, 1000 * (said.state().moment?.left_s ?? Infinity) + JUST_AFTER_MS);
    if (!document.hidden) timer = setTimeout(poll, misses ? AGAIN_MS : pause_ms);
  }

  return {
    can,
    watch(callback) {
      tell = guarded(callback);
      report();
      poll();
      document.addEventListener(
        'visibilitychange',
        () => {
          if (!document.hidden) poll();
        },
        { signal },
      );
    },
    show(id, params = {}, { goOn = false } = {}) {
      said.choose(id, params);
      const was = waiting;
      was?.done();
      report();
      chosen = new Promise((done, failed) => {
        waiting = { id, params, goOn: goOn || (was?.id === id && was.goOn), done, failed };
        send();
      });
      return chosen;
    },
    lights(now) {
      if (Object.keys(now).join() !== 'brightness') return change('lights', now);
      return dim(now);
    },
    favourite: (id, on, group) => change('favourite', { id, on, group }),
    rotate: (on, group) => change('rotate', { on, group }),
    endMoment: () => change('moment', { seconds: 0 }),
    // A choice still on its way comes first, or it would undo this one.
    async next() {
      await chosen?.catch(() => {});
      await change('next', {});
    },
    saveProfile: profile => save('profile', profile),
    saveRecipe: recipe => save('recipe', recipe),
    saveGroup: group => save('group', group),
    remove: id => change('remove', { id }),
    saveMicrophone: changes => change('microphone', changes),
    // After so long nobody wants it any more.
    sendSound: async body => (await post(of('sound'), body, 1000)).body,
    timetable: now => change('timetable', now),
    layout: async () => (await ask(of('layout'))).body,
    scan: scanRequests(of),
    live: liveRequests(of, () => poll()),
    // Without a connection the last picture stays: the next one says how things are.
    watchPictures: see => watchStream('pictures', message => message !== LOST && see(message)),
    watchHeard: see => watchStream('heard', message => message !== LOST && message !== OPEN && see(heardIn(message))),
    watchSound: see => watchStream('sound', message => see(message === LOST ? null : devicesIn(message))),
    lightShows: lightShowRequests({ change, look: () => poll(), ofTree: of, toChosen: toAll, watchStream }),
    broker: {
      get: async () => (await ask(of('mqtt'))).body,
      change: async settings => (await post(of('mqtt'), settings)).body,
    },
    backup: {
      get: async () => (await ask(of('settings-backup'), 15000)).body,
      check: async file => (await post(of('settings-backup/check'), file, ALL_ANEW_MS)).body,
      async restore(file) {
        await post(of('settings-backup/restore'), file, ALL_ANEW_MS);
        poll();
      },
      before: async () => (await ask(of('settings-backup/before'))).body,
      /** `saved`: that of what somebody was shown (before). */
      async undo(saved) {
        await post(of('settings-backup/undo'), { saved }, ALL_ANEW_MS);
        poll();
      },
    },
    // Sending a video and making it small takes a while.
    async saveClip(id, video) {
      await post(of('clip?id=' + encodeURIComponent(id)), video, 300000);
      poll();
    },
    setPassword: password => change('password', { password }),
    async signOut() {
      await post(of('sign-out'), {});
      location.reload();
    },
    setup: {
      // The lights themselves are asked, and some take their time.
      get: async () => (await ask(of('setup'))).body,
      search: async address => (await post(of('setup/search'), address ? { address } : {}, 15000)).body,
      blink: async string => (await post(of('setup/blink'), string, 15000)).body,
      async save(setup) {
        const { body } = await post(of('setup'), setup, 20000);
        poll();
        return body;
      },
      /** Which strings know themselves where their LEDs are, { known, flat }, and to take that over. */
      maps: async () => (await ask(of('setup/maps'), 15000)).body,
      async takeMaps(which) {
        const { body } = await post(of('setup/maps'), which, 20000);
        poll();
        return body;
      },
      /** { id, name, sample }: without an id a new one; resolves to its id. `sample` (tree-choice.js) is what a
       * tree without strings begins as. */
      saveTree: async changes => (await change('tree', changes)).saved,
      /** How the tree looks in everybody's picture (shared/trees/look.js): what is given is changed. */
      saveLook: look => change('look', look),
      /** Whether other light programs may play on it: { on, port, resume } (POST api/received). */
      saveReceived: changes => change('received', changes),
      removeTree: async id => {
        await post(of('tree/remove'), { id }, 15000);
        poll();
      },
    },
  };
}
