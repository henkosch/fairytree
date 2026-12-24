/* Files that are whole at every moment. A file is written beside the old one,
 * then takes its place, so a power cut leaves the old or the new one, never half.
 *
 * Several files that belong together (openTogether): all of them are written
 * beside the old ones first. Then a small file, together.json, says which of them
 * takes the place of which. With it everything is decided: only names have to be
 * changed now, which needs no room on the disk. So after a restart all of them
 * hold, or none, for the next start does what is left.
 *
 * The list may be read again after all that was done, for it could not be deleted, or
 * the program ended just before. So a move has to be harmless when it is made again,
 * whatever was written in the meantime. The new files have names that nobody else
 * uses, so they are there once only. A file that is to be gone gets a gravestone in
 * the same way, a file that says so. Only that is deleted then, never what somebody
 * has written there since.
 *
 * Another program may be reading a file for a while (a virus scanner, a backup),
 * and then Windows does not let anything take its place. The new one waits beside
 * it, and whoever reads the file here gets what is decided. The same may happen to
 * together.json itself. An old one does no harm: what it names has taken its place
 * long ago, and what is being written gets names that are not in it.
 *
 * Which name stands for which file is itself something the disk keeps, and some file
 * systems do that later, and not in the order in which it was done. So after a
 * power cut a new name could be there and an older one not. Wherever the next step
 * relies on the one before, the folder is made safe in between (syncFolder).
 */
import fs from 'node:fs';
import path from 'node:path';
import { log } from '../../shared/node/log.js';

const TRIES = 50, BETWEEN_MS = 10;

/** Holds everything up: for the few places that may not go on before a file is there. */
export function pause(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}
/** Whether something failed because another program has the file: Windows says it in one of these ways. */
export const isHeld = error => ['EBUSY', 'EPERM', 'EACCES'].includes(error.code);
/** For what may fail for that: tries it once, or waits for them a little. */
const once = act => act();
export function patiently(act) {
  for (let tries = 1; ; tries++) {
    try {
      return act();
    } catch (e) {
      if (!isHeld(e) || tries > TRIES) throw e;
      pause(BETWEEN_MS);
    }
  }
}
/** What stands in the place of a file that is to be gone, until it is deleted. */
export const GRAVESTONE = '// This file was deleted.\n';
const asJson = value => JSON.stringify(value, null, 2) + '\n';
/** Writes a new file with this text, safe on the disk, or none at all. */
function create(file, text) {
  // Passwords are in these, and nobody else's business. (Windows has its own rules for that.)
  const isSecret = /^(settings|mqtt)\./.test(path.basename(file));
  if (isSecret) fs.rmSync(file, { force: true });
  const out = fs.openSync(file, 'w', isSecret ? 0o600 : 0o666);
  try {
    // Until all of it is written, or an error: on a full disk one write may store only a part.
    fs.writeFileSync(out, Buffer.from(text));
    fs.fsyncSync(out);
  } catch (e) {
    fs.closeSync(out);
    fs.rmSync(file, { force: true });
    throw e;
  }
  fs.closeSync(out);
}
/** Has the disk keep which names are in a folder now. Windows has nothing like it, and not every file system can: then
 * it is as it would be without. */
function syncFolder(folder) {
  if (process.platform === 'win32') return;
  let opened = null;
  try {
    opened = fs.openSync(folder, 'r');
    fs.fsyncSync(opened);
  } catch (e) { /* the files are whole all the same */ }
  if (opened !== null) fs.closeSync(opened);
}
const syncFoldersOf = files => new Set(files.map(file => path.dirname(file))).forEach(syncFolder);
/** Makes a folder, and those around it. */
export function makeFolder(folder) {
  const first = fs.mkdirSync(folder, { recursive: true });
  if (!first) return;                    // it was there
  // Each new one is a name in the one around it.
  for (let made = folder; made.length >= first.length; made = path.dirname(made)) syncFolder(path.dirname(made));
}
/** Deletes a file nobody needs. If that is not possible now, it does no harm. */
function tidyAway(file) {
  try {
    fs.rmSync(file, { force: true });
  } catch (e) { /* the next one that is written takes its place */ }
}
let ending = '.tmp';
/** For another program that writes into the folder while the server runs (tools/password.js): it writes beside the file
 * under a name of its own, so that neither puts the half of the other in its place. The name is always the same,
 * so what is left of one that was ended goes with the next. */
export function writeAs(name) {
  ending = `.${name}.tmp`;
}
/** Puts a value in the place of a file, or is an error and changes nothing. */
export const replace = (file, value) => replaceText(file, asJson(value));
/** The same with a text as it is. */
export function replaceText(file, text) {
  const beside = file + ending;
  create(beside, text);
  try {
    patiently(() => fs.renameSync(beside, file));
  } catch (e) {
    tidyAway(beside);
    throw e;
  }
  syncFoldersOf([file]);
}
/** Puts a value in the place of a file and of its copy. The copy goes first, so it is never the older one. Both are written
 * beside before that, so a full disk changes neither; and if only the file cannot be replaced, the copy is as it was. */
export function replaceWithCopy(file, value) {
  const copy = file + '.bak', before = textOf(copy);
  const beside = [copy, file].map(one => one + ending);
  let isCopied = false;
  try {
    for (const one of beside) create(one, asJson(value));
    patiently(() => fs.renameSync(copy + ending, copy));
    isCopied = true;
    syncFoldersOf([copy]);
    patiently(() => fs.renameSync(file + ending, file));
  } catch (e) {
    beside.forEach(tidyAway);
    if (isCopied) putBack(copy, before);
    throw e;
  }
  syncFoldersOf([file]);
}
/** What is in a file, null if there is none. */
function textOf(file) {
  try {
    return patiently(() => fs.readFileSync(file, 'utf8'));
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw e;
  }
}
function putBack(file, text) {
  try {
    if (text === null) patiently(() => fs.rmSync(file, { force: true }));
    else replaceText(file, text);
  } catch (e) {
    log(`${path.basename(file)} cannot be put back:`, e.message);
  }
}

/** Whether there is a file, and not only its gravestone. */
export function isThere(file) {
  const about = fs.statSync(file, { throwIfNoEntry: false });
  return !!about && (about.size !== GRAVESTONE.length || fs.readFileSync(file, 'utf8') !== GRAVESTONE);
}
/** The same for whoever reads it afterwards: if nobody can tell now, that is said there. */
function mayBeThere(file) {
  try {
    return isThere(file);
  } catch (e) {
    return true;
  }
}
/** The names in a folder, none if there is no such folder. Any other trouble says nothing about the files. */
function namesIn(folder) {
  try {
    return fs.readdirSync(folder);
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
    return [];
  }
}
/** Deletes a file if there is nothing in it but the gravestone. */
function clearAway(file, how) {
  let text;
  try {
    text = how(() => fs.readFileSync(file, 'utf8'));
  } catch (e) {
    if (e.code === 'ENOENT') return;
    throw e;
  }
  if (text === GRAVESTONE) how(() => fs.rmSync(file, { force: true }));
}

/** For files in this folder and in those below it. What takes a place is a move, { from, to }: two names,
 * as together.json has them. `isGone`: what takes it is a gravestone. */
export function openTogether(folder) {
  const list = path.join(folder, 'together.json');
  const nameOf = file => path.relative(folder, file).replaceAll('\\', '/');
  const fileOf = name => path.join(folder, name);
  let listed = [];                       // the moves in together.json as it is on the disk
  let waiting = [];                      // those of them that are still to be made
  let isUnread = fs.existsSync(list);

  /** What was decided before the program started. Throws if somebody else keeps us from reading it. */
  function readList(how = patiently) {
    if (!isUnread) return;
    let text;
    try {
      text = how(() => fs.readFileSync(list, 'utf8'));
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
      text = '[]';                       // another program on the same folder has done it all
    }
    isUnread = false;
    try {
      const moves = JSON.parse(text);
      const isMove = ({ from, to }) => typeof from === 'string' && typeof to === 'string';
      if (!moves.every(isMove)) throw new Error('something else is in it');
      listed = moves;
    } catch (e) {
      putAside(e.message);
    }
    waiting = listed;
  }
  /** It was written whole, so nobody can tell any more what it was. Said once, and not at every start. */
  function putAside(why) {
    log('together.json is damaged, and kept as together.json.damaged:', why);
    try {
      fs.renameSync(list, list + '.damaged');
    } catch (e) { /* the next one that is written takes its place */ }
  }
  /** Returns whether a file has taken its place. It may have done so before, and that place may have another one now. */
  function make({ from, to, isGone }, how) {
    try {
      if (fs.existsSync(fileOf(from))) how(() => fs.renameSync(fileOf(from), fileOf(to)));
      if (isGone) clearAway(fileOf(to), how);
      return true;
    } catch (e) {
      // Another program on the same folder may have been faster.
      return !isGone && !fs.existsSync(fileOf(from));
    }
  }
  /** Makes the moves that still wait, as far as that is possible now. */
  function finish(how = patiently) {
    waiting = waiting.filter(move => !make(move, how));
    if (waiting.length || !listed.length) return;
    // Without the list nobody could make the moves again. And if an old list came back, it could name new files that
    // nobody has decided on yet.
    syncFoldersOf(listed.map(({ to }) => fileOf(to)));
    try {
      fs.rmSync(list, { force: true });
      syncFoldersOf([list]);
      listed = [];
    } catch (e) {
      log('together.json stays for now:', e.message);
    }
  }
  /** A name for a new file beside this one, that the list on the disk does not have: whatever is not decided
   * yet must not take its place if the program starts with that list. */
  function besideOf(name) {
    const isListed = listed.some(({ from }) => from === name + '.next');
    return name + (isListed ? '.next2' : '.next');
  }
  /** The move that still waits for the place of this file, if there is one. */
  const moveTo = file => waiting.find(({ to }) => to === nameOf(file));
  /** Those that waited longer than anybody could wait for them. */
  function sayWhatWaits() {
    for (const { to, isGone } of waiting) {
      log(`${to} is held by another program:`, isGone ? 'it goes as soon as it can' : 'the new one waits beside it');
    }
  }

  /** Where to read a file now: beside its place, as long as it waits there. */
  function whereIs(file) {
    // Asked for all the time, so nobody waits here.
    try {
      readList(once);
    } catch (e) { /* the next time */ }
    if (moveTo(file)) finish(once);
    const move = moveTo(file);
    // Of one that is to be gone there is the gravestone, beside its place or in it (store.js).
    return move && fs.existsSync(fileOf(move.from)) ? fileOf(move.from) : file;
  }

  try {
    readList();
    finish();
    sayWhatWaits();
  } catch (e) {
    log('together.json cannot be read yet:', e.message);
  }
  return {
    /** Writes [{ file, value }], or a text as it is: [{ file, text }], and deletes [{ file, isGone: true }]. If that is an
     * error nothing has changed. */
    write(files) {
      readList();
      finish();
      const moves = files.map(({ file, isGone }) => (
        { from: besideOf(nameOf(file)), to: nameOf(file), ...(isGone && { isGone }) }
      ));
      const isNew = ({ to }) => moves.some(move => move.to === to);
      const older = waiting.filter(isNew);
      const next = [...waiting.filter(move => !isNew(move)), ...moves];
      const created = [];
      try {
        files.forEach(({ value, isGone, text = isGone ? GRAVESTONE : asJson(value) }, i) => {
          create(fileOf(moves[i].from), text);
          created.push(moves[i].from);
        });
        // The list must not name a file that is not there.
        syncFoldersOf(created.map(fileOf));
        replace(list, next);
      } catch (e) {
        for (const from of created) tidyAway(fileOf(from));
        throw e;
      }
      listed = next;
      waiting = next;
      for (const { from } of older) tidyAway(fileOf(from));
      finish();
      sayWhatWaits();
    },
    whereIs,
    /** What is in a folder: { name: where to read it now }. What waits for its place is there already, and what is to be
     * gone is not. In the order of the names: every system tells them in another one. */
    filesIn(inside) {
      const coming = waiting.map(({ to }) => fileOf(to)).filter(file => path.dirname(file) === inside);
      const names = new Set([...namesIn(inside), ...coming.map(file => path.basename(file))]);
      const places = [...names].sort().map(name => [name, whereIs(path.join(inside, name))]);
      return Object.fromEntries(places.filter(([, place]) => mayBeThere(place)));
    },
    /** Before a file is written by itself: what was decided about it must not take its place later. */
    settle(file) {
      readList();
      if (moveTo(file)) finish();
      if (moveTo(file)) throw new Error('another program holds it');
    },
  };
}
