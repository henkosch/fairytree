/* What happened lately: on the console, and the last lines for a bug report. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const KEPT = 500;                        // lines
const LARGEST_FILE = 1e6;                // bytes
const lines = [];
let secrets = [];
let file = null;                         // { name, size }: where it is written, too

/** Everything the program has to say goes through here. */
export function log(...what) {
  const line = `${new Date().toLocaleString('sv')} ${what.join(' ')}`;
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

/** Words that must not get into a bug report: the strings' addresses and ids. */
export function hide(words) {
  secrets = words.filter(Boolean).map(String);
}

const ROOT = path.join(import.meta.dirname, '..');
/** All ways to write a folder. In a container the home may be just "/", and that says nothing. */
function spellings(folder) {
  return folder.length < 4 ? [] : [pathToFileURL(folder).href, folder, folder.replaceAll('\\', '/')];
}
/** Paths tell the user's name: those of the program itself are shortened, the home folder is hidden. */
const FOLDERS = [...spellings(ROOT).map(text => [text, '.']), ...spellings(os.homedir()).map(text => [text, '~'])];
const ADDRESS = /\b\d{1,3}(?:\.\d{1,3}){3}\b/g, DEVICE = /\b[0-9a-f]{2}(?::[0-9a-f]{2}){3,}\b/gi;

/** The last lines, without anything private. */
export function recentLog() {
  const words = [...secrets.map(word => [word, '(hidden)']), ...FOLDERS];
  const text = words.reduce((all, [word, instead]) => all.replaceAll(word, instead), lines.join('\n'));
  return text.replace(ADDRESS, '(address)').replace(DEVICE, '(device)') + '\n';
}
