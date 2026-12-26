/* The finished pictures of a light show for one tree: a file beside its project, like a video, only that it holds the
 * colours of the LEDs. It is made when it is needed for the first time, and again when anything has changed that
 * is to be seen in it: the project, the song, a film, an own effect, where the LEDs are, or the program.
 *
 * The file is a line of JSON, { key, leds, count, flashes_at }, and then r, g, b of every LED, string after string,
 * picture after picture, 30 for each second. Beside it lies the whole show as one picture, a PNG (strip.js).
 */
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { log } from '../../shared/node/log.js';
import { filmColoursOf, hashOfFilms } from './films.js';
import { Mistake } from './project.js';
import { SILENT_BEFORE_S, hearSilence, hearSong } from './song.js';
import { stripPng } from './strip.js';

const FOLDER = 'finished';
/** No show may need more: 20 minutes with 550 LEDs do, or 11 with 1000. While it is made the computer needs four times
 * as much memory. */
const MOST_BYTES = 60e6;
const LINE_END = 10;
/** By their files: { key, pictures, wantedBy }, a promise of them, and isFree() of everybody who waits for them. */
const beingMade = new Map();

/** Another show had to be made at once, and this one was given up for it. */
export class Interrupted extends Error {}

const hashOf = (...parts) => parts.reduce((hash, part) => hash.update(part), createHash('sha256')).digest('hex');

/** The file, as { key, leds, count, flashes_at, rgb }; null if there is none, or not a whole one. */
async function read(file) {
  try {
    const all = await fs.readFile(file), end = all.indexOf(LINE_END), rgb = all.subarray(end + 1);
    const head = JSON.parse(all.toString('utf8', 0, end));
    const size = 3 * head.leds.reduce((sum, n) => sum + n, 0) * head.count;
    return rgb.length === size ? { ...head, rgb } : null;
  } catch (e) {
    return null;
  }
}
/** If the disk is full the show plays all the same, and is made again the next time. */
async function keep(file, parts) {
  const beside = `${file}.${randomUUID()}.new`;
  try {
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(beside, parts.map(part => Buffer.from(part)));
    await fs.rename(beside, file);
  } catch (e) {
    log('the finished light show cannot be kept:', e.message);
    await fs.rm(beside, { force: true }).catch(() => {});
  }
}

/** What the scenes hear: { music, silence }, each only if one of them does. */
async function soundsOf({ scenes, seconds }, song) {
  const isHeard = name => scenes.some(({ sound }) => sound === name);
  return {
    ...(isHeard('music') && { music: await hearSong(song, seconds) }),
    ...(isHeard('silence') && { silence: await hearSilence(seconds) }),
  };
}
/** What second of its sound belongs to second 0 of the show: the silence begins with each scene anew. */
const soundOf = ({ sound, at }) => sound && { name: sound, offset_s: sound === 'silence' ? SILENT_BEFORE_S - at : 0 };

/** What decides how it looks, as `key`, and where it is kept: `place` is the name of its files without their ending. */
async function aboutIt({ name, music, filmStamps, ...seen }, { folder, treeId, layout, version }) {
  const song = music && path.join(folder, music), isSongSeen = seen.scenes.some(({ sound }) => sound === 'music');
  const key = hashOf(JSON.stringify([version, layout, seen]), isSongSeen ? await fs.readFile(song) : '', await hashOfFilms(seen, folder));
  return { seen, song, key, place: path.join(folder, FOLDER, `tree-${treeId}`) };
}
/**
 * The pictures of a project (project.js) for a tree: those that are kept, or new ones.
 *   folder, treeId   of the show, and whose they are
 *   layout, version  where the LEDs of that tree are, and which program this is
 *   draw(show, layout)   the player's (docs/architecture/player-api.md)
 *   isFree()         false if nobody waits for them any more, or something more urgent is being drawn: then this one is
 *                    Interrupted, unless somebody else waits for it, too
 *   making()         is called if they have to be made, for that takes a while
 * Resolves to { key, leds, count, rgb, flashes_at }. A Mistake if an effect makes one, or Interrupted.
 */
export async function finishedPictures(project, how) {
  const { layout, draw, isFree = () => true, making = () => {} } = how;
  const { seen, song, key, place } = await aboutIt(project, how), file = `${place}.pictures`;
  const kept = await read(file);
  if (kept?.key === key) return kept;
  // Whoever stops a show and starts it again waits for the same pictures.
  const underWay = beingMade.get(file);
  if (underWay?.key === key) {
    underWay.wantedBy.push(isFree);
    try {
      return await underWay.pictures;
    } catch (e) {
      if (!(e instanceof Interrupted) || !isFree()) throw e;
      return finishedPictures(project, how);
    }
  }
  making();
  const mine = { key, wantedBy: [isFree] };
  const goOn = () => {
    if (!mine.wantedBy.some(isFreeNow => isFreeNow())) throw new Interrupted();
  };
  mine.pictures = make(seen, { key, file, folder: how.folder, song, layout, draw, goOn });
  beingMade.set(file, mine);
  try {
    return await mine.pictures;
  } finally {
    if (beingMade.get(file) === mine) beingMade.delete(file);
  }
}
/** The whole show as one picture, the bytes of a PNG: the kept one, or a new one, for which the pictures are needed. `how`
 * as above. */
export async function finishedStrip(project, how) {
  const { key, place } = await aboutIt(project, how), file = `${place}.png`;
  const kept = await fs.readFile(file).catch(() => null);
  if (kept?.includes(key)) return kept;
  const png = await stripPng(await finishedPictures(project, how), how.layout);
  await keep(file, [png]);
  return png;
}
async function make(seen, { key, file, folder, song, layout, draw, goOn }) {
  const leds = layout.strings.reduce((sum, { points }) => sum + points.length, 0);
  if (3 * leds * 30 * seen.seconds > MOST_BYTES) throw new Mistake('seconds', `with ${leds} LEDs the show is too long`);
  const sounds = await soundsOf(seen, song), films = await filmColoursOf(seen, { folder, layout, goOn });
  const show = { ...seen, sounds, scenes: seen.scenes.map((scene, i) => ({ ...scene, sound: soundOf(scene), pictures: films[i] })) };
  goOn();
  const { problem = null, scene, rgb, ...made } = await draw(show, layout);
  if (problem?.isInterrupted) throw new Interrupted(problem.message);
  if (problem) throw new Mistake(`scenes[${scene}].effect`, problem.message);
  const finished = { key, ...made, rgb: Buffer.from(rgb, 'base64') };
  const { rgb: bytes, ...head } = finished;
  await keep(file, [JSON.stringify(head), '\n', bytes]);
  return finished;
}
