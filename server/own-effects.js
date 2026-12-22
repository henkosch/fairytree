/* Effects somebody wrote: files in data/effects/, noticed while the program
 * runs. Each is a program with full access to this computer, so it only comes
 * from that folder, where its owner put it by hand: no request can bring one.
 *
 * A file is read once and tried in a process of its own (player/trial.js). From
 * then on the players and the pages get the text that was tried, not the file:
 * a broken edit changes nothing on the tree. The good text is also kept in
 * own_effects.json, so after a restart or an update of the program the tree goes
 * on at once, and the file is tried again meanwhile. This process never runs any
 * of it.
 */
import { fork } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { effectsOf, idOf, readTexts } from '../player/own-files.js';
import { goLast } from '../common/priority.js';
import { why } from '../web/shared/reasons.js';
import { log } from '../common/log.js';

const LOOK_MS = 1000;
const SILENT_MS = 20000;             // a trial says every second that it is getting on; an endless loop does not
const LONGEST_MS = 10 * 60000;       // and this is enough for the slowest computer
const MEMORY_MB = 256;
const AGAIN_MS = 10 * 60000;         // the computer was busy, perhaps: such an answer is not for ever
const MISTAKE_MS = 90000;
const names = entries => entries.filter(n => n.endsWith('.js')).sort();

/** `changed(id)` is called when an effect came, went or is another one now;
 * `layout()` gives the layout it is tried on, or `layouts()` one for each tree. The times are for the tests. */
export function openOwnEffects({ store, program, layout, layouts = () => [layout()], changed, silent = SILENT_MS, again = AGAIN_MS }) {
  const folder = store.place('effects'), kept = store.read('own_effects');       // file -> { good, about, bad }
  const good = new Map();                // file -> { id, file, version, files, about, effect }
  const problems = new Map();            // file -> { file, line, message, reason, values, playing }
  const mistakes = new Map();            // file -> when it last made one on the tree
  const later = new Map();               // file -> when it may be tried again

  function use(code, about) {
    // The server knows its settings, but only the others draw it.
    const effect = { id: code.id, mood: about.mood, defaults: about.defaults, colors() { throw new Error('own effects run in the players only'); } };
    good.set(code.file, { ...code, about, effect });
  }
  function drop(file) { if (good.delete(file)) changed(idOf(file)); }
  /** `playing`: it made a mistake on the tree. That is told for a while; the player says it again if it goes on. */
  function complain(file, { message, reason, values, file: where = file, line }, playing = false) {
    if (playing) mistakes.set(file, Date.now());
    const now = { file: where, ...(line && { line }), message, ...(reason && { reason, values }), ...(playing && { playing }) };
    if (JSON.stringify(problems.get(file)) === JSON.stringify(now)) return;
    problems.delete(file); problems.set(file, now);         // the newest is the last
    log(playing ? 'own effect made a mistake:' : 'own effect not used:', where + (line ? `, line ${line}` : '') + ':', message);
  }
  function save() { try { store.write('own_effects', kept); } catch (e) { log('own_effects.json not saved:', e.message); } }

  // --------------------------------------------------------------- the trials
  /** Runs one in its own process. Always resolves, however it ends; `passing`
   * marks an answer that may be another one tomorrow. */
  const run = task => new Promise(resolve => {
    const child = fork(path.join(import.meta.dirname, '..', 'player', 'trial.js'), [], { stdio: ['ignore', 'ignore', 'pipe', 'ipc'], execArgv: [`--max-old-space-size=${MEMORY_MB}`] });
    let answer = null, stopped = null, said = '', timer = null;
    const stop = reason => { stopped = why(reason); child.kill('SIGKILL'); };
    const wait = () => { clearTimeout(timer); timer = setTimeout(stop, silent, 'endless'); };
    const longest = setTimeout(stop, LONGEST_MS, 'long');
    if (child.pid) goLast(child.pid);
    wait();
    child.stderr.on('data', d => { said = (said + d).slice(-20000); });
    child.on('message', m => { if (m.alive) wait(); else answer = m; });
    child.on('error', () => { clearTimeout(timer); clearTimeout(longest); resolve({ passing: true, problem: why('untried') }); });
    child.on('close', () => {
      clearTimeout(timer); clearTimeout(longest);
      const full = /heap out of memory|Allocation failed/i.test(said) && why('memory', { most: MEMORY_MB });
      resolve(answer ?? { passing: true, problem: full || stopped || why('ended') });
    });
    child.send({ layouts: layouts(), ...task }, () => {});
  });
  async function attempt(code) {
    const { file, version } = code, known = kept[file]?.bad;
    const { good: about, problem, passing } = known?.version === version ? known : await run({ code });
    if (closed) return;
    if (about) {
      kept[file] = { good: code, about }; save();
      use(code, about); problems.delete(file); later.delete(file);
      log('own effect', code.id, 'is ready');
      return changed(code.id);
    }
    if (passing) later.set(file, Date.now() + again); else later.delete(file);
    if (!passing && known?.version !== version) { kept[file] = { ...kept[file], bad: { version, problem } }; save(); }
    complain(file, problem);
    // The same text was good before, for another program or tree: now it is not.
    if (!passing && good.has(file) && JSON.stringify(good.get(file).files) === JSON.stringify(code.files)) drop(file);
  }

  // ------------------------------------------------------------ keeping watch
  /** Compares the folder with what is used. Returns the effects to try. */
  function sort(all, texts) {
    for (const file of new Set([...good.keys(), ...problems.keys(), ...Object.keys(kept)])) if (!all.includes(file)) {
      const had = good.has(file);
      problems.delete(file); later.delete(file); banned.delete(file);
      if (kept[file]) { delete kept[file]; save(); }
      if (had) { log('own effect', file, 'is gone'); drop(file); }
    }
    const found = effectsOf(texts, folder, program + layouts().map(l => JSON.stringify(l)).join());
    // Two files that would have the same id: the one in use keeps it, even while it cannot be read.
    const taken = new Map();
    for (const file of good.keys()) if (!taken.has(idOf(file))) taken.set(idOf(file), file);
    for (const { id, file } of found) if (id && !taken.has(id)) taken.set(id, file);
    return found.filter(({ file, id, version, problem }) => {
      if (problem) { complain(file, problem); return false; }
      if (taken.get(id) !== file) { complain(file, why('twin', { id, other: taken.get(id) })); drop(file); return false; }
      if (banned.get(file) === version) return false;
      if (good.get(file)?.version === version) { if (!problems.get(file)?.playing) problems.delete(file); return false; }
      if (later.get(file) > Date.now() && tried.get(file) === version) return false;
      tried.set(file, version);
      return true;
    });
  }
  const banned = new Map(), tried = new Map();         // file -> version: it hung on the tree; it was tried last
  async function sign() {
    let all;
    // No folder is an empty one. Any other trouble says nothing about the files.
    try { all = names(await fs.promises.readdir(folder)); } catch (e) { if (e.code !== 'ENOENT') throw e; all = []; }
    const stats = await Promise.all(all.map(n => fs.promises.stat(path.join(folder, n)).catch(() => null)));
    return { all, signature: JSON.stringify(all.map((n, i) => [n, stats[i]?.mtimeMs, stats[i]?.size])) };
  }
  let last = '', used = '', timer = null, closed = false, troubled = '';
  async function look() {
    try {
      const { all, signature } = await sign();
      // Only what stands still for a moment: an editor may be writing.
      if (signature === last && (signature !== used || [...later.values()].some(at => at <= Date.now()))) {
        const { texts, unread } = readTexts(folder, all);
        // Without what they share nothing can be said about any of them.
        const jobs = unread.some(file => file.startsWith('_')) ? [] : sort(all, texts);
        // Two at a time, so a file with an endless loop does not hold up the others.
        await Promise.all([0, 1].map(async () => { for (let job; !closed && (job = jobs.shift());) await attempt(job); }));
        used = unread.length ? '' : signature;
        // Locked by another program for a moment, or for longer: then its owner should know.
        for (const file of unread) if (before.includes(file)) complain(file, why('unreadable'));
        for (const file of before) if (file.startsWith('_') && !unread.includes(file)) problems.delete(file);
        before = unread;
      }
      last = signature; troubled = '';
    } catch (e) { if (troubled !== e.message) log('data/effects:', e.message); troubled = e.message; }
    if (!closed) timer = setTimeout(look, LOOK_MS);
  }
  let before = [];                       // what could not be read the last time
  // At the start those that were good before are there at once, so a show goes on.
  let there = null;
  try { there = fs.readdirSync(folder); } catch (e) { if (e.code === 'ENOENT') there = []; }
  for (const [file, { good: code, about }] of Object.entries(kept)) if (about && code?.files && (!there || there.includes(file))) use(code, about);
  timer = setTimeout(look, 0);

  // ----------------------------------------------- tuning, when nothing may flash
  // One process at a time. Every question gets its own answer; only while
  // somebody drags a slider the newest settings take the place of the ones before.
  const questions = [];
  let busy = false;
  async function answerNext() {
    if (busy || !questions.length) return;
    busy = true;
    const { task, answer } = questions.shift();
    answer(await run(task));
    busy = false;
    answerNext();
  }
  function ask(task, tuning) {
    return new Promise(answer => {
      const question = { task, tuning, answer }, at = questions.findIndex(q => tuning && q.tuning && q.task.code.id === task.code.id);
      if (at < 0) questions.push(question);
      else questions.splice(at, 1, question)[0].answer({ replaced: true });
      answerNext();
    });
  }

  const one = id => [...good.values()].find(e => e.id === id);
  function code(id) {
    const { effect, about, ...rest } = one(id) ?? {};
    return rest.id && rest;
  }
  return {
    has: id => !!one(id),
    /** For the page: what there is, and what is wrong with the rest. First what
     * concerns the effect that plays (`playing`, its id) or was just taken off, then the newest. */
    state: playing => ({
      effects: [...good.values()].map(({ id, file, version, about: { titles, stories, flashes } }) => ({ id, file, version, titles, stories, flashes })),
      broken: [...problems].filter(([file, p]) => !p.playing || Date.now() - mistakes.get(file) < MISTAKE_MS).reverse()
        .map(([file, p]) => ({ p, first: idOf(file) === playing || p.reason === 'standstill' })).sort((a, b) => b.first - a.first).map(({ p }) => p),
    }),
    /** For the catalogue of this process. */
    shows: () => [...good.values()].map(({ id, effect, about: { titles, stories, flashes } }) => ({ id, effect, titles, stories, flashes })),
    /** For the players: the text that was tried. */
    code,
    /** For the pages: a file of a version, or nothing. */
    text: (version, file) => [...good.values()].find(e => e.version === version && Object.hasOwn(e.files, file))?.files[file],
    /** Resolves to whether it flashes with these settings; an error if it does not
     * work with them (`broken`), or if it was only for `tuning` and newer settings came meanwhile (`replaced`). */
    async measure(id, params, seconds, tuning = false) {
      const tried = code(id);
      if (!tried) throw new Error(`no effect ${id}`);
      const { flashes, problem, replaced } = await ask({ code: tried, params, seconds }, tuning);
      if (replaced) throw Object.assign(new Error('newer settings came'), { replaced });
      if (problem) throw Object.assign(new Error(problem.message), { broken: true });
      return flashes;
    },
    /** A player says that this version made a mistake: { message, file, line }. */
    failed(id, version, problem) { const e = one(id); if (e?.version === version) complain(e.file, problem, true); },
    /** The players came to a standstill with this version. It is not used any more until the file is another one, or the program starts again. */
    ban(id, version) {
      const e = one(id);
      if (e?.version !== version) return;
      banned.set(e.file, version);
      complain(e.file, why('standstill'));
      drop(e.file);
    },
    /** Another layout is in use: they are tried on that one, too. */
    again() { used = ''; },
    close() { closed = true; clearTimeout(timer); },
  };
}
