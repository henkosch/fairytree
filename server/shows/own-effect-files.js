/* The files of effects somebody wrote: what they may be called, and how they
 * are read for whoever runs them (player/drawing/sandbox.js). */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { why } from '../../shared/reasons.js';

/** Where they are, in the data folder. */
export const EFFECTS = 'effects';
const LARGEST = 200000;
/** So many of them can be saved and restored together (backup/settings-check.js). */
export const MOST_FILES = 500;
const SHARED = /^_[\w-]*\.js$/;
const NAME = /^[a-z0-9][a-z0-9_-]{0,40}\.js$/;

/** To Windows these are not files but devices, whatever stands after the dot. */
const DEVICE = /^(con|prn|aux|nul|com\d|lpt\d)\./i;
/** Whether it is a file beside the effects that they share. */
export const isShared = file => SHARED.test(file);
export const idOf = file => 'own-' + file.slice(0, -'.js'.length).replace(/^own-/, '');

/** Whether a file with this name can be an effect, or be shared by some. */
export const isUsableFile = file => (NAME.test(file) || isShared(file)) && file.length <= 60 && !DEVICE.test(file);
/** Whether this can be the text of one. */
export const isUsableText = text => typeof text === 'string' && Buffer.byteLength(text) <= LARGEST;

function readText(place) {
  if (fs.statSync(place).size > LARGEST) return null;
  return fs.readFileSync(place, 'utf8').replace(/^\uFEFF/, '');
}
/** The files in the folder of own effects, for readTexts: those whose name `isMeant`. Whatever waits for its place there
 * after settings were restored counts already (`store`: storage/store.js). */
export const ownFiles = (store, isMeant) => (
  Object.fromEntries(Object.entries(store.filesIn(EFFECTS)).filter(([name]) => isMeant(name)))
);
/** The texts of these files, { name: where it is }: { texts: { name: text }, unread: [name] }. Null
 * stands for one that is too large. Those that cannot be read just now are not
 * gone: another program may be using them. */
export function readTexts(places) {
  const texts = {};
  const unread = [];
  for (const [name, place] of Object.entries(places)) {
    try {
      texts[name] = readText(place);
    } catch (e) { unread.push(name); }
  }
  return { texts, unread };
}

/** The effects among the texts, each with what it needs: { id, file, version, files }, or { file, problem }.
 * The version is another one whenever any of it changed, or `about`: what else decides whether it works. */
export function effectsOf(texts, about = '') {
  const shared = Object.fromEntries(Object.entries(texts).filter(([name, text]) => isShared(name) && text !== null));
  return Object.entries(texts).filter(([file]) => !isShared(file)).map(([file, text]) => {
    if (!NAME.test(file)) return { file, problem: why('name') };
    if (text === null) return { file, problem: why('large', { most: LARGEST / 1000 }) };
    const files = { [file]: text, ...shared };
    const version = createHash('sha1').update(JSON.stringify([about, files])).digest('hex').slice(0, 10);
    return { id: idOf(file), file, version, files };
  });
}
