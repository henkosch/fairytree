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
import { KINDS, messageOf } from '../../shared/messages.js';
import livingRoom from '../../shared/trees/living_room.js';
import { openTopic } from '../lib/message-stream.js';
import { Refused, need } from '../lib/http.js';
import { Interrupted, finishedPictures, finishedStrip } from './finished.js';
import { openListeners } from './listeners.js';
import { JUMPS_S, NEEDS_S } from './on-tree.js';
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
 */
export function openLightShows({ store, version, plays, draw, find, codeOf, mayFlash, clock = now }) {
  /** What plays, or is just being made ready, or null:
   *   id, name, seconds, song   of the show; the song as { key, seconds }, or null
   *   phase                     'making' its pictures, 'loading' the song, 'playing', or 'paused'
   *   starts_s, from_s          the moment of the first picture, and which second of the show that is; whoever goes to
   *                             another place changes both. While it is paused, null and where it stands
   *   trees, asked              those that play it, and those it was started for: some may have gone on to something else
   *   project                   as it was read when it was started
   *   begins                    a promise: it has begun */
  let current = null;
  let isClosed = false;
  let forgotten = null;                  // the timer of one that is paused

  const listeners = openListeners({ changed: () => tell(), clock });
  const inJson = () => new TextEncoder().encode(JSON.stringify({ show: forPages(), ...listeners.state() }));
  const messageNow = () => messageOf({ kind: KINDS.lightShow, made_s: clock(), bytes: inJson() });
  const topic = openTopic({ newest: messageNow });
  function tell() {
    if (topic.count()) topic.offer(messageNow());
  }
  function forPages() {
    if (!current) return null;
    const { trees, asked, project, begins, ...show } = current;
    return { ...show, trees: trees.map(({ id }) => id) };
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
    return { project, song: project.music && await songOf(id, project.music) };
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
    if (mine.song) {
      mine.phase = 'loading';
      tell();
      await allReady(isWanted, mine.song);
      goOn();
    }
    // Somebody may have forbidden flashing, or measured the tree, while the song was loaded.
    for (const [tree, { leds, flashes_at }] of pictures) {
      needCalm({ flashes_at });
      const now_leds = (tree.layout() ?? livingRoom).strings.map(({ points }) => points.length);
      need(String(leds) === String(now_leds), 409, 'changed meanwhile');
    }
    return pictures;
  }
  function begin(mine, pictures) {
    const [first] = mine.trees, moment = first.lightShow.inStep(clock() + NEEDS_S);
    Object.assign(mine, { phase: 'playing', starts_s: moment });
    for (const tree of mine.trees) {
      const { lightShow } = tree;
      // Each is in step with its own lights: that is less than a picture apart.
      lightShow.begin(pictures.get(tree), { moment: tree === first ? moment : lightShow.inStep(moment), first: Math.round(mine.from_s * FPS) });
    }
    log(`light show ${mine.id}`);
    tell();
  }

  /** All its trees and all devices go on from this second of it, or stand still there: { from_s, isPaused }. */
  function goTo(mine, { from_s, isPaused }) {
    const first = Math.min(Math.round(from_s * FPS), Math.round(mine.seconds * FPS) - 1);
    const how = { moment: clock() + JUMPS_S, first, stands: isPaused };
    const [moment] = mine.trees.map(({ lightShow }) => lightShow.goTo(how));
    clearTimeout(forgotten);
    Object.assign(mine, { phase: isPaused ? 'paused' : 'playing', starts_s: isPaused ? null : moment, from_s: first / FPS });
    if (isPaused) forgotten = setTimeout(() => finish(mine, 'forgotten'), FORGOTTEN_MS);
    tell();
  }
  const isBegun = () => current?.phase === 'playing' || current?.phase === 'paused';
  /** Whether that is on already, and nobody has changed it since. A tree that has gone on to something else is left
   * alone, as long as another one of these plays it. */
  const isOnAlready = ({ id, project, song, trees }) => current?.id === id && current.song === song &&
    trees.some(tree => current.trees.includes(tree)) && trees.every(tree => current.asked.includes(tree)) &&
    JSON.stringify(current.project) === JSON.stringify(project);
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
      if (isOnAlready({ id, project, song, trees })) {
        if (isBegun()) return goTo(current, { from_s, isPaused: false });
        current.from_s = from_s;
        tell();
        return current.begins;
      }
      if (current) finish(current, 'chosen');
      const mine = {
        id, name: project.name, seconds: project.seconds, song, phase: 'making', starts_s: null, from_s, trees: [...trees], asked: trees, project,
      };
      current = mine;
      mine.begins = start(mine, { id, project });
      return mine.begins;
    },
    /** It stands still where it is, or at that second. */
    pause({ at_s = null } = {}) {
      if (!isBegun()) return;
      const { phase, from_s, starts_s, seconds } = current;
      need(at_s === null || at_s < seconds, 400, 'at_s');
      const passed_s = phase === 'playing' ? Math.max(0, clock() + JUMPS_S - starts_s) : 0;
      goTo(current, { from_s: at_s ?? from_s + passed_s, isPaused: true });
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
      const { id, name, phase, seconds, from_s, starts_s } = current;
      const passed_s = phase === 'playing' ? Math.max(0, clock() - starts_s) : 0;
      return { id, name, phase, seconds, at_s: Math.min(seconds, from_s + passed_s) };
    },
    /** For the pages that play the music, or show who does (lib/message-stream.js). */
    topic,
    listeners: {
      hear: listeners.hear,
      leave: listeners.leave,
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
