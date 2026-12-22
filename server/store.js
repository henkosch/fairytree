/* The data folder: everything personal. Nothing else reads or writes it.
 *
 * A file is written beside the old one, then takes its place, so a power cut
 * leaves either the old or the new one, never half. The one before is kept as
 * .bak, and used if the file is damaged all the same.
 */
import fs from 'node:fs';
import path from 'node:path';
import { log } from './log.js';

/** What each file holds as long as it does not exist. */
const EMPTY = {
  strings: [],
  layout: null,
  layout_before: null,
  favourites: { groups: [{ id: 'favourites', shows: [] }], rotate: false },
  profiles: [],
  recipes: [],
  timetable: [],
  settings: {},
  show: null,
};
/** Whether a file holds what it should, as far as the others rely on it. */
function good(name, value) {
  if (value === null) return EMPTY[name] === null;
  if (!value || typeof value !== 'object') return false;
  if (name.startsWith('layout')) return Array.isArray(value.strings) && value.strings.every(s => Array.isArray(s?.points));
  if (name === 'favourites') return Array.isArray(value.groups) && value.groups.every(g => Array.isArray(g?.shows));
  return Array.isArray(value) === Array.isArray(EMPTY[name]);
}

export function openStore(folder) {
  const place = name => path.join(folder, name + '.json');

  /** { value }, or null if the file is damaged, or undefined if there is none. */
  function load(name, file) {
    let text;
    try { text = fs.readFileSync(file, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return undefined; throw e; }
    try { const value = JSON.parse(text.replace(/^\uFEFF/, '')); if (good(name, value)) return { value }; } catch (e) { /* damaged */ }
    return null;
  }

  function read(name) {
    const file = place(name), now = load(name, file);
    if (now) return now.value;
    if (now === null) {
      // Kept for its owner: it may be an edit by hand with a comma missing.
      fs.copyFileSync(file, file + '.damaged');
      const before = load(name, file + '.bak');
      log(`${name}.json is damaged (kept as ${name}.json.damaged),`, before ? 'using the copy before it' : 'starting without it');
      if (before) { replace(file, before.value); return before.value; }
    }
    return structuredClone(EMPTY[name]);
  }

  function write(name, value) {
    fs.mkdirSync(folder, { recursive: true });
    const file = place(name);
    if (fs.existsSync(file)) {
      fs.copyFileSync(file, file + '.bak.tmp');
      rename(file + '.bak.tmp', file + '.bak');
    }
    replace(file, value);
  }

  return {
    read,
    write,
    has: name => fs.existsSync(place(name)),
    /** A folder inside, for videos and other large things; made when first asked for. */
    folder(name) { const dir = path.join(folder, name); fs.mkdirSync(dir, { recursive: true }); return dir; },
  };
}

function replace(file, value) {
  const out = fs.openSync(file + '.tmp', 'w');
  try { fs.writeSync(out, JSON.stringify(value, null, 2) + '\n'); fs.fsyncSync(out); } finally { fs.closeSync(out); }
  rename(file + '.tmp', file);
}
/** Windows refuses to replace a file that somebody (a virus scanner, a backup) is reading: wait for them a little. */
function rename(from, to) {
  for (let tries = 0; ; tries++) {
    try { return fs.renameSync(from, to); }
    catch (e) { if (tries === 50) throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10); }
  }
}

/** The files of the program before version 1.0, which lay in its own folder.
 * Each is taken over once, if there is nothing newer; the originals stay. */
export function takeOver(store, from) {
  const old = (name, file, convert) => {
    if (store.has(name) || !fs.existsSync(path.join(from, file))) return;
    try {
      store.write(name, convert(fs.readFileSync(path.join(from, file), 'utf8')));
      log(`took over ${file}`);
    } catch (e) { log(`could not take over ${file}: ${e.message}`); }
  };
  // It knew one kind of lights only.
  old('strings', 'lamps.json', text => JSON.parse(text).lamps.map(({ ip, id }) => ({ name: '', driver: 'govee', address: ip, id, leds: 200 })));
  old('favourites', 'favourites.json', text => {
    const { favourites = [], rotate = false } = JSON.parse(text);
    return { groups: [{ id: 'favourites', shows: favourites }], rotate };
  });
  old('profiles', 'presets.json', text => Object.entries(JSON.parse(text)).map(([effect, params]) => ({ id: 'p-' + effect, name: effect, effect, params })));
  // One list of points for two strings of the same length, or null before the first scan.
  const map = path.join('web', 'ledmap.js');
  const measured = () => /export default (\{.*\});/s.exec(fs.readFileSync(path.join(from, map), 'utf8'))?.[1];
  if (fs.existsSync(path.join(from, map)) && measured()) old('layout', map, () => {
    const { points } = JSON.parse(measured()), half = points.length / 2;
    return { strings: [{ points: points.slice(0, half) }, { points: points.slice(half) }] };
  });
}
