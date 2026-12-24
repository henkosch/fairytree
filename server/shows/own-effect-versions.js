/* What is known about the files in data/effects/: which version of each is good,
 * and what is wrong with the others. The good text is kept in own_effects.json, so
 * after a restart or an update of the program the tree goes on at once.
 *
 * @typedef {object} Code      one version of an effect, see own-effect-files.js
 * @property {string} id       'own-snow'
 * @property {string} file     'snow.js'
 * @property {string} version
 * @property {Record<string, string>} files   the text of the file and of those it shares
 */
import { idOf } from './own-effect-files.js';
import { log } from '../../shared/node/log.js';
import { openSaveWithRetry } from '../storage/save-with-retry.js';

/** So long the page is told of a mistake on the tree. The player says it again if it goes on. */
const MISTAKE_MS = 90000;

/** What is known about a file: `good` is { code, about, effect }, the last version that worked, and
 * `problem` what is wrong with the file now. The others are versions of the code, and when. */
const newRecord = () => ({
  good: null,
  problem: null, complainedAt: 0, mistakeAt: 0,
  triedVersion: null, tryAgainAt: Infinity, bannedVersion: null,
});

/** For the catalogue of this process: the server knows its settings, but only the others draw it. */
function effectOf({ id }, { mood, sound, defaults }) {
  const colors = () => {
    throw new Error('own effects run behind the fence only');
  };
  return { id, mood, sound, defaults, colors };
}

/** `changed(id)` is called when an effect is gone. */
export function openOwnVersions({ store, changed }) {
  /** file -> { good: the code, about: what the trial showed, bad: { version, problem } } */
  const kept = store.read('own_effects');
  const notes = openSaveWithRetry(() => store.write('own_effects', kept));
  const records = new Map();                     // file -> what is known, see above
  let complaints = 0;                            // counts them, to know which is the newest

  function recordOf(file) {
    if (!records.has(file)) records.set(file, newRecord());
    return records.get(file);
  }
  const allGood = () => [...records.values()].map(record => record.good).filter(Boolean);
  function keep(file, what) {
    if (what) kept[file] = what;
    else delete kept[file];
    notes.tryIt();
  }
  function use(code, about) {
    recordOf(code.file).good = { code, about, effect: effectOf(code, about) };
  }
  /** It is not used any more. */
  function drop(file) {
    const record = recordOf(file);
    if (!record.good) return;
    record.good = null;
    changed(idOf(file));
  }

  return {
    recordOf, allGood, drop,
    close: notes.close,
    /** The good version of an effect, or nothing. */
    goodOf: id => allGood().find(({ code }) => code.id === id),
    isDue: () => [...records.values()].some(({ tryAgainAt }) => tryAgainAt <= Date.now()),
    /** What an earlier trial found wrong with this version, or null. */
    knownBad({ file, version }) {
      const bad = kept[file]?.bad;
      return bad?.version === version ? bad : null;
    },
    keepBad({ file, version }, problem) {
      keep(file, { ...kept[file], bad: { version, problem } });
    },
    /** This version works: from now on it is the one that is used. */
    take(code, about) {
      keep(code.file, { good: code, about });
      use(code, about);
      recordOf(code.file).problem = null;
    },
    /** At the start: those that were good before, of the files that are `there` (null: nobody can tell). */
    useKept(there) {
      for (const [file, { good, about }] of Object.entries(kept)) {
        if (about && good?.files && (!there || there.includes(file))) use(good, about);
      }
    },
    /** Forgets all files but these. */
    keepOnly(names) {
      for (const file of new Set([...records.keys(), ...Object.keys(kept)])) {
        if (names.includes(file)) continue;
        if (records.get(file)?.good) log('own effect', file, 'is gone');
        drop(file);
        records.delete(file);
        if (kept[file]) keep(file, null);
      }
    },
    /** Notes what is wrong with a file. `playing`: it made a mistake on the tree. */
    complain(file, { message, reason, values, file: where = file, line }, playing = false) {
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
    },
    /** What is wrong with the files. First what concerns the effect that plays (`playing`, its id) or was
     * just taken off, then the newest. */
    problems(playing) {
      const isTold = ({ problem, mistakeAt }) => problem && (!problem.playing || Date.now() - mistakeAt < MISTAKE_MS);
      const isFirst = ([file, { problem }]) => idOf(file) === playing || problem.reason === 'standstill';
      return [...records].filter(([, record]) => isTold(record))
        .sort((a, b) => isFirst(b) - isFirst(a) || b[1].complainedAt - a[1].complainedAt)
        .map(([, { problem }]) => problem);
    },
  };
}
