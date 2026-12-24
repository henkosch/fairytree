/* What happened lately: on the console, in a file if somebody wants one, and the last
 * lines for a bug report. People copy it from wherever they find it, so nothing private
 * is in any of them: it is taken out before a line is written.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const KEPT = 500;                        // lines
const LARGEST_FILE = 1e6;                // bytes
const lines = [];
let file = null;                         // { name, size }: where it is written, too

/** Everything the program has to say goes through here. */
export function log(...what) {
  const line = `${new Date().toLocaleString('sv')} ${withoutSecrets(what.join(' '))}`;
  console.log(line);
  lines.push(line);
  if (lines.length > KEPT) lines.shift();
  if (file) append(line + '\n');
}

/** Also into a file, for where nobody sees the console: a service on Windows.
 * It never grows beyond a megabyte, and the one before is kept as .old. */
export function logTo(name) {
  try {
    fs.mkdirSync(path.dirname(name), { recursive: true });
    file = { name, size: fs.statSync(name, { throwIfNoEntry: false })?.size ?? 0 };
  } catch (e) {
    log('no log file:', e.message);
  }
}
function append(text) {
  try {
    if (file.size > LARGEST_FILE) {
      fs.renameSync(file.name, file.name + '.old');
      file.size = 0;
    }
    fs.appendFileSync(file.name, text);
    file.size += Buffer.byteLength(text);
  } catch (e) { /* a full disk must not stop the tree */ }
}

/** Shorter words say nothing, and would make holes everywhere; and this one is nobody's. */
const SHORTEST = 3, NOBODYS = 'localhost';
const secrets = new Set();
let secretWords = null;                  // finds each of them
/** From now on these words do not get into the log: addresses and ids of lights, a password. Those from before stay
 * hidden, too, for somebody may still speak of them. */
export function hide(words) {
  const isSecret = word => word.length >= SHORTEST && word !== NOBODYS;
  for (const word of words.map(one => String(one ?? '')).filter(isSecret)) secrets.add(word);
  if (!secrets.size) return;
  const longestFirst = [...secrets].sort((a, b) => b.length - a.length).map(escaped);
  secretWords = new RegExp(`(?<!\\w)(?:${longestFirst.join('|')})(?!\\w)`, 'gi');
}
/** The addresses and ids of these strings. */
export const hideLights = strings => hide(strings.flatMap(({ address, id }) => [address, id]));
const escaped = word => word.replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&');

const ROOT = path.join(import.meta.dirname, '..', '..');
/** All ways to write a folder. In a container the home may be just "/", and that says nothing. */
function spellings(folder) {
  return folder.length < 4 ? [] : [pathToFileURL(folder).href, folder, folder.replaceAll('\\', '/')];
}
/** Paths tell the user's name: those of the program itself are shortened, the home folder is hidden. */
const FOLDERS = [...spellings(ROOT).map(text => [text, '.']), ...spellings(os.homedir()).map(text => [text, '~'])];
/** What looks like an address or an id is hidden also if nobody has said that it is one of ours: lights that were only
 * found, and all lines from before the settings were read. An id is written with or without colons. */
const ADDRESS = /\b\d{1,3}(?:\.\d{1,3}){3}\b/g, DEVICE = /\b(?:[0-9a-f]{2}(?::[0-9a-f]{2}){3,}|[0-9a-f]{12})\b/gi;
function withoutSecrets(text) {
  const known = secretWords ? text.replace(secretWords, '(hidden)') : text;
  const short = FOLDERS.reduce((all, [folder, instead]) => all.replaceAll(folder, instead), known);
  return short.replace(ADDRESS, '(address)').replace(DEVICE, '(device)');
}

/** The last lines. */
export const recentLog = () => lines.join('\n') + '\n';
