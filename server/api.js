/* What the page can ask (docs/api/openapi.json, docs/contracts/http.md): request -> handler, see
 * http.js. Here is only what a request may contain and what it is answered; who
 * does it is in home.js, own-shows.js, play-on.js and choosing.js.
 */
import os from 'node:os';
import { find, isMeasuring } from './catalogue.js';
import { log, recentLog } from '../shared/node/log.js';
import { RATES, USUAL_RATE } from '../shared/frame-rate.js';
import { SHORTEST } from '../shared/password.js';
import { copyOf, tidyTreeChoice } from '../shared/tree-choice.js';
import { saveClip } from './clips.js';
import { FIRST_TREE } from './home.js';
import { Refused, outsideHome, takesBytes, wholeBody } from './http.js';
import { LONGEST_S, isMomentLength } from './moment.js';
import { playForAMoment, playOn, switchAll } from './play-on.js';
import { isBrightness } from './brightness.js';
import { isPort } from './received.js';
import { isDevice } from './sound-port.js';
import { cookieFor, setPassword } from './password.js';
import { settingsRequests } from './settings-restore.js';
import { meanwhile } from './timetable.js';
import { arePieces, isSensitivity } from './tree-sound.js';

const MOST_NUMBERS = 2000;
const isObject = value => !!value && typeof value === 'object' && !Array.isArray(value);
/** For the measuring patterns, whose settings have no range: numbers and lists of numbers, nothing deeper. */
const isPlain = params => Object.values(params).every(value => {
  if (Array.isArray(value)) return value.length <= MOST_NUMBERS && value.every(Number.isFinite);
  return typeof value === 'boolean' || Number.isFinite(value);
});
const isFileName = id => /^[\w-]+$/.test(id);
function need(isFine, status, error) {
  if (!isFine) throw new Refused(status, error);
}

/** Does it for all of them, also if one is an error; that is told afterwards. */
function eachOf(targets, act) {
  const errors = [];
  for (const target of targets) {
    try {
      act(target);
    } catch (e) {
      errors.push(e);
    }
  }
  if (errors.length) throw errors[0];
}

/** What can come to a page by itself (message-stream.js). */
const TOPICS = ['pictures', 'heard', 'sound'];

/**
 * Every handler gets { body, req, res, url, tree, targets, encrypted }: `tree` is the one the request
 * is about, `targets` that one or all of them, `encrypted` whether the browser came over https.
 *
 * home, store   lasting-home.js, store.js
 * player        what plays on the lights (docs/architecture/player-api.md)
 * version, page of the program, and of its page (page-version.js)
 * plays         whether the lights are played from here
 * link          the connection to Home Assistant (home-assistant/link.js)
 * filmFolder    where the clips of the built-in effects go; null: nobody films them now
 *
 * Returns the function that finds the handler of a request such as 'POST show'. Whoever adds one describes it
 * in docs/api/openapi.json; a test says so, too.
 */
export function openApi({ home, player, store, version, page, plays, link, filmFolder }) {
  /** For the page: all trees, also those that could not be opened. */
  function aboutTree({ id, name = '' }) {
    const tree = home.treeOf(id);
    if (!tree) return { id, name, real: false, timetable: false, failed: true };
    const strings = tree.strings();
    return {
      id, name,
      strings: strings.length,
      leds: strings.reduce((sum, string) => sum + (string.leds || 0), 0),
      real: strings.some(string => string.driver !== 'simulated'),
      timetable: tree.hasTimetable(),
    };
  }
  /** What the page is told about a tree. With one tree there is no word about others. */
  function state(tree) {
    const listed = home.listed();
    return {
      version, page,
      ...tree.state(),
      flashing: home.mayFlash(),
      fps: home.fps(),
      ...home.own.state(tree.playing()?.effect),
      players: plays,
      password: !!store.read('settings').password,
      home_assistant: process.env.TREE_HOME_ASSISTANT || null,
      clips: home.own.clips(),
      ...(listed.length > 1 && { tree: tree.id, trees: listed.map(aboutTree) }),
    };
  }
  /** For a bug report. */
  function logText() {
    const system = `${os.type()} ${os.release()} ${os.arch()}`;
    return `version ${version}, Node ${process.version}, ${system}\n\n${recentLog()}`;
  }
  /** After a request that made something: its id, and the state. */
  const saved = (tree, id) => ({ ...state(tree), saved: id });

  const requests = {
    ...link.requests,
    ...settingsRequests({ home, player, store, version, plays, link }),
    'GET state': ({ tree }) => state(tree),
    'GET layout': ({ tree }) => tree.layout(),
    'GET log': logText,

    // ----------------------------------------------------------- what is on
    async 'POST show'({ body: { id, params = {}, go_on: goOn }, tree, targets }) {
      const show = id === null ? null : find(id);
      need(show || id === null, 400, 'unknown effect');
      need(isObject(params) && (!isMeasuring(id) || isPlain(params)), 400, 'params');
      await playOn(home, targets, show, params, { goOn: goOn === true });
      return state(tree);
    },
    /** An effect, a brightness or both for so many seconds, and then back; 0: back now. */
    async 'POST moment'({ body: { id, params = {}, brightness, seconds }, tree, targets }) {
      need(seconds === 0 || isMomentLength(seconds), 400, `seconds is 1 to ${LONGEST_S}, or 0`);
      if (seconds === 0) {
        for (const target of targets) target.endMoments();
        return state(tree);
      }
      const show = id === undefined ? undefined : find(id);
      need(id === undefined || (show && !isMeasuring(id)), 400, 'unknown effect');
      need(isObject(params), 400, 'params');
      need(brightness === undefined || isBrightness(brightness), 400, 'brightness is 5 to 100');
      await playForAMoment(home, targets, { show, changes: params, brightness, seconds });
      return state(tree);
    },
    async 'POST lights'({ body: { on, brightness, flashing, fps }, tree, targets }) {
      need(fps === undefined || RATES.includes(fps), 400, `fps is one of ${RATES.join(', ')}`);
      if (brightness !== undefined) {
        need(isBrightness(brightness), 400, 'brightness is 5 to 100');
        eachOf(targets, target => target.setBrightness(brightness));
      }
      if (flashing !== undefined) await home.allowFlashing(!!flashing);
      if (fps !== undefined) home.setFps(fps);
      if (on !== undefined) switchAll(targets, !!on);
      return state(tree);
    },
    'POST rotate'({ body: { on, group }, tree }) {
      need(home.own.book.group(group), 400, 'unknown group');
      tree.rotate(!!on, group);
      log('rotation', on ? 'on' : 'off');
      return state(tree);
    },
    'POST next'({ tree }) {
      tree.next();
      return state(tree);
    },
    'POST timetable'({ body: { on, slots, slot, remove, was, follow, copy }, tree }) {
      const other = was ? meanwhile(tree.slots(), was, slot) : null;
      if (other) throw new Refused(409, 'changed meanwhile', other);
      const wanted = { on, slots: copy === undefined ? slots : home.treeOf(copy)?.slots() ?? null, slot, remove };
      const isChange = Object.values(wanted).some(change => change !== undefined);
      if (isChange) need(tree.setTimetable(wanted), 400, 'these times make no sense');
      if (follow) tree.followTimetable();
      return state(tree);
    },
    /** Whether other light programs may send pictures; `resume`: although somebody chose a show. */
    'POST received'({ body: { on, port, resume }, tree }) {
      need(on === undefined || typeof on === 'boolean', 400, 'on');
      need(port === undefined || isPort(port), 400, 'port');
      tree.setReceived({ on, port, resume: resume === true });
      return state(tree);
    },
    /** Which microphone device the effects that move to sound follow. */
    'POST microphone'({ body: { sensitivity, device }, tree }) {
      need(sensitivity === undefined || isSensitivity(sensitivity), 400, 'sensitivity is -1 to 1');
      need(device === undefined || device === null || isDevice(device), 400, 'device');
      tree.setMicrophone({ ...(sensitivity !== undefined && { sensitivity }), ...(device !== undefined && { device }) });
      return state(tree);
    },
    /** What the microphone of a page hears, for the same effects: how loud it is, never sound. */
    'POST sound'({ body: { listener, made_s: made, pieces, over }, tree, targets }) {
      need(typeof listener === 'string' && /^[\w-]{1,40}$/.test(listener), 400, 'listener');
      if (over === true) {
        for (const target of targets) target.endPage(listener);
        return { by: null };
      }
      need(Number.isFinite(made) && arePieces(pieces), 400, 'pieces');
      for (const target of targets) if (target !== tree) target.hearPage({ listener, made_s: made, pieces });
      return { by: tree.hearPage({ listener, made_s: made, pieces }) };
    },
    // Pictures of what somebody is writing, never the code.
    'POST live/begin': ({ tree }) => tree.live.begin(),
    'POST live/pictures': takesBytes(async ({ req, tree, url }) => {
      // No website can send this kind without asking first, and it would be refused.
      if (req.headers['content-type'] !== 'application/octet-stream') {
        req.resume();
        throw new Refused(415, 'send the bytes of the pictures');
      }
      const from = Number(url.searchParams.get('from') ?? NaN);
      return tree.live.pictures(req.headers['live-token'], from, await wholeBody(req));
    }),
    /** What covers the show on the lights, what its effect moves to, and what the microphone devices say: as it comes, or with `one` only the
     * newest. */
    'GET stream'({ tree, url }) {
      const asked = url.searchParams.get('what')?.split(',') ?? [], fps = Number(url.searchParams.get('fps') ?? USUAL_RATE);
      need(asked.length && asked.every(name => TOPICS.includes(name)), 400, `what is one or more of ${TOPICS.join(', ')}`);
      need(fps >= 1 && fps <= USUAL_RATE, 400, `fps is 1 to ${USUAL_RATE}`);
      // Only the computer that plays the lights listens to the devices.
      need(plays || !asked.includes('sound'), 409, 'no players');
      return home.watch({ tree, what: [...new Set(asked)], fps, isOne: url.searchParams.has('one') });
    },
    'POST live/stop': ({ body: { token }, tree }) => tree.live.stop(token),

    // ----------------------------------------------------- what somebody made
    'POST favourite'({ body: { id, on, group }, tree }) {
      need(home.own.star(id, !!on, group), 400, 'unknown effect or group');
      return state(tree);
    },
    'POST group'({ body, tree }) {
      const id = home.own.book.saveGroup(body);
      need(id, 400, 'a group needs a name and known shows');
      return saved(tree, id);
    },
    'POST profile'({ body, tree }) {
      const id = home.own.saveProfile(body);
      need(id, 400, 'a profile needs a name and a known effect');
      return saved(tree, id);
    },
    'POST recipe'({ body, tree }) {
      const id = home.own.saveRecipe(body);
      need(id, 400, 'not a good recipe');
      return saved(tree, id);
    },
    'POST remove'({ body: { id }, tree }) {
      need(home.own.remove(id), 400, 'nothing to remove');
      return state(tree);
    },
    'POST clip': takesBytes(({ req, res, url }) => {
      const id = url.searchParams.get('id') || '';
      if (home.own.has(id) && isFileName(id)) return home.own.saveClip({ req, res }, id);
      need(find(id), 400, 'unknown effect');
      // The clips that come with the program are filmed by its developers (tools/record-clips.js).
      need(filmFolder, 403, 'start the server with --film for that');
      return saveClip({ req, res }, id, filmFolder);
    }),

    // ------------------------------------------------------------- the trees
    'POST look'({ body, tree }) {
      need(tree.setLook(body), 400, 'look');
      return state(tree);
    },
    async 'POST tree'({ body: { id, name, sample }, tree }) {
      if (id === undefined) {
        need(home.hasRoom(), 409, 'too many trees');
        const added = home.add(name ?? '', sample === undefined ? null : copyOf(tidyTreeChoice(sample)));
        need(added, 500, 'failed');
        return saved(tree, added.id);
      }
      need(home.listed().some(one => one.id === id), 400, 'unknown tree');
      // The sample first: if it is refused, the name stays as it was, too.
      if (sample !== undefined) {
        const empty = home.treeOf(id);
        need(empty && !empty.strings().length && !empty.isMeasured(), 409, 'it has strings, or was measured');
        await empty.become(copyOf(tidyTreeChoice(sample)));
      }
      if (name !== undefined) home.rename(id, name);
      return saved(tree, id);
    },
    async 'POST tree/remove'({ body: { id } }) {
      const tree = id === FIRST_TREE ? null : home.treeOf(id);
      need(tree, 400, 'unknown tree');
      await home.remove(tree);
      return state(home.treeOf(FIRST_TREE));
    },

    // ------------------------------------------------------------ the password
    'POST password': outsideHome(async ({ body: { password }, res, tree, encrypted }) => {
      const isLong = typeof password === 'string' && password.length >= SHORTEST;
      need(password === null || isLong, 400, `at least ${SHORTEST} characters, or null for none`);
      await setPassword(store, password);
      home.endWatching();
      log(password === null ? 'password removed' : 'password set');
      // Whoever set it stays signed in; everybody else has to sign in again.
      res.setHeader('Set-Cookie', cookieFor(store.read('settings').password, encrypted));
      return state(tree);
    }),
    'POST sign-out'({ res, encrypted }) {
      res.setHeader('Set-Cookie', cookieFor(null, encrypted));
      return { ok: true };
    },
  };

  const handlerOf = (request, tree) => requests[request] ?? tree.requests[request];
  /** All there are, such as 'POST show': for the test that compares docs/api/openapi.json with them. */
  handlerOf.known = tree => [requests, tree.requests].flatMap(Object.keys);
  return handlerOf;
}
