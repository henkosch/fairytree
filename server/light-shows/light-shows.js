/* The light shows of the home: shows written to one song, each a folder in data/shows with its project, show.json,
 * and the song (docs/contracts/light-shows.md). One plays at a time, on one tree or on all of them, and the song on every
 * page that was switched to it (listeners.js). All go by the clock of the server: they are told beforehand at which
 * moment the first picture is due, and begin the song by themselves.
 *
 *   project.js     reads the project
 *   finished.js    makes the pictures of it for a tree, and keeps them
 *   on-tree.js     plays them
 *   strip.js       makes one picture of all of them, for the list
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { now, sleep } from '../../shared/node/clock.js';
import { log } from '../../shared/node/log.js';
import { KINDS, messageOf } from '../../shared/event-messages.js';
import livingRoom from '../../shared/trees/living_room.js';
import { openTopic } from '../lib/event-channel.js';
import { Refused, need } from '../lib/http.js';
import { stampsOf } from './films.js';
import { Interrupted, finishedPictures, finishedStrip } from './finished.js';
import { openListeners } from './listeners.js';
import { JUMPS_S, NEEDS_S, STILL_S } from './on-tree.js';
import { Mistake, isName, readProject } from './project.js';

const FPS = 30;
const FOLDER = 'shows', PROJECT = 'show.json';
const LARGEST_PROJECT = 1e6;             // bytes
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
  /** What plays, or is just being made ready, or null:
   *   id, name, seconds, song   of the show; the song as { key, seconds }, or null
   *   phase                     'making' its pictures, 'loading' the song, 'playing', or 'paused'
   *   starts_s, from_s          the moment of the first picture, and which second of the show that is; whoever goes to
   *                             another place changes both. While it is paused, null and where it stands
   *   gets_song                 while it is paused: the devices are loading the song, and then it plays
   *   trees, asked              those that play it, and those it was started for: some may have gone on to something else
   *   project                   as it was read when it was started
   *   begins, hasBegun          a promise: it has begun; and whether it has
   *   stands                    whether it is to stand still when it begins: somebody only looks at a picture of it
   *   isAwaited                 whether the devices had their time to load the song
   *   turn                      another number whenever somebody wants something else of it */
  let current = null;
  let isClosed = false;
  let forgotten = null;                  // the timer of one that is paused

  const listeners = openListeners({ changed: () => tell(), presence, clock });
  const inJson = () => new TextEncoder().encode(JSON.stringify({ show: forPages(), ...listeners.state() }));
  const messageNow = () => messageOf({ kind: KINDS.lightShow, made_s: clock(), bytes: inJson() });
  const topic = openTopic({ newest: messageNow });
  function tell() {
    if (topic.count()) topic.offer(messageNow());
  }
  function forPages() {
    if (!current) return null;
    const { id, name, seconds, song, phase, starts_s, from_s, gets_song, trees } = current;
    return { id, name, seconds, song, phase, starts_s, from_s, gets_song, trees: trees.map(tree => tree.id) };
  }

  // ------------------------------------------------------------- the folders
  const folderOf = id => path.join(store.pathOf(FOLDER), id);
  async function read(id) {
    need(isName(id), 404, 'unknown light show');
    const file = path.join(folderOf(id), PROJECT);
    let text;
    try {
      const { size } = await fs.stat(file);
      if (size > LARGEST_PROJECT) throw new Mistake(PROJECT, 'this file is larger than 1 MB');
      text = await fs.readFile(file, 'utf8');
    } catch (e) {
      throw e instanceof Refused ? e : new Refused(404, 'unknown light show');
    }
    const project = readProject(text, { id, find, codeOf });
    // With the stamps it is another project whenever a film is another one.
    const films = await stampsOf(project, folderOf(id));
    return { project: { ...project, films }, song: project.music && await songOf(id, project.music) };
  }
  /** `key` is another one whenever the file is another one. */
  async function songOf(id, music) {
    try {
      const { size, mtimeMs } = await fs.stat(path.join(folderOf(id), music));
      return `${id}-${size.toString(36)}-${Math.round(mtimeMs).toString(36)}`;
    } catch (e) {
      throw new Mistake('music', `there is no file ${JSON.stringify(music)} beside show.json`);
    }
  }
  /** One line of the list. A show with a mistake is there, too, and says what it is. */
  async function listed(id) {
    try {
      const { project: { name, seconds, music } } = await read(id);
      return { id, name, seconds, music: music !== null, mistake: null };
    } catch (e) {
      if (!(e instanceof Mistake)) return null;
      return { id, name: { en: id }, seconds: null, music: false, mistake: e.more };
    }
  }

  // ----------------------------------------------------------------- playing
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
  /** Whatever interrupts one that is to be played gives way the next time. */
  async function picturesFor(project, how) {
    try {
      return await finishedPictures(project, how);
    } catch (e) {
      if (e instanceof Interrupted) return picturesFor(project, how);
      throw e;
    }
  }
  async function prepare(mine, { id, project }) {
    const isWanted = () => current === mine;
    const goOn = () => need(isWanted(), 409, 'changed meanwhile');
    const pictures = new Map();
    for (const tree of [...mine.trees]) {
      const made = await picturesFor(project, {
        folder: folderOf(id),
        treeId: tree.id,
        layout: tree.layout() ?? livingRoom,
        version,
        // Nobody may be interrupted for one that is not wanted any more.
        draw: (...show) => {
          goOn();
          return draw(...show);
        },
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
      const now_leds = (tree.layout() ?? livingRoom).strings.map(({ points }) => points.length);
      need(String(leds) === String(now_leds), 409, 'changed meanwhile');
    }
    return pictures;
  }
  /** At which second of it the lights are, or will be at that moment. */
  function placeOf({ phase, from_s, starts_s, seconds }, moment = clock()) {
    return phase === 'playing' ? Math.min(seconds, from_s + Math.max(0, moment - starts_s)) : from_s;
  }
  /** The number of the picture at a second of it. */
  const pictureAt = ({ seconds }, second) => Math.min(Math.round(second * FPS), Math.round(seconds * FPS) - 1);
  /** The number of the picture that is seen while it stands at `first`. A show that comes out of the dark is dark at its
   * very beginning, and a dark tree looks like a fault: there it is the first picture after the opening. */
  function standingAt(mine, first) {
    if (first > 0) return first;
    const { opening_s, scenes: [{ melt_s }] } = mine.project;
    return pictureAt(mine, Math.max(opening_s, melt_s));
  }
  function begin(mine, pictures) {
    const { stands, trees } = mine, [one] = trees, first = pictureAt(mine, mine.from_s);
    const soonest = stands ? Math.max(...trees.map(({ lightShow }) => lightShow.soonest())) : clock() + NEEDS_S;
    const moment = one.lightShow.inStep(soonest), from = stands ? standingAt(mine, first) : first;
    for (const tree of trees) {
      const { lightShow } = tree;
      // Each is in step with its own lights: that is less than a picture apart.
      lightShow.begin(pictures.get(tree), { moment: tree === one ? moment : lightShow.inStep(moment), first: from, stands });
    }
    log(`light show ${mine.id}${stands ? ', standing still' : ''}`);
    mine.hasBegun = true;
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
    const first = pictureAt(mine, from_s), moment = clock() + (isQuick ? STILL_S : JUMPS_S);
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
  /** Whether that is on, or about to be. A tree that has gone on to something else is left alone, as long as another one
   * of these plays it. */
  const isOn = ({ id, trees }) => current?.id === id && trees.some(tree => current.trees.includes(tree)) &&
    trees.every(tree => current.asked.includes(tree));
  /** And nobody has changed it since. */
  const isUnchanged = ({ project, song }) => current.song === song && JSON.stringify(current.project) === JSON.stringify(project);
  /** Resolves when it has begun, or stands. Whatever was on before is over at once. */
  function putOn({ id, project, song, from_s, trees, stands }) {
    if (current) finish(current, 'chosen');
    const { name, seconds } = project;
    const mine = {
      id, name, seconds, song, phase: 'making', starts_s: null, from_s,
      gets_song: false, trees: [...trees], asked: trees, project, hasBegun: false, stands, isAwaited: false, turn: 0,
    };
    current = mine;
    mine.begins = start(mine, { id, project });
    return mine.begins;
  }
  /** Another picture of the one that is on. One that is just being made ready begins there. */
  function look(at_s) {
    need(at_s < current.seconds, 400, 'at_s');
    if (current.hasBegun) return goTo(current, { from_s: at_s, stands: true, isQuick: true });
    current.from_s = at_s;
    return current.begins;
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

  // --------------------------------------------------------- one picture of it
  /** For one that was not made yet its pictures are made now. A show that somebody wants to see goes before. */
  async function makeStrip({ id, tree }) {
    const { project } = await read(id), layout = tree.layout() ?? livingRoom;
    const isFree = () => !isClosed && current?.phase !== 'making';
    while (!isClosed && !isFree()) await sleep(LOOK_MS);
    need(!isClosed, 409, 'changed meanwhile');
    try {
      return await finishedStrip(project, { folder: folderOf(id), treeId: tree.id, layout, version, draw, isFree });
    } catch (e) {
      if (e instanceof Interrupted) return makeStrip({ id, tree });
      throw e;
    }
  }
  let lastStrip = Promise.resolve();     // one after the other

  return {
    /** All of them, by their names of folders. */
    async list() {
      const names = await fs.readdir(store.pathOf(FOLDER)).catch(() => []);
      return (await Promise.all(names.filter(isName).sort().map(listed))).filter(Boolean);
    },
    /** The whole show as one picture, for that tree: the bytes of a PNG. */
    strip(what) {
      const mine = lastStrip.then(() => makeStrip(what));
      lastStrip = mine.catch(() => {});
      return mine;
    },
    /** Plays one on these trees, from a second of it on. Resolves when it is known when it begins: its pictures are made
     * by then. One that is on already goes on from there, or begins there. */
    async play({ id, from_s = 0, trees }) {
      need(plays, 409, 'no players');
      const { project, song } = await read(id);
      need(!listeners.isMeasuring(), 409, 'beeping');
      need(from_s < project.seconds, 400, 'from_s');
      if (!isOn({ id, trees }) || !isUnchanged({ project, song })) return putOn({ id, project, song, from_s, trees, stands: false });
      if (current.hasBegun) return goOnFrom(current, from_s);
      Object.assign(current, { from_s, stands: false });
      tell();
      return current.begins;
    },
    /** One picture of it on these trees, where it stands still then: for somebody who moves through it, many times a
     * second. So one that is on is not read anew. */
    async still({ id, at_s, trees }) {
      need(plays, 409, 'no players');
      if (isOn({ id, trees })) return look(at_s);
      const { project, song } = await read(id);
      need(!listeners.isMeasuring(), 409, 'beeping');
      need(at_s < project.seconds, 400, 'at_s');
      // Somebody else may have been quicker.
      if (isOn({ id, trees })) return look(at_s);
      return putOn({ id, project, song, from_s: at_s, trees, stands: true });
    },
    /** It stands still where it is. */
    pause() {
      if (!current?.hasBegun) return;
      goTo(current, { from_s: placeOf(current, clock() + JUMPS_S), stands: true });
    },
    stop() {
      if (current) finish(current, 'stopped');
    },
    /** The file of the song of a show. */
    async song(id) {
      const { project: { music } } = await read(id);
      need(music, 404, 'no music');
      return path.join(folderOf(id), music);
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
      if (current) finish(current, 'closed');
      listeners.close();
    },
  };
}
