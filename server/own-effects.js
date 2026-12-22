/* Effects somebody wrote: files in data/effects/, noticed while the program
 * runs. Each is a program with full access to this computer, so it only comes
 * from that folder, where its owner put it by hand: no request can bring one.
 *
 * A file is read once and tried in a process of its own (player/trial.js). From
 * then on the players and the pages get the text that was tried, not the file:
 * a broken edit changes nothing on the tree. This process never runs any of it.
 */
import { fork } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { effectsOf, idOf, readTexts } from '../player/own-files.js';
import { goLast } from '../player/priority.js';
import { log } from './log.js';

const LOOK_MS = 1000, TRIAL_MS = 40000;
const names = entries => entries.filter(n => n.endsWith('.js')).sort();

/** `changed(id)` is called when an effect came, went or is another one now;
 * `layout()` gives the layout it is tried on. */
export function openOwnEffects({ store, program, layout, changed }) {
  const folder = store.place('effects'), kept = store.read('own_effects');
  const good = new Map();                // file -> { id, file, version, files, about, effect }
  const problems = new Map();            // file -> { file, line, message }

  /** Effects that are new or changed, and those that are gone. */
  function sort(texts) {
    for (const file of [...good.keys(), ...problems.keys()]) if (!(file in texts)) {
      problems.delete(file);
      if (good.delete(file)) { log('own effect', file, 'is gone'); changed(idOf(file)); }
    }
    return effectsOf(texts, folder, program + JSON.stringify(layout())).filter(({ file, version, problem }) => {
      if (problem) complain(file, problem);
      else if (good.get(file)?.version === version) problems.delete(file);
      else return true;
      return false;
    });
  }
  function complain(file, { message, file: where = file, line }) {
    const now = { file: where, ...(line && { line }), message };
    if (JSON.stringify(problems.get(file)) === JSON.stringify(now)) return;
    problems.set(file, now);
    log('own effect not used:', where + (line ? `, line ${line}` : '') + ':', message);
  }

  // --------------------------------------------------------------- the trials
  /** Runs one in its own process. Always resolves, however it ends. */
  const run = task => new Promise(resolve => {
    const child = fork(path.join(import.meta.dirname, '..', 'player', 'trial.js'), [], { stdio: 'ignore' });
    let answer = null, late = false;
    if (child.pid) goLast(child.pid);
    const timer = setTimeout(() => { late = true; child.kill('SIGKILL'); }, TRIAL_MS);
    child.on('message', m => { answer = m; });
    child.on('error', () => resolve({ problem: { message: 'it could not be tried' } }));
    child.on('exit', () => { clearTimeout(timer); resolve(answer ?? { problem: { message: late ? 'it did not come to an end: an endless loop?' : 'it ended the whole program' } }); });
    child.send({ layout: layout(), ...task }, () => {});
  });
  function use(code, about) {
    // The server knows its settings, but only the others draw it.
    const effect = { id: code.id, mood: about.mood, defaults: about.defaults, colors() { throw new Error('own effects run in the players only'); } };
    good.set(code.file, { ...code, about, effect });
    problems.delete(code.file);
  }
  async function attempt(code) {
    const before = kept[code.file]?.version === code.version ? kept[code.file] : null;
    const { good: about, problem } = before ?? await run({ code });
    if (!before) { kept[code.file] = { version: code.version, ...(about ? { good: about } : { problem }) }; save(); }
    if (problem) return complain(code.file, problem);
    use(code, about);
    log('own effect', code.id, 'is ready');
    changed(code.id);
  }
  function save() { try { store.write('own_effects', kept); } catch (e) { log('own_effects.json not saved:', e.message); } }

  // ------------------------------------------------------------ keeping watch
  let last = '', used = '', timer = null, closed = false;
  const sign = async () => {
    const all = names(await fs.promises.readdir(folder).catch(() => []));
    const stats = await Promise.all(all.map(n => fs.promises.stat(path.join(folder, n)).catch(() => null)));
    return { all, signature: JSON.stringify(all.map((n, i) => [n, stats[i]?.mtimeMs, stats[i]?.size])) };
  };
  async function look() {
    try {
      const { all, signature } = await sign();
      // Only what stands still for a moment: an editor may be writing.
      if (signature === last && signature !== used) { used = signature; for (const job of sort(readTexts(folder, all))) await attempt(job); }
      last = signature;
    } catch (e) { log('data/effects:', e.message); }
    if (!closed) timer = setTimeout(look, LOOK_MS);
  }
  // At the start, those that were tried before are there at once, so a show goes on.
  if (fs.existsSync(folder)) for (const code of sort(readTexts(folder, names(fs.readdirSync(folder))))) {
    const about = kept[code.file]?.version === code.version && kept[code.file].good;
    if (about) use(code, about);
  }
  timer = setTimeout(look, 0);

  const one = id => [...good.values()].find(e => e.id === id);
  function code(id) {
    const { effect, about, ...rest } = one(id) ?? {};
    return rest.id && rest;
  }
  return {
    has: id => !!one(id),
    /** For the page: what there is, and what is wrong with the rest. */
    state: () => ({
      effects: [...good.values()].map(({ id, file, version, about: { titles, stories, flashes } }) => ({ id, file, version, titles, stories, flashes })),
      broken: [...problems.values()],
    }),
    /** For the catalogue of this process. */
    shows: () => [...good.values()].map(({ id, effect, about: { titles, stories, flashes } }) => ({ id, effect, titles, stories, flashes })),
    /** For the players: the text that was tried. */
    code,
    /** For the pages: a file of a version, or nothing. */
    text: (version, file) => [...good.values()].find(e => e.version === version && Object.hasOwn(e.files, file))?.files[file],
    /** Resolves to whether it flashes with these settings; if that cannot be told, it does. */
    measure: async (id, params) => (await run({ code: code(id), params })).flashes ?? true,
    /** Another layout is in use: they are tried on that one, too. */
    again() { used = ''; },
    close() { closed = true; clearTimeout(timer); },
  };
}
