/* The files of effects somebody wrote: what they may be called, and how they
 * are read for openFence() in fence.js. */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { why } from '../web/shared/reasons.js';

const LARGEST = 200000;
const SHARED = /^_[\w-]*\.js$/;
const NAME = /^[a-z0-9][a-z0-9_-]{0,40}\.js$/;

/** Whether it is a file beside the effects that they share. */
export const isShared = file => SHARED.test(file);
export const idOf = file => 'own-' + file.slice(0, -'.js'.length).replace(/^own-/, '');

function readText(place) {
  if (fs.statSync(place).size > LARGEST) return null;
  return fs.readFileSync(place, 'utf8').replace(/^\uFEFF/, '');
}
/** The texts of these files, { texts: { name: text }, unread: [name] }. Null
 * stands for one that is too large. Those that cannot be read just now are not
 * gone: another program may be using them. */
export function readTexts(folder, names) {
  const texts = {};
  const unread = [];
  for (const name of names) {
    try {
      texts[name] = readText(path.join(folder, name));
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
