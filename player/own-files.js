/* The files of effects somebody wrote: what they may be called, and how they
 * are read for loadOwn() in effects.js. */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const LARGEST = 200000;
/** Files beside the effects that they share. */
const SHARED = /^_[\w-]*\.js$/;
const NAME = /^[a-z0-9][a-z0-9_-]{0,40}\.js$/;

export const idOf = file => 'own-' + file.slice(0, -3).replace(/^own-/, '');
/** The texts of these files: { name: text }. */
export function readTexts(folder, names) {
  const texts = {};
  for (const name of names) {
    try { if (fs.statSync(path.join(folder, name)).size <= LARGEST) texts[name] = fs.readFileSync(path.join(folder, name), 'utf8').replace(/^\uFEFF/, ''); } catch (e) { /* gone again */ }
  }
  return texts;
}
/** The effects among the texts, each with what it needs: { id, file, folder,
 * version, files }, or { file, problem }. The version is another one whenever
 * any of it changed, or the program itself (`program`, its version). */
export function effectsOf(texts, folder, program = '') {
  const shared = Object.fromEntries(Object.entries(texts).filter(([name]) => SHARED.test(name)));
  return Object.entries(texts).filter(([file]) => !SHARED.test(file)).map(([file, text]) => {
    if (!NAME.test(file)) return { file, problem: { message: 'the file name may have small letters, digits, _ and - only' } };
    const files = { [file]: text, ...shared };
    return { id: idOf(file), file, folder, version: createHash('sha1').update(JSON.stringify([program, files])).digest('hex').slice(0, 10), files };
  });
}
