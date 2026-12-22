/* The files of effects somebody wrote: what they may be called, and how they
 * are read for loadOwn() in effects.js. */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import REASONS from '../web/locales/en/own.js';

const LARGEST = 200000;
/** Files beside the effects that they share. */
const SHARED = /^_[\w-]*\.js$/;
const NAME = /^[a-z0-9][a-z0-9_-]{0,40}\.js$/;

/** One of our own reasons why a file is not used (web/locales/en/own.js): the page says it in its language, the log and the tools in English. */
export const why = (reason, values = {}) => ({ reason, values, message: REASONS[reason].replace(/\{(\w+)\}/g, (all, name) => values[name] ?? all) });

export const idOf = file => 'own-' + file.slice(0, -3).replace(/^own-/, '');
/** The texts of these files, { texts: { name: text }, unread: [name] }. Null
 * stands for one that is too large. Those that cannot be read just now are not
 * gone: another program may be using them. */
export function readTexts(folder, names) {
  const texts = {}, unread = [];
  for (const name of names) {
    const place = path.join(folder, name);
    try { texts[name] = fs.statSync(place).size > LARGEST ? null : fs.readFileSync(place, 'utf8').replace(/^\uFEFF/, ''); } catch (e) { unread.push(name); }
  }
  return { texts, unread };
}
/** The effects among the texts, each with what it needs: { id, file, folder,
 * version, files }, or { file, problem }. The version is another one whenever
 * any of it changed, or the program itself (`program`, its version). */
export function effectsOf(texts, folder, program = '') {
  const shared = Object.fromEntries(Object.entries(texts).filter(([name, text]) => SHARED.test(name) && text !== null));
  return Object.entries(texts).filter(([file]) => !SHARED.test(file)).map(([file, text]) => {
    if (!NAME.test(file)) return { file, problem: why('name') };
    if (text === null) return { file, problem: why('large', { most: LARGEST / 1000 }) };
    const files = { [file]: text, ...shared };
    return { id: idOf(file), file, folder, version: createHash('sha1').update(JSON.stringify([program, files])).digest('hex').slice(0, 10), files };
  });
}
