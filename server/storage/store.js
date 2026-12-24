/* The data folder: everything personal. Nothing else reads or writes it.
 *
 * Every file is whole at every moment (atomic-files.js). The one before is kept as .bak,
 * and used if the file is damaged all the same.
 *
 * settings.json is different, because of the password in it. An older copy would
 * be a door with the old lock, or none. So its .bak is no older: every change goes
 * there, too, and first. Without a whole copy the settings are not guessed at,
 * reading them fails. And since the copy counts when settings.json is missing, a
 * change that is an error must not leave anything in it either.
 */
import fs from 'node:fs';
import path from 'node:path';
import { log } from '../../shared/node/log.js';
import {
  GRAVESTONE, isHeld, isThere, makeFolder, openTogether, patiently, pause, replace, replaceText,
  replaceWithCopy,
} from './atomic-files.js';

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
  mqtt: {},
  before_restore: null,
};
/** Somebody may be saving a file in an editor: so long they get to finish it. */
const HALF_SAVED_MS = 100;

/** Something could not be kept: the disk is full, or another program holds the file. Nothing has changed. Whoever
 * set it has to hear of that (lib/http.js), and nobody goes on as if it were kept. */
export class NotSaved extends Error {
  constructor(what, cause) {
    super(`${what} not saved: ${cause.message}`, { cause });
  }
}
/** Does what keeps something, `what` being its name for the log. */
function keeping(what, act) {
  try {
    return act();
  } catch (e) {
    throw new NotSaved(what, e);
  }
}

/** Whether the copy has to say the same as the file, and not what was in it before. */
const isCopyAsNew = name => name === 'settings';

const isObject = value => !!value && typeof value === 'object' && !Array.isArray(value);
const isPoint = point => Array.isArray(point) && point.length === 3 && point.every(Number.isFinite);
const isFull = list => Array.isArray(list) && list.length > 0;
const isMapped = string => isFull(string?.points) && string.points.every(isPoint);
const isLayout = ({ strings }) => isFull(strings) && strings.every(isMapped);
const areGroups = groups => Array.isArray(groups) && groups.every(group => Array.isArray(group?.shows));
/** Whether a file holds what it should, as far as the others rely on it. */
function isGood(name, value) {
  if (value === null) return EMPTY[name] === null;
  if (Array.isArray(EMPTY[name])) return Array.isArray(value) && value.every(isObject);
  if (!isObject(value)) return false;
  if (name.startsWith('layout')) return isLayout(value);
  if (name === 'timetable') return Array.isArray(value.slots);
  if (name === 'favourites') return areGroups(value.groups);
  return true;
}
/** Files that were held for longer than anybody can wait for them, so it is not tried again and again. */
const longHeld = new Set();
const MISSING = {}, DAMAGED = { isDamaged: true }, HELD = { isHeld: true };
/** { isWhole: true, value }, or else why there is no value: the file is missing or damaged, or another program does not
 * even let us read it. */
function load(name, file) {
  const read = () => fs.readFileSync(file, 'utf8');
  let text;
  try {
    text = longHeld.has(file) ? read() : patiently(read);
    longHeld.delete(file);
  } catch (e) {
    if (e.code === 'ENOENT') return MISSING;
    if (!isHeld(e)) return DAMAGED;
    if (!longHeld.has(file)) log(`${path.basename(file)} cannot be read, another program holds it:`, e.message);
    longHeld.add(file);
    return HELD;
  }
  if (text === GRAVESTONE) return MISSING;
  try {
    const value = JSON.parse(text.replace(/^\uFEFF/, ''));
    return isGood(name, value) ? { isWhole: true, value } : DAMAGED;
  } catch (e) {
    return DAMAGED;
  }
}

/** `together` is for the files of several folders that belong together: the one of the data folder. `mayWrite()` and
 * `lastKnown` are for a store that is the same as another one, see forNow. */
export function openStore(folder, together = openTogether(folder), { mayWrite = () => true, lastKnown = new Map() } = {}) {
  const fileOf = name => path.join(folder, name + '.json'), copyFileOf = name => fileOf(name) + '.bak';
  // lastKnown: name -> what was read or written last, as text, for while another program does not let us read a file.
  const remember = (name, value) => lastKnown.set(name, JSON.stringify(value));

  function read(name) {
    const file = together.whereIs(fileOf(name));
    let found = load(name, file);
    // Half a file is not a damaged one yet.
    if (found.isDamaged) {
      pause(HALF_SAVED_MS);
      found = load(name, file);
    }
    if (found.isHeld) return whileHeld(name);
    if (found.isWhole) {
      remember(name, found.value);
      return found.value;
    }
    const hasLostSettings = name === 'settings' && fs.existsSync(together.whereIs(copyFileOf(name)));
    const repaired = found.isDamaged || hasLostSettings ? repair(name, found) : null;
    return repaired ?? structuredClone(EMPTY[name]);
  }
  /** The file may be as good as ever, so nothing is repaired. */
  function whileHeld(name) {
    if (lastKnown.has(name)) return JSON.parse(lastKnown.get(name));
    return copyOf(name).value ?? structuredClone(EMPTY[name]);
  }
  /** The copy, as load says it. Without a whole one nobody may guess what the settings are. */
  function copyOf(name) {
    const copy = load(name, together.whereIs(copyFileOf(name)));
    if (name === 'settings' && !copy.isWhole) {
      throw new Error('settings.json is damaged, and so is its copy. To start afresh: '
        + 'node tools/password.js, or with --remove for no password');
    }
    return copy;
  }
  /** Puts the copy, if there is a whole one, in the place of a file that is damaged or got lost. Returns what it says. */
  function repair(name, { isDamaged }) {
    const file = fileOf(name), copy = copyOf(name);
    log(`${name}.json is damaged,`, copy.isWhole ? 'using the copy before it' : 'going on without it');
    try {
      // Kept for its owner: it may be an edit by hand with a comma missing.
      if (isDamaged) fs.copyFileSync(file, file + '.damaged');
      if (copy.isWhole) replace(file, copy.value);
    } catch (e) {
      log(`${name}.json cannot be repaired:`, e.message);
    }
    return copy.value;
  }

  /** Before a file is replaced: as it is now it becomes the copy. Only a whole one may take the place of the copy. */
  function keepCopy(name) {
    const present = load(name, together.whereIs(fileOf(name)));
    if (present.isWhole) replace(copyFileOf(name), present.value);
  }
  /** Makes room for a file that is to be written. Some are in a folder of their own, as 'scans/map'. */
  function prepare(name) {
    makeFolder(path.dirname(fileOf(name)));
    if (!isCopyAsNew(name)) keepCopy(name);
  }
  function writeOnlyNow() {
    if (!mayWrite()) throw new Error('all settings are other ones since');
  }
  function write(name, value) {
    keeping(`${name}.json`, () => {
      writeOnlyNow();
      const file = fileOf(name);
      for (const one of [copyFileOf(name), file]) together.settle(one);
      prepare(name);
      if (isCopyAsNew(name)) replaceWithCopy(file, value);
      else replace(file, value);
    });
    remember(name, value);
  }

  return {
    read,
    /** An error, NotSaved, if that is not possible. */
    write,
    /** Says for writeAll that a file of this folder is to have another value. Nothing is written yet. */
    asChange: (name, value) => ({
      // The copy of the settings belongs to it: both hold, or neither.
      files: [...(isCopyAsNew(name) ? [copyFileOf(name)] : []), fileOf(name)].map(file => ({ file, value })),
      prepare: () => prepare(name),
      isWritten: () => remember(name, value),
    }),
    /** The same for a file that is to be gone. Its copy stays. */
    asGone: name => ({
      files: [{ file: fileOf(name), isGone: true }],
      prepare: () => prepare(name),
      isWritten: () => lastKnown.delete(name),
    }),
    /** The same for a file that is a text, by its whole name: an effect somebody wrote. Null: it is to be gone. */
    asText(name, text) {
      const file = path.join(folder, name);
      return {
        files: [{ file, ...(text === null ? { isGone: true } : { text }) }],
        prepare() {
          makeFolder(path.dirname(file));
          const present = together.whereIs(file);
          if (isThere(present)) replaceText(file + '.bak', fs.readFileSync(present, 'utf8'));
        },
        isWritten() {},
      };
    },
    /** Several changes that belong together, also of folders inside. After a restart all of them hold, or
     * none. If they cannot be written that is an error, and nothing has changed. */
    writeAll(changes) {
      const files = changes.flatMap(change => change.files);
      keeping(files.map(({ file }) => path.basename(file)).join(', '), () => {
        writeOnlyNow();
        for (const change of changes) change.prepare();
        together.write(files);
      });
      for (const change of changes) change.isWritten();
    },
    has: name => isThere(together.whereIs(fileOf(name))),
    /** Where something inside is, whether it exists or not. */
    pathOf: name => path.join(folder, name),
    /** A folder inside, for videos and other large things; made when first asked for. */
    folder(name) {
      const inside = path.join(folder, name);
      makeFolder(inside);
      return inside;
    },
    /** What is in a folder inside, { name: where to read it now }, by the names. None if there is no such folder. */
    filesIn: name => together.filesIn(path.join(folder, name)),
    /** The files of a folder inside, as a store of their own. */
    inside: name => openStore(path.join(folder, name), together, { mayWrite }),
    /** Whether anything may still be written here. */
    mayWrite,
    /** The same store for somebody who may write only as long as `mayWrite()` says so. After that it is an error, NotSaved. */
    forNow: until => openStore(folder, together, { mayWrite: until, lastKnown }),
  };
}
/** Changes some of what is in a file, for files that several parts share. */
export function saveInto(store, name, changes) {
  // Settings that nobody can read are not guessed at.
  const kept = keeping(`${name}.json`, () => store.read(name));
  store.write(name, { ...kept, ...changes });
}

// What somebody sets for good is kept first, and only then it holds. What the program notes for itself, and what
// is on just now, may not stop the tree, whatever is wrong with the disk: that it was not saved is only told.
/** For the second kind: does what keeps something. */
export function tryToKeep(act) {
  try {
    act();
  } catch (e) {
    log(e.message);
  }
}
export const tryWrite = (store, name, value) => tryToKeep(() => store.write(name, value));
