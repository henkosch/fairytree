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
 *
 * The state is the one in docs/architecture.md, and `show.seconds`: for how
 * long the show has been on. It is null while the server does not answer.
 */
import { remembered } from './storage.js';
import { shows } from './catalogue.js';

const POLL_MS = 3000;

/** Finds out which form applies. Files on GitHub Pages have no server behind
 * them, so there is nothing to ask. */
export async function connect() {
  if (location.hostname.endsWith('.github.io') || new URLSearchParams(location.search).has('demo')) return inBrowser();
  try {
    const answer = await fetch('api/state');
    if (answer.ok) return onServer(await answer.json());
  } catch (e) { /* nobody there */ }
  return inBrowser();
}

function onServer(first) {
  let tell = () => {}, changes = 0, misses = 0;
  let ahead = 0;                       // how far this device's clock is ahead of the server's, in ms

  function read(state) {
    const since = Date.parse(state.show?.since);
    return { ...state, show: { id: null, params: {}, ...state.show, seconds: Number.isFinite(since) ? Math.max(0, (Date.now() - ahead - since) / 1000) : 0 } };
  }
  async function ask(path, body) {
    const r = await fetch('api/' + path, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) throw Object.assign(new Error(`${path}: ${r.status}`), { answer: await r.json().catch(() => ({})) });
    // The Date header has whole seconds: good enough to notice a clock that is
    // really off, and otherwise the two clocks agree better than that.
    const off = Date.now() - Date.parse(r.headers.get('Date'));
    if (Number.isFinite(off)) ahead = Math.abs(off) > 2500 ? off - 500 : 0;
    return r.json();
  }
  async function change(path, body) {
    changes++;
    try { const state = read(await ask(path, body)); changes++; tell(state); return state; } catch (e) { changes++; throw e; }
  }
  async function poll() {
    const before = changes;
    try {
      const state = read(await ask('state'));
      misses = 0;
      if (before === changes) tell(state);      // an answer from before the last change is old news
    } catch (e) { if (++misses === 2) tell(null); }
  }
  // While a slider is dragged only the latest value is worth sending.
  let waiting = null, sending = null;
  async function send() {
    try {
      while (waiting) {
        const body = waiting; waiting = null;
        await change('show', body);
        if (waiting) await new Promise(r => setTimeout(r, 100));
      }
    } finally { sending = null; }
  }
  return {
    can: { tree: first.players !== false, setup: first.players !== false, scan: true, timetable: true, clips: true },
    watch(callback) {
      tell = callback; tell(read(first));
      setInterval(() => { if (!document.hidden) poll(); }, POLL_MS);
      document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
      poll();
    },
    show(id, params = {}) { waiting = { id, params }; return sending ??= send(); },
    favourite: (id, on) => change('favourite', { id, on }),
    rotate: on => change('rotate', { on }),
    async layout() {
      const r = await fetch('api/layout');
      return r.ok ? r.json() : null;
    },
    setup: {
      get: () => ask('setup'),
      search: address => ask('setup/search', address ? { address } : {}),
      blink: string => ask('setup/blink', string),
      async save(strings, wound) { const now = await ask('setup', { strings, ...(wound ? { wound } : {}) }); poll(); return now; },
    },
    async saveClip(id, video) {
      const r = await fetch('api/clip?id=' + encodeURIComponent(id), { method: 'POST', body: video });
      if (!r.ok) throw new Error('clip: ' + r.status);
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
    next_s: kept.get('rotate') ? Math.max(0, Math.round((next - Date.now()) / 1000)) : null, players: false, strings: [],
  });
  const changed = () => { const s = state(); tell(s); return s; };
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
  return {
    can: { tree: false, setup: false, scan: false, timetable: false, clips: false },
    watch(callback) { tell = callback; turn(); changed(); },
    async show(id, params = {}) {
      if (id !== kept.get('show')?.id) { since = Date.now(); turn(); }
      kept.set({ show: { id, params } });
      return changed();
    },
    async favourite(id, on) {
      const others = kept.get('favourites').filter(x => x !== id);
      kept.set({ favourites: on ? [...others, id] : others });
      return changed();
    },
    async rotate(on) {
      kept.set({ rotate: on });
      // Starting on something that is not a favourite: switch right away.
      turn(on && !kept.get('favourites').includes(kept.get('show')?.id) ? 0 : undefined);
      return changed();
    },
    layout: async () => null,
    async saveClip() { throw new Error('no server'); },
  };
}
