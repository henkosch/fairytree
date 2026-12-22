/* What happened lately: on the console, and the last lines for a bug report. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const KEEP = 500;
const lines = [];
let secrets = [], file = null, size = 0;

/** Everything the program has to say goes through here. */
export function log(...what) {
  const line = `${new Date().toLocaleString('sv')} ${what.join(' ')}`;
  console.log(line);
  lines.push(line);
  if (lines.length > KEEP) lines.shift();
  if (file) toFile(line + '\n');
}

const LARGEST_FILE = 1e6;
/** Also into a file, for where nobody sees the console: a service on Windows.
 * It never grows beyond a megabyte, and the one before is kept as .old. */
export function logTo(name) {
  try { fs.mkdirSync(path.dirname(name), { recursive: true }); size = fs.existsSync(name) ? fs.statSync(name).size : 0; file = name; } catch (e) { log('no log file:', e.message); }
}
function toFile(text) {
  try {
    if (size > LARGEST_FILE) { fs.renameSync(file, file + '.old'); size = 0; }
    fs.appendFileSync(file, text); size += Buffer.byteLength(text);
  } catch (e) { /* a full disk must not stop the tree */ }
}
/** Words that must not get into a bug report: the strings' addresses and ids. */
export const hide = words => { secrets = words.filter(Boolean).map(String); };

// Paths tell the user's name: those of the program itself are shortened, the home folder is hidden.
const ROOT = path.join(import.meta.dirname, '..'), HOME = os.homedir();
// In a container the home may be just "/", and that says nothing.
const spellings = folder => (folder.length < 4 ? [] : [pathToFileURL(folder).href, folder, folder.replaceAll('\\', '/')]);
const FOLDERS = [...spellings(ROOT).map(s => [s, '.']), ...spellings(HOME).map(s => [s, '~'])];

const ADDRESS = /\b\d{1,3}(?:\.\d{1,3}){3}\b/g, DEVICE = /\b[0-9a-f]{2}(?::[0-9a-f]{2}){3,}\b/gi;
export function recentLog() {
  const text = secrets.reduce((s, word) => s.replaceAll(word, '(hidden)'), lines.join('\n'));
  return FOLDERS.reduce((s, [folder, short]) => s.replaceAll(folder, short), text).replace(ADDRESS, '(address)').replace(DEVICE, '(device)') + '\n';
}
