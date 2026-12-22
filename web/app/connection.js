/* The page's only way to its data. The same methods come in two forms: one
 * asks the server that runs the lights, the other keeps everything in this
 * browser (the online demo, and working on effects).
 *
 *   can                what this form is able to do; the page hides the rest
 *   watch(tell)        calls tell(state) now and whenever something may have changed
 *   show(id, params)   plays a show; the one that is on takes over new parameters
 *   favourite(id, on), rotate(on)
 *   layout()           the tree's own layout, null if it has none
 *   saveClip(id, video)
 *   setup              what the setup panel asks; there if can.setup is
 *   signOut()
 *
 * The state is the one in docs/architecture.md, and besides:
 *   show.seconds   for how long the show has been on
 *   answers        false while the server does not answer; the rest is then what it last said
 */
import { remembered } from './storage.js';
import { shows } from './catalogue.js';

const POLL_MS = 3000;            // pause between two questions
const PATIENCE_MS = 5000;        // for an answer
const AGAIN_MS = 1000;           // until the next try without one

/** Finds out which form applies. Files on GitHub Pages have no server behind
 * them, so there is nothing to ask. */
export async function connect() {
  if (location.hostname.endsWith('.github.io') || new URLSearchParams(location.search).has('demo')) return inBrowser();
  for (let tries = 0; tries < 3; tries++) {
    try { return onServer((await ask('state')).body); } catch (e) {
      if (e.refused || e instanceof SyntaxError) break;               // somebody else serves these files
      await new Promise(r => setTimeout(r, AGAIN_MS));                // ours is slow, or the Wi-Fi is
    }
  }
  return inBrowser();
}

/** One question to the server: { body, late_s }, where late_s is how old the answer is on arrival. */
async function ask(path, body, patience = PATIENCE_MS) {
  const post = body !== undefined && { method: 'POST', ...(body instanceof Blob ? { body } : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) };
  const from = performance.now(), r = await fetch('api/' + path, { ...post, signal: AbortSignal.timeout(patience) });
  // A password was set, or changed: the server has a sign-in page in our place.
  if (r.status === 401) { location.reload(); return new Promise(() => {}); }
  if (!r.ok) throw Object.assign(new Error(`${path}: ${r.status}`), { refused: true, answer: await r.json().catch(() => null) });
  return { body: await r.json(), late_s: (performance.now() - from) / 2000 };
}

function onServer(first) {
  const can = { tree: false, setup: first.players !== false, scan: true, timetable: true, clips: true };
  let tell = () => {}, last = first, answers = true;

  // What is on the tree: { id, params, start }. What was chosen here counts at
  // once, and an answer to a question from before the choice is old news,
  // however late it arrives. `turn` tells before from after.
  let show, turn = 0;
  const heard = ({ show: { id, params = {} }, shown_s }, late_s) => ({ id, params, start: performance.now() / 1000 - shown_s - late_s });
  show = heard(first, 0);

  let asked = 0, newest = 0;             // questions are numbered; an answer older than another one is not used
  function take({ body, late_s }, number, at) {
    if (at === turn && !waiting) show = heard(body, late_s);
    if (number > newest) { newest = number; last = body; }
    answers = true;
    report();
  }
  function report() {
    // Without lights of its own the server plays on made-up strings, and the
    // page is all there is to see. While it starts it does not know them yet.
    can.tree = last.players !== false && (!last.strings.length || last.strings.some(s => s.driver !== 'simulated'));
    tell({ ...last, show: { id: show.id, params: show.params, seconds: performance.now() / 1000 - show.start }, answers });
  }
  function silent() { if (answers) { answers = false; report(); } }

  // ------------------------------------------------------------- choices
  // One at a time, and always the newest: while a slider is dragged the ones
  // between are skipped. Without an answer it waits here until the server is back.
  let waiting = null, sending = false;
  async function send() {
    if (sending || !waiting) return;
    sending = true;
    const choice = waiting, number = ++asked;
    try {
      const answer = await ask('show', { id: choice.id, params: choice.params });
      if (waiting === choice) { waiting = null; turn++; take(answer, number, turn); }
      choice.done();
    } catch (e) {
      if (!e.refused) silent();
      else { if (waiting === choice) { waiting = null; turn++; } choice.failed(e); }
      poll();                            // is it there again, and what does it show?
    }
    sending = false;
    if (waiting && answers) setTimeout(send, 100);
  }
  /** Any other change. */
  async function change(path, body) {
    const number = ++asked, at = turn;
    try { take(await ask(path, body), number, at); } catch (e) { if (!e.refused) silent(); throw e; }
  }

  // ----------------------------------------------------------- questions
  let timer = 0, polling = false, misses = 0;
  async function poll() {
    clearTimeout(timer);
    if (polling) return;
    polling = true;
    const number = ++asked, at = turn;
    try { take(await ask('state'), number, at); misses = 0; send(); } catch (e) { if (++misses > 1) silent(); }
    polling = false;
    clearTimeout(timer);
    if (!document.hidden) timer = setTimeout(poll, misses ? AGAIN_MS : POLL_MS);
  }

  return {
    can,
    watch(callback) {
      tell = callback; report(); poll();
      document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
    },
    show(id, params = {}) {
      turn++;
      show = { id, params, start: id === show.id ? show.start : performance.now() / 1000 };
      waiting?.done();
      report();
      return new Promise((done, failed) => { waiting = { id, params, done, failed }; send(); });
    },
    favourite: (id, on) => change('favourite', { id, on }),
    rotate: on => change('rotate', { on }),
    layout: async () => (await ask('layout')).body,
    // Sending a video and making it small takes a while.
    async saveClip(id, video) { await ask('clip?id=' + encodeURIComponent(id), video, 180000); poll(); },
    async signOut() { await ask('sign-out', {}); location.reload(); },
    setup: {
      // The lights themselves are asked, and some take their time.
      get: async () => (await ask('setup')).body,
      search: async address => (await ask('setup/search', address ? { address } : {}, 15000)).body,
      blink: async string => (await ask('setup/blink', string, 15000)).body,
      async save(change) { const { body } = await ask('setup', change, 20000); poll(); return body; },
    },
  };
}

function inBrowser() {
  const kept = remembered('magic-fairy-tree-demo', { show: null, favourites: [], rotate: false });
  const TURN_S = [120, 180];
  let tell = () => {}, since = Date.now(), timer = 0, next = 0;

  const state = () => ({
    show: { id: kept.get('show')?.id ?? null, params: kept.get('show')?.params ?? {}, seconds: (Date.now() - since) / 1000 },
    favourites: kept.get('favourites'), rotate: kept.get('rotate'),
    next_s: kept.get('rotate') ? Math.max(0, Math.round((next - Date.now()) / 1000)) : null,
    players: false, password: false, strings: [], clips: {}, answers: true,
  });
  const changed = () => tell(state());
  // In rotation every 2-3 minutes another random favourite takes its turn.
  function turn(wait = 1000 * (TURN_S[0] + Math.random() * (TURN_S[1] - TURN_S[0]))) {
    clearTimeout(timer);
    if (!kept.get('rotate')) return;
    next = Date.now() + wait;
    timer = setTimeout(() => {
      const known = shows().map(s => s.id), others = kept.get('favourites').filter(id => known.includes(id) && id !== kept.get('show')?.id);
      if (others.length) { kept.set({ show: { id: others[Math.floor(Math.random() * others.length)], params: {} } }); since = Date.now(); }
      turn(); changed();
    }, wait);
  }
  const no = async () => { throw new Error('no server'); };
  return {
    can: { tree: false, setup: false, scan: false, timetable: false, clips: false },
    watch(callback) { tell = callback; turn(); changed(); },
    async show(id, params = {}) {
      if (id !== kept.get('show')?.id) { since = Date.now(); turn(); }
      kept.set({ show: { id, params } });
      changed();
    },
    async favourite(id, on) {
      const others = kept.get('favourites').filter(x => x !== id);
      kept.set({ favourites: on ? [...others, id] : others });
      changed();
    },
    async rotate(on) {
      kept.set({ rotate: on });
      // Starting on something that is not a favourite: switch right away.
      turn(on && !kept.get('favourites').includes(kept.get('show')?.id) ? 0 : undefined);
      changed();
    },
    layout: async () => null,
    saveClip: no,
    signOut: no,
  };
}
