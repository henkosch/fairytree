/* The light shows of the home: shows written to one song, each a folder in data/shows with its project, show.json,
 * and the song (docs/contracts/light-shows.md). One plays at a time, on one tree or on all of them, and the song on every
 * page that was switched to it (listeners.js). All go by the clock of the server: they are told beforehand at which
 * moment the first picture is due, and begin the song by themselves.
 *
 *   folders.js     finds and reads the shows
 *   finished.js    makes the pictures of it for a tree, and keeps them
 *   on-tree.js     plays them
 *   strips.js      makes one picture of all of them, for the list
 */
import { now, sleep } from '../../shared/node/clock.js';
import { log } from '../../shared/node/log.js';
import { KINDS, jsonBytes, messageOf } from '../../shared/event-messages.js';
import livingRoom from '../../shared/trees/living_room.js';
import { openTopic } from '../lib/event-channel.js';
import { Refused, need } from '../lib/http.js';
import { Interrupted, finishedPictures } from './finished.js';
import { openFolders } from './folders.js';
import { openListeners } from './listeners.js';
import { JUMPS_S, NEEDS_S, STILL_S } from './on-tree.js';
import { openStrips } from './strips.js';

const FPS = 30;
/** The devices get so long to load the song. Who needs longer comes in later, at the right place. */
const LOADS_S = 15;
const LOOK_MS = 100;
/** One that stands still for so long was forgotten: it is over. */
const FORGOTTEN_MS = 600000;

/**
 * store, version   the home's files, and which program this is
 * plays            whether the lights are played from here
 * draw(show, layout)   makes the pictures (docs/architecture/player-api.md)
 * find, codeOf     the catalogue, and the text of an own effect
 * mayFlash()       whether anything may flash
 * presence         which pages are there (lib/presence.js)
 */
export function openLightShows({ store, version, plays, draw, find, codeOf, mayFlash, presence, clock = now }) {
  /** What plays, or is just being made ready, or null. How it goes from one phase to the next:
   *
   *   phase     on the lights          then
   *   making    what was on before     loading; playing, if it has no song; paused, if somebody only looks (`stands`)
   *   loading   what was on before     playing, when the devices have the song or had their time
   *   playing   the show               paused, by whoever stops it or moves through it
   *   paused    one picture of it      playing, when somebody wants that. If the devices had no time for the song yet
   *                                    (`isAwaited`) they get it first, and it `gets_song` meanwhile
   *
   *   id, name, seconds, song   of the show; the song by its key, or null
   *   starts_s, from_s          while it plays: the moment of the first picture, and which second of the show that is.
   *                             Before that, null and where it is to begin; while it is paused, null and where it stands
   *   trees, asked              those that play it, and those it was started for: some may have gone on to something else
   *   project                   as it was read when it was started
   *   begun                     a promise: it plays, or stands
   *   turn                      another number whenever somebody wants something else of it */
  let current = null;
  let isClosed = false;
  let forgotten = null;                  // the timer of one that is paused

  const folders = openFolders({ store, find, codeOf });
  const strips = openStrips({ folders, version, draw, isInTheWay: () => current?.phase === 'making' });
  const listeners = openListeners({ changed: () => tell(), presence, clock });
  const state = () => ({ show: forPages(), ...listeners.state() });
  const messageNow = () => messageOf({ kind: KINDS.lightShow, made_s: clock(), bytes: jsonBytes(state()) });
  const topic = openTopic({ newest: messageNow });
  function tell() {
    if (topic.count()) topic.offer(messageNow());
  }
  function forPages() {
    if (!current) return null;
    const { id, name, seconds, song, phase, starts_s, from_s, gets_song, trees } = current;
    return { id, name, seconds, song, phase, starts_s, from_s, gets_song, trees: trees.map(tree => tree.id) };
  }

  // ----------------------------------------------------------------- playing
  const layoutOf = tree => tree.layout() ?? livingRoom;
  const hasBegun = ({ phase }) => phase === 'playing' || phase === 'paused';
  function finish(mine, why) {
    if (current !== mine) return;
    current = null;
    clearTimeout(forgotten);
    for (const { lightShow } of mine.trees) lightShow.end(why);
    tell();
  }
  /** Something else was put on one of its trees. When none is left, the music ends, too. */
  function leave(mine, tree, why) {
    mine.trees = mine.trees.filter(one => one !== tree);
    if (!mine.trees.length) finish(mine, why);
    else if (current === mine) tell();
  }
  async function allReady(isWanted, key) {
    const until = clock() + LOADS_S;
    while (isWanted() && !listeners.areReady(key) && clock() < until) await sleep(LOOK_MS);
  }
  function needCalm({ flashes_at }) {
    if (flashes_at !== null && !mayFlash()) throw new Refused(403, 'flashing', { at_s: flashes_at });
  }
  /** Whatever interrupts one that is to be played gives way the next time; but then it still has to be wanted. */
  async function picturesFor(project, how) {
    try {
      return await finishedPictures(project, how);
    } catch (e) {
      if (e instanceof Interrupted && how.isFree()) return picturesFor(project, how);
      throw e;
    }
  }
  async function prepare(mine, { id, project }) {
    const isWanted = () => current === mine;
    const goOn = () => need(isWanted(), 409, 'changed meanwhile');
    const pictures = new Map();
    for (const tree of [...mine.trees]) {
      const made = await picturesFor(project, {
        folder: folders.folderOf(id),
        treeId: tree.id,
        layout: layoutOf(tree),
        version,
        draw,
        isFree: isWanted,
        making: () => log(`making the pictures of the light show ${id} for tree ${tree.id}`),
      }).finally(goOn);
      needCalm(made);
      pictures.set(tree, made);
    }
    if (mine.song && !mine.stands) {
      mine.phase = 'loading';
      tell();
      await allReady(isWanted, mine.song);
      goOn();
      mine.isAwaited = true;
    }
    // Somebody may have forbidden flashing, or measured the tree, while the song was loaded.
    for (const [tree, { leds, flashes_at }] of pictures) {
      needCalm({ flashes_at });
      const now_leds = layoutOf(tree).strings.map(({ points }) => points.length);
      need(String(leds) === String(now_leds), 409, 'changed meanwhile');
    }
    return pictures;
  }
  /** At which second of it the lights are, or will be at that moment. */
  function placeOf({ phase, from_s, starts_s, seconds }, moment = clock()) {
    return phase === 'playing' ? Math.min(seconds, from_s + Math.max(0, moment - starts_s)) : from_s;
  }
  /** The number of the picture at a second of it. */
  const numberAt = ({ seconds }, second) => Math.min(Math.round(second * FPS), Math.round(seconds * FPS) - 1);
  /** The number of the picture that is seen while it stands at `first`. A show that comes out of the dark is dark at its
   * very beginning, and a dark tree looks like a fault: there it is the first picture after the opening. */
  function standingAt(mine, first) {
    if (first > 0) return first;
    const { opening_s, scenes: [{ melt_s }] } = mine.project;
    return numberAt(mine, Math.max(opening_s, melt_s));
  }
  function begin(mine, pictures) {
    const { stands, trees } = mine, [one] = trees, first = numberAt(mine, mine.from_s);
    const soonest = stands ? Math.max(...trees.map(({ lightShow }) => lightShow.soonest())) : clock() + NEEDS_S;
    const moment = one.lightShow.inStep(soonest), from = stands ? standingAt(mine, first) : first;
    for (const tree of trees) {
      const { lightShow } = tree;
      // Each is in step with its own lights: that is less than a picture apart.
      lightShow.begin(pictures.get(tree), { moment: tree === one ? moment : lightShow.inStep(moment), first: from, stands });
    }
    log(`light show ${mine.id}${stands ? ', standing still' : ''}`);
    tellPlace(mine, { moment, first, stands });
  }
  /** From `moment` on it plays from picture `first` on, or stands still there. */
  function tellPlace(mine, { moment, first, stands, gets_song = false }) {
    clearTimeout(forgotten);
    if (stands) forgotten = setTimeout(() => finish(mine, 'forgotten'), FORGOTTEN_MS);
    Object.assign(mine, { phase: stands ? 'paused' : 'playing', starts_s: stands ? null : moment, from_s: first / FPS, gets_song });
    tell();
  }

  /** All its trees and all devices go on from this second of it, or stand still there. `isQuick`: somebody moves through
   * it, and there is more to come. */
  function goTo(mine, { from_s, stands = false, isQuick = false, gets_song = false }) {
    mine.turn++;
    const first = numberAt(mine, from_s), moment = clock() + (isQuick ? STILL_S : JUMPS_S);
    const how = { moment, first: stands ? standingAt(mine, first) : first, stands, isQuick };
    const [begins] = mine.trees.map(({ lightShow }) => lightShow.goTo(how));
    tellPlace(mine, { moment: begins, first, stands, gets_song });
  }
  /** It plays from this second of it on. If somebody has only looked at pictures of it so far, the devices get their time
   * to load the song now. Meanwhile it stands there and is paused as before: whoever goes by the phase must not think
   * that it is over. */
  async function goOnFrom(mine, from_s) {
    if (mine.song && !mine.isAwaited && !listeners.areReady(mine.song)) {
      goTo(mine, { from_s, stands: true, gets_song: true });
      const { turn } = mine, isWanted = () => current === mine && mine.turn === turn;
      await allReady(isWanted, mine.song);
      need(isWanted(), 409, 'changed meanwhile');
    }
    mine.isAwaited = true;
    goTo(mine, { from_s });
  }
  /** Whether that is on, or about to be, on one of these trees at least. */
  const isStillOn = ({ id, trees }) => current?.id === id && trees.some(tree => current.trees.includes(tree));
  /** Whether it is on, and only has to go on. A tree that has gone on to something else is left alone, as long as another
   * one of these plays it. */
  const isOn = ({ id, trees }) => isStillOn({ id, trees }) && trees.every(tree => current.asked.includes(tree));
  /** Whoever only wants to go on with a show (`begins` is false) does not put it on again: if it is not on any more,
   * somebody has chosen something else. */
  const needOn = ({ id, begins, trees }) => need(begins || isStillOn({ id, trees }), 409, 'changed meanwhile');
  /** And nobody has changed it since. */
  const isUnchanged = ({ project, song }) => current.song === song && JSON.stringify(current.project) === JSON.stringify(project);
  /** Resolves when it has begun, or stands. Whatever was on before is over at once. */
  function putOn({ id, project, song, from_s, trees, stands }) {
    need(!isClosed, 409, 'changed meanwhile');
    if (current) finish(current, 'chosen');
    const { name, seconds } = project;
    const mine = {
      id, name, seconds, song, phase: 'making', starts_s: null, from_s,
      gets_song: false, trees: [...trees], asked: trees, project, stands, isAwaited: false, turn: 0,
    };
    current = mine;
    mine.begun = start(mine, { id, project });
    return mine.begun;
  }
  /** Another picture of the one that is on. One that is just being made ready begins there. */
  function showStill(at_s) {
    need(at_s < current.seconds, 400, 'at_s');
    if (hasBegun(current)) return goTo(current, { from_s: at_s, stands: true, isQuick: true });
    current.from_s = at_s;
    return current.begun;
  }
  async function start(mine, { id, project }) {
    try {
      for (const tree of mine.asked) need(tree.lightShow.reserve(why => leave(mine, tree, why)), 409, 'measuring');
      tell();
      begin(mine, await prepare(mine, { id, project }));
    } catch (e) {
      finish(mine, 'failed');
      throw e;
    }
  }

  return {
    list: folders.list,
    song: folders.songFile,
    strip: strips.strip,
    /** Plays one on these trees, from a second of it on. Resolves when it is known when it begins: its pictures are made
     * by then. One that is on already goes on from there, or begins there; if it does not `begin`, only such a one does. */
    async play({ id, from_s = 0, begins = true, trees }) {
      need(plays, 409, 'no players');
      const { project, song } = await folders.read(id);
      need(!listeners.isMeasuring(), 409, 'beeping');
      need(from_s < project.seconds, 400, 'from_s');
      needOn({ id, begins, trees });
      if (!isOn({ id, trees }) || !isUnchanged({ project, song })) return putOn({ id, project, song, from_s, trees, stands: false });
      if (hasBegun(current)) return goOnFrom(current, from_s);
      Object.assign(current, { from_s, stands: false });
      tell();
      return current.begun;
    },
    /** One picture of it on these trees, where it stands still then: for somebody who moves through it, many times a
     * second. So one that is on is not read anew. One that is not on needs `begins`. */
    async still({ id, at_s, begins = false, trees }) {
      need(plays, 409, 'no players');
      needOn({ id, begins, trees });
      if (isOn({ id, trees })) return showStill(at_s);
      const { project, song } = await folders.read(id);
      need(!listeners.isMeasuring(), 409, 'beeping');
      need(at_s < project.seconds, 400, 'at_s');
      // Somebody else may have been quicker.
      if (isOn({ id, trees })) return showStill(at_s);
      needOn({ id, begins, trees });
      return putOn({ id, project, song, from_s: at_s, trees, stands: true });
    },
    /** It stands still where it is. */
    pause() {
      if (!current || !hasBegun(current)) return;
      goTo(current, { from_s: placeOf(current, clock() + JUMPS_S), stands: true });
    },
    stop() {
      if (current) finish(current, 'stopped');
    },
    /** What plays on a tree, for its state: { id, name, phase, seconds, at_s }, or null. */
    on(tree) {
      if (!current?.trees.some(({ id }) => id === tree.id)) return null;
      const { id, name, phase, seconds } = current;
      return { id, name, phase, seconds, at_s: placeOf(current) };
    },
    /** For the pages that play the music, or show who does (lib/event-channel.js). */
    topic,
    listeners: {
      hear: listeners.hear,
      set: listeners.set,
      measure() {
        need(!current, 409, 'playing');
        return listeners.measure();
      },
    },
    close() {
      isClosed = true;
      strips.close();
      if (current) finish(current, 'closed');
      listeners.close();
    },
  };
}
