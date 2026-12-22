/* The page's only way to its data. The same methods come in two forms: one
 * asks the server that runs the lights, the other keeps everything in this
 * browser (the online demo, and working on effects).
 *
 *   can                what this form is able to do; the page hides the rest
 *   watch(tell)        calls tell(state) now and whenever something may have changed
 *   show(id, params)   plays a show; the one that is on takes over new parameters
 *   lights({ on, brightness, flashing })
 *   favourite(id, on, group), rotate(on, group)
 *   saveProfile(profile), saveRecipe(recipe), saveGroup(group)     without an id a new one; the state then says its id as `saved`
 *   remove(id)         a profile, a recipe or a group
 *   timetable({ on, slots, follow })
 *   layout()           the tree's own layout, null if it has none
 *   saveClip(id, video)
 *
 * The state is the one in docs/architecture.md, and `show.seconds`: for how
 * long the show has been on. It is null while the server does not answer. The
 * catalogue knows its profiles and recipes by the time it is told. What is refused is an
 * error, with the server's word for it as `reason`.
 */
import { setOwn } from './catalogue.js';
import { inBrowser } from './in-browser.js';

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
    setOwn(state);
    return { ...state, show: { id: null, params: {}, ...state.show, seconds: Number.isFinite(since) ? Math.max(0, (Date.now() - ahead - since) / 1000) : 0 } };
  }
  async function ask(path, body) {
    const r = await fetch('api/' + path, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) throw Object.assign(new Error(`${path}: ${r.status}`), { reason: await r.json().then(a => a.error, () => '') });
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
  /** While a slider is dragged only the latest value is worth sending. */
  function latest(path) {
    let waiting = null, sending = null;
    async function send() {
      try {
        while (waiting) {
          const body = waiting; waiting = null;
          await change(path, body);
          if (waiting) await new Promise(r => setTimeout(r, 100));
        }
      } finally { sending = null; }
    }
    return body => { waiting = body; return sending ??= send(); };
  }
  const show = latest('show'), brightness = latest('lights');
  return {
    can: { tree: first.players !== false, setup: true, scan: true, timetable: true, clips: true },
    watch(callback) {
      tell = callback; tell(read(first));
      setInterval(() => { if (!document.hidden) poll(); }, POLL_MS);
      document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
      poll();
    },
    show: (id, params = {}) => show({ id, params }),
    lights: now => (Object.keys(now).join() === 'brightness' ? brightness(now) : change('lights', now)),
    favourite: (id, on, group) => change('favourite', { id, on, group }),
    rotate: (on, group) => change('rotate', { on, group }),
    saveProfile: profile => change('profile', profile),
    saveRecipe: recipe => change('recipe', recipe),
    saveGroup: group => change('group', group),
    remove: id => change('remove', { id }),
    timetable: now => change('timetable', now),
    async layout() {
      const r = await fetch('api/layout');
      return r.ok ? r.json() : null;
    },
    async saveClip(id, video) {
      const r = await fetch('api/clip?id=' + encodeURIComponent(id), { method: 'POST', body: video });
      if (!r.ok) throw new Error('clip: ' + r.status);
    },
  };
}
