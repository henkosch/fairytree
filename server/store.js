/* The data folder: everything personal. Nothing else reads or writes it.
 *
 * A file is written beside the old one, then takes its place, so a power cut
 * leaves either the old or the new one, never half. The one before is kept as
 * .bak, and used if the file is damaged all the same.
 *
 * settings.json is different, because of the password in it. An older copy would
 * be a door with the old lock, or none. So its .bak is no older: every change is
 * written there first. Without a whole copy the settings are not guessed at,
 * reading them fails.
 */
import fs from 'node:fs';
import path from 'node:path';
import { log } from '../common/log.js';

/** What each file holds as long as it does not exist. */
const EMPTY = {
  strings: [],
  layout: null,
  layout_before: null,
  favourites: { groups: [], rotate: false },
  profiles: [],
  recipes: [],
  own_effects: {},
  timetable: { on: true, slots: [] },
  settings: {},
  flashing: {},
  show: null,
  look: null,
  trees: [],
  tree: {},
};
const isObject = v => !!v && typeof v === 'object' && !Array.isArray(v);
const isPoint = p => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite);
/** Whether a file holds what it should, as far as the others rely on it. */
function good(name, value) {
  if (value === null) return EMPTY[name] === null;
  if (Array.isArray(EMPTY[name])) return Array.isArray(value) && value.every(isObject);
  if (!isObject(value)) return false;
  if (name.startsWith('layout')) return Array.isArray(value.strings) && value.strings.length > 0 && value.strings.every(s => Array.isArray(s?.points) && s.points.length > 0 && s.points.every(isPoint));
  if (name === 'timetable') return Array.isArray(value.slots);
  if (name === 'favourites') return Array.isArray(value.groups) && value.groups.every(g => Array.isArray(g?.shows));
  return true;
}

export function openStore(folder) {
  const place = name => path.join(folder, name + '.json');

  /** { value }, or null if the file is damaged, or undefined if there is none. */
  function load(name, file) {
    let text;
    try { text = fs.readFileSync(file, 'utf8'); } catch (e) { return e.code === 'ENOENT' ? undefined : null; }
    try { const value = JSON.parse(text.replace(/^\uFEFF/, '')); if (good(name, value)) return { value }; } catch (e) { /* damaged */ }
    return null;
  }

  function read(name) {
    const file = place(name);
    let now = load(name, file);
    // Somebody may be saving it in an editor right now: half a file is not a damaged one yet.
    if (now === null) { pause(100); now = load(name, file); }
    if (now) return now.value;
    const before = load(name, file + '.bak'), isSettings = name === 'settings';
    if (now === null || (isSettings && before !== undefined)) {
      if (isSettings && !before) throw new Error('settings.json is damaged, and so is its copy. To start afresh: node tools/password.js, or with --remove for no password');
      log(`${name}.json is damaged,`, before ? 'using the copy before it' : 'going on without it');
      try {
        // Kept for its owner: it may be an edit by hand with a comma missing.
        if (now === null) fs.copyFileSync(file, file + '.damaged');
        if (before) replace(file, before.value);
      } catch (e) { log(`${name}.json cannot be repaired:`, e.message); }
      if (before) return before.value;
    }
    return structuredClone(EMPTY[name]);
  }

  function write(name, value) {
    fs.mkdirSync(folder, { recursive: true });
    const file = place(name);
    if (name === 'settings') { replace(file + '.bak', value); replace(file, value); return; }
    const before = load(name, file);
    // Only a whole file may take the place of the copy.
    if (before) replace(file + '.bak', before.value);
    replace(file, value);
  }

  return {
    read,
    write,
    has: name => fs.existsSync(place(name)),
    /** Where a folder inside is, whether there is one or not. */
    place: name => path.join(folder, name),
    /** A folder inside, for videos and other large things; made when first asked for. */
    folder(name) { const dir = path.join(folder, name); fs.mkdirSync(dir, { recursive: true }); return dir; },
  };
}

function replace(file, value) {
  // What is in the settings is nobody else's business. (Windows has its own rules for that.)
  const secret = path.basename(file).startsWith('settings.');
  if (secret) fs.rmSync(file + '.tmp', { force: true });
  const out = fs.openSync(file + '.tmp', 'w', secret ? 0o600 : 0o666);
  try {
    // Until all of it is written, or an error: on a full disk one write may store only a part.
    fs.writeFileSync(out, Buffer.from(JSON.stringify(value, null, 2) + '\n'));
    fs.fsyncSync(out);
  } catch (e) {
    fs.closeSync(out);
    fs.rmSync(file + '.tmp', { force: true });
    throw e;
  }
  fs.closeSync(out);
  rename(file + '.tmp', file);
}
const pause = ms => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); };
/** Windows refuses to replace a file that somebody (a virus scanner, a backup) is reading: wait for them a little. */
function rename(from, to) {
  for (let tries = 0; ; tries++) {
    try { return fs.renameSync(from, to); }
    catch (e) { if (tries === 50) throw e; pause(10); }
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
