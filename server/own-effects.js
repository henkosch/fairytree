/* Effects somebody wrote: files in data/effects/, noticed while the program
 * runs. A program only comes from that folder, where its owner put it by hand:
 * no request can bring one.
 *
 * A file is read once and tried (player/trial.js). From then on the players and
 * the pages get the text that was tried, not the file: a broken edit changes
 * nothing on the tree. The good text is also kept in own_effects.json, so after
 * a restart or an update of the program the tree goes on at once, and the file
 * is tried again meanwhile. This process never runs any of it: whoever does
 * puts a fence around it (player/run.js).
 */
import fs from 'node:fs';
import { effectsOf, idOf, isShared, readTexts } from '../player/own-files.js';
import { tryOut } from '../player/trial.js';
import { why } from '../web/shared/reasons.js';
import { log } from '../common/log.js';
import { watchFolder } from './watched-folder.js';

/** So long after a trial that may have failed because the computer was busy there is another one. */
const AGAIN_MS = 10 * 60000;
/** So long the page is told of a mistake on the tree. The player says it again if it goes on. */
const MISTAKE_MS = 90000;
/** So that a file with an endless loop does not hold up the others. */
const TRIALS_AT_ONCE = 2;
/** How they are run. Whenever that changes, all of them are tried again: what worked before may not any more. */
const RUNS = `fence 1, Node ${process.version}`;

/** What is known about a file: `good` is { code, about, effect }, the last version that worked, and
 * `problem` what is wrong with the file now. The others are versions of the code, and when. */
const newRecord = () => ({
  good: null,
  problem: null, complainedAt: 0, mistakeAt: 0,
  triedVersion: null, tryAgainAt: Infinity, bannedVersion: null,
});

/** For the catalogue of this process: the server knows its settings, but only the others draw it. */
function effectOf({ id }, { mood, defaults }) {
  const colors = () => {
    throw new Error('own effects run behind the fence only');
  };
  return { id, mood, defaults, colors };
}

/** `changed(id)` is called when an effect came, went or is another one now; `layouts()` gives the layouts it
 * is tried on, one for each tree. `patience_s` and `again` are for impatient tests. */
export function openOwnEffects({ store, program, layouts, changed, patience_s, again = AGAIN_MS }) {
  const folder = store.pathOf('effects');
  /** file -> { good: the code, about: what the trial showed, bad: { version, problem } } */
  const kept = store.read('own_effects');
  const records = new Map();                     // file -> what is known, see above
  let complaints = 0;                            // counts them, to know which is the newest
  let closed = false;

  function recordOf(file) {
    if (!records.has(file)) records.set(file, newRecord());
    return records.get(file);
  }
  const allGood = () => [...records.values()].map(record => record.good).filter(Boolean);
  const goodOf = id => allGood().find(({ code }) => code.id === id);

  function keep(file, what) {
    if (what) kept[file] = what;
    else delete kept[file];
    try {
      store.write('own_effects', kept);
    } catch (e) { log('own_effects.json not saved:', e.message); }
  }
  function use(code, about) {
    recordOf(code.file).good = { code, about, effect: effectOf(code, about) };
  }
  function drop(file) {
    const record = recordOf(file);
    if (!record.good) return;
    record.good = null;
    changed(idOf(file));
  }
  /** `playing`: it made a mistake on the tree. */
  function complain(file, { message, reason, values, file: where = file, line }, playing = false) {
    const record = recordOf(file);
    if (playing) record.mistakeAt = Date.now();
    const problem = {
      file: where, ...(line && { line }),
      message, ...(reason && { reason, values }),
      ...(playing && { playing }),
    };
    if (JSON.stringify(record.problem) === JSON.stringify(problem)) return;
    record.problem = problem;
    record.complainedAt = ++complaints;
    const place = where + (line ? `, line ${line}` : '') + ':';
    log(playing ? 'own effect made a mistake:' : 'own effect not used:', place, message);
  }

  // --------------------------------------------------------------- the trials
  async function attempt(code) {
    const { file, version } = code;
    const record = recordOf(file);
    const known = kept[file]?.bad?.version === version ? kept[file].bad : null;
    const { good: about, problem, passing } = known ?? await tryOut(code, layouts(), { patience_s });
    if (closed) return;
    record.tryAgainAt = passing ? Date.now() + again : Infinity;
    if (about) {
      keep(file, { good: code, about });
      use(code, about);
      record.problem = null;
      log('own effect', code.id, 'is ready');
      changed(code.id);
      return;
    }
    if (!passing && !known) keep(file, { ...kept[file], bad: { version, problem } });
    complain(file, problem);
    // The same text was good before, for another program or tree: now it is not.
    const same = record.good && JSON.stringify(record.good.code.files) === JSON.stringify(code.files);
    if (!passing && same) drop(file);
  }
  /** Tries them, a few at a time. */
  async function attemptAll(codes) {
    const waiting = [...codes];
    await Promise.all(Array.from({ length: TRIALS_AT_ONCE }, async () => {
      while (waiting.length && !closed) await attempt(waiting.shift());
    }));
  }

  // ------------------------------------------------------------ the folder
  function forgetGone(names) {
    for (const file of new Set([...records.keys(), ...Object.keys(kept)])) {
      if (names.includes(file)) continue;
      if (records.get(file)?.good) log('own effect', file, 'is gone');
      drop(file);
      records.delete(file);
      if (kept[file]) keep(file, null);
    }
  }
  /** Two files may stand for the same id: { id: the file that has it }. The one in use keeps it, even while
   * it cannot be read. */
  function ownersOf(found) {
    const inUse = allGood().map(({ code }) => code.file);
    const usable = found.filter(({ id }) => id).map(({ file }) => file);
    const owners = {};
    for (const file of [...inUse, ...usable]) owners[idOf(file)] ??= file;
    return owners;
  }
  /** Whether this file of the folder has to be tried. */
  function isNew({ file, id, version, problem }, owners) {
    const record = recordOf(file);
    if (problem) {
      complain(file, problem);
      return false;
    }
    if (owners[id] !== file) {
      complain(file, why('twin', { id, other: owners[id] }));
      drop(file);
      return false;
    }
    if (record.bannedVersion === version) return false;
    if (record.good?.code.version === version) {
      if (!record.problem?.playing) record.problem = null;
      return false;
    }
    const waits = record.tryAgainAt !== Infinity && record.tryAgainAt > Date.now();
    if (record.triedVersion === version && waits) return false;
    record.triedVersion = version;
    return true;
  }
  let unreadBefore = [];                 // what could not be read the last time
  /** Compares the folder with what is used, and tries what is new. */
  async function compare(names) {
    const { texts, unread } = readTexts(folder, names);
    // Without what they share nothing can be said about any of them.
    if (!unread.some(isShared)) {
      forgetGone(names);
      const found = effectsOf(texts, [program, RUNS, layouts()].map(one => JSON.stringify(one)).join());
      const owners = ownersOf(found);
      await attemptAll(found.filter(one => isNew(one, owners)));
    }
    // Locked by another program for a moment, or for longer: then its owner should know.
    for (const file of unread) if (unreadBefore.includes(file)) complain(file, why('unreadable'));
    for (const file of unreadBefore) if (isShared(file) && !unread.includes(file)) recordOf(file).problem = null;
    unreadBefore = unread;
    return !unread.length;
  }
  function useKept() {
    let there = null;
    try {
      there = fs.readdirSync(folder);
    } catch (e) { if (e.code === 'ENOENT') there = []; }
    for (const [file, { good, about }] of Object.entries(kept)) {
      if (about && good?.files && (!there || there.includes(file))) use(good, about);
    }
  }
  // At the start those that were good before are there at once, so a show goes on.
  useKept();
  const watched = watchFolder(folder, {
    ending: '.js', changed: compare,
    isDue: () => [...records.values()].some(({ tryAgainAt }) => tryAgainAt <= Date.now()),
  });

  /** What is wrong with the files. First what concerns the effect that plays (`playing`, its id) or was just
   * taken off, then the newest. */
  function problems(playing) {
    const isTold = ({ problem, mistakeAt }) => problem && (!problem.playing || Date.now() - mistakeAt < MISTAKE_MS);
    const isFirst = ([file, { problem }]) => idOf(file) === playing || problem.reason === 'standstill';
    return [...records].filter(([, record]) => isTold(record))
      .sort((a, b) => isFirst(b) - isFirst(a) || b[1].complainedAt - a[1].complainedAt)
      .map(([, { problem }]) => problem);
  }
  const shown = ({ code: { id, file, version }, about }) => ({ id, file, version, ...about });
  return {
    /** For the page: what there is, and what is wrong with the rest. */
    state: playing => ({ effects: allGood().map(shown), broken: problems(playing) }),
    /** For the catalogue of this process. */
    shows: () => allGood().map(({ code: { id }, effect, about: { titles, stories, flashes } }) => (
      { id, effect, titles, stories, flashes }
    )),
    /** For whoever draws it (player/run.js): the text that was tried, or undefined if it is none of these. */
    code: id => goodOf(id)?.code,
    /** For the pages: a file of a version, or nothing. */
    text(version, file) {
      const files = allGood().find(({ code }) => code.version === version)?.code.files;
      return files && Object.hasOwn(files, file) ? files[file] : undefined;
    },
    /** A player says that this version made a mistake: { message, file, line }. */
    failed(id, version, problem) {
      const code = goodOf(id)?.code;
      if (code?.version === version) complain(code.file, problem, true);
    },
    /** The players came to a standstill with this version. It is not used any more until the file is another
     * one, or the program starts again. */
    ban(id, version) {
      const code = goodOf(id)?.code;
      if (code?.version !== version) return;
      recordOf(code.file).bannedVersion = version;
      complain(code.file, why('standstill'));
      drop(code.file);
    },
    /** Another layout is in use: they are tried on that one, too. */
    again() { watched.again(); },
    close() {
      closed = true;
      watched.close();
    },
  };
}
