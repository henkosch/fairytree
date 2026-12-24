/* Effects somebody wrote: files in data/effects/, noticed while the program
 * runs. A program only comes from that folder, where its owner put it by hand, or
 * restored it with all settings (backup/settings-restore.js).
 *
 * A file is read once, and the player tries it (tryEffect in
 * docs/architecture/player-api.md). From then on the strings and the pages get the text
 * that was tried, not the file: a broken edit changes nothing on the tree. What is known
 * about each file is in own-effect-versions.js. The server never runs any of it.
 */
import { EFFECTS, effectsOf, idOf, isShared, ownFiles, readTexts } from './own-effect-files.js';
import { why } from '../../shared/reasons.js';
import { log } from '../../shared/node/log.js';
import { openOwnVersions } from './own-effect-versions.js';
import { watchFolder } from '../storage/folder-watcher.js';

/** So long after a trial that may have failed because the computer was busy there is another one. */
const AGAIN_MS = 10 * 60000;
/** So that a file with an endless loop does not hold up the others. */
const TRIALS_AT_ONCE = 2;
const ENDING = '.js';
/** How they are run. Whenever that changes, all of them are tried again: what worked before may not any more. It is
 * kept in own_effects.json, so the sandbox has its old name in it: another word would have every effect tried again. */
const RUNS = `fence 1, Node ${process.version}`;

/** What is in the folder at the start: [names], null if nobody can tell. */
function namesIn(store) {
  try {
    return Object.keys(store.filesIn(EFFECTS));
  } catch (e) {
    return null;
  }
}

/** `version` is that of the program. `changed(id)` is called when an effect came, went or is another one now;
 * `player` tries them on `layouts()`, one for each tree. `again` is for impatient tests. */
export function openOwnEffects({ store, version: program, player, layouts, changed, again = AGAIN_MS }) {
  const files = openOwnVersions({ store, changed });
  const { recordOf, complain, drop, goodOf, allGood } = files;
  let unreadBefore = [];                         // what could not be read the last time
  let isClosed = false;

  // --------------------------------------------------------------- the trials
  async function attempt(code, trees) {
    const record = recordOf(code.file), known = files.knownBad(code);
    const { good: about, problem, passing } = known ?? await player.tryEffect(code, trees);
    if (isClosed) return;
    record.tryAgainAt = passing ? Date.now() + again : Infinity;
    if (about) {
      files.take(code, about);
      log('own effect', code.id, 'is ready');
      changed(code.id);
      return;
    }
    if (!passing && !known) files.keepBad(code, problem);
    complain(code.file, problem);
    // The same text was good before, for another program or tree: now it is not.
    const wasGood = record.good && JSON.stringify(record.good.code.files) === JSON.stringify(code.files);
    if (!passing && wasGood) drop(code.file);
  }
  /** Tries them on these layouts, a few at a time. */
  async function attemptAll(codes, trees) {
    const waiting = [...codes];
    await Promise.all(Array.from({ length: TRIALS_AT_ONCE }, async () => {
      while (waiting.length && !isClosed) await attempt(waiting.shift(), trees);
    }));
  }

  // --------------------------------------------------------------- the folder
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
  /** Compares the folder with what is used, and tries what is new. */
  async function compare() {
    const { texts, unread } = readTexts(ownFiles(store, name => name.endsWith(ENDING)));
    // Without what they share nothing can be said about any of them.
    if (!unread.some(isShared)) {
      files.keepOnly([...Object.keys(texts), ...unread]);
      // Taken once: if the layouts change while they are tried, the answer still is about the version it is kept for.
      const trees = layouts();
      const found = effectsOf(texts, [program, RUNS, trees].map(one => JSON.stringify(one)).join());
      const owners = ownersOf(found);
      await attemptAll(found.filter(one => isNew(one, owners)), trees);
    }
    // Locked by another program for a moment, or for longer: then its owner should know.
    for (const file of unread) if (unreadBefore.includes(file)) complain(file, why('unreadable'));
    for (const file of unreadBefore) if (isShared(file) && !unread.includes(file)) recordOf(file).problem = null;
    unreadBefore = unread;
    return !unread.length;
  }
  // At the start those that were good before are there at once, so a show goes on.
  files.useKept(namesIn(store));
  const watched = watchFolder(store.pathOf(EFFECTS), { ending: ENDING, changed: compare, isDue: files.isDue });

  const shown = ({ code: { id, file, version }, about }) => ({ id, file, version, ...about });
  return {
    /** For the page: what there is, and what is wrong with the rest. */
    state: playing => ({ effects: allGood().map(shown), broken: files.problems(playing) }),
    /** For the catalogue of this process. */
    shows: () => allGood().map(({ code: { id }, effect, about: { titles, stories, flashes } }) => (
      { id, effect, titles, stories, flashes }
    )),
    /** For the player, which draws it: the text that was tried, or nothing if it is none of these. */
    code: id => goodOf(id)?.code,
    /** For the pages: a file of a version, or nothing. */
    text(version, file) {
      const texts = allGood().find(({ code }) => code.version === version)?.code.files;
      return texts && Object.hasOwn(texts, file) ? texts[file] : null;
    },
    /** A player says that this version made a mistake: { message, file, line }. */
    failed(id, version, problem) {
      const code = goodOf(id)?.code;
      if (code?.version === version) complain(code.file, problem, true);
    },
    /** It seemed harmless when it was tried, and flashes all the same: from now on this version is known for it. */
    flashesAfterAll(id) {
      const { code, about } = goodOf(id);
      files.take(code, { ...about, flashes: true });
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
    again: watched.again,
    close() {
      isClosed = true;
      watched.close();
      files.close();
    },
  };
}
