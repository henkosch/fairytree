/* Files that are whole at every moment. A file is written beside the old one,
 * then takes its place, so a power cut leaves the old or the new one, never half.
 *
 * Several files that belong together (openTogether): all of them are written
 * beside the old ones first. Then a small file, together.json, says which ones
 * they are: with it everything is decided, and only names have to be changed,
 * which needs no room on the disk. If the program ends before that is done, the
 * next one does the rest. So after a restart all of them hold, or none.
 */
import fs from 'node:fs';
import path from 'node:path';
import { log } from '../common/log.js';

const TRIES = 50, BETWEEN_MS = 10;

/** Holds everything up: for the few places that may not go on before a file is there. */
export function pause(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}
/** Windows refuses to replace a file that somebody (a virus scanner, a backup) is reading: wait for them a little. */
function rename(from, to) {
  for (let tries = 1; ; tries++) {
    try {
      fs.renameSync(from, to);
      return;
    } catch (e) {
      if (tries > TRIES) throw e;
      pause(BETWEEN_MS);
    }
  }
}
/** Writes a new file, safe on the disk, or none at all. */
function create(file, value) {
  // What is in the settings is nobody else's business. (Windows has its own rules for that.)
  const isSecret = path.basename(file).startsWith('settings.');
  if (isSecret) fs.rmSync(file, { force: true });
  const out = fs.openSync(file, 'w', isSecret ? 0o600 : 0o666);
  try {
    // Until all of it is written, or an error: on a full disk one write may store only a part.
    fs.writeFileSync(out, Buffer.from(JSON.stringify(value, null, 2) + '\n'));
    fs.fsyncSync(out);
  } catch (e) {
    fs.closeSync(out);
    fs.rmSync(file, { force: true });
    throw e;
  }
  fs.closeSync(out);
}
/** Puts a value in the place of a file. */
export function replace(file, value) {
  create(file + '.tmp', value);
  rename(file + '.tmp', file);
}

/** For files in this folder and in those below it. */
export function openTogether(folder) {
  const list = path.join(folder, 'together.json'), beside = file => file + '.next';
  /** Files that are decided, but have not taken their place yet. */
  const waiting = new Set();
  const nameOf = file => path.relative(folder, file).replaceAll('\\', '/');

  /** Has them all take their places. One that somebody is reading for longer stays for the next time. */
  function finish() {
    for (const file of waiting) {
      try {
        // Another program on the same folder may have been faster.
        if (fs.existsSync(beside(file))) rename(beside(file), file);
        waiting.delete(file);
      } catch (e) {
        log(`${nameOf(file)} cannot take its place yet:`, e.message);
      }
    }
    if (!waiting.size) fs.rmSync(list, { force: true });
  }

  if (fs.existsSync(list)) {
    // It was written whole, so if it cannot be read nobody can tell anything any more.
    try {
      for (const name of JSON.parse(fs.readFileSync(list, 'utf8'))) waiting.add(path.join(folder, name));
    } catch (e) {
      log('together.json cannot be read:', e.message);
    }
    finish();
  }
  return {
    /** Writes [{ file, value }]. If that is an error nothing has changed. */
    write(files) {
      const created = [];
      try {
        for (const { file, value } of files) {
          create(beside(file), value);
          created.push(file);
        }
        replace(list, files.map(({ file }) => nameOf(file)));
      } catch (e) {
        for (const file of created) fs.rmSync(beside(file), { force: true });
        throw e;
      }
      for (const file of created) waiting.add(file);
      finish();
    },
    /** Before a file is read or written: what is decided about it counts. */
    settle(file) {
      if (waiting.has(file)) finish();
    },
    /** Something newer was written: what still waits must not take its place later. */
    forget(file) {
      if (!waiting.delete(file)) return;
      fs.rmSync(beside(file), { force: true });
      if (!waiting.size) fs.rmSync(list, { force: true });
    },
  };
}
