/* The page's only way to its data. The same methods come in two forms: one
 * asks the server that runs the lights, the other keeps everything in this
 * browser (the online demo, and working on effects).
 *
 * A home can have several trees. Then there is one connection for each, made when
 * somebody looks at it (lookAt), so nothing said about one is taken for another.
 *
 *   can                what this form is able to do; the page hides the rest
 *   watch(tell)        calls tell(state) now and whenever something may have changed
 *   show(id, params, { goOn })   plays a show; the one that is on takes over new parameters.
 *                      `goOn`: a group that takes turns goes on after it
 *   lights({ on, brightness, flashing })
 *   favourite(id, on, group), rotate(on, group)
 *   next()             the next one of the group that takes turns
 *   saveProfile(profile), saveRecipe(recipe), saveGroup(group)     without an id a new one; resolves to its id
 *   remove(id)         a profile, a recipe or a group
 *   timetable({ on, slots, slot, remove, follow })
 *   layout()           the tree's own layout, null if it has none
 *   saveClip(id, video)
 *   setup              what the setup panel asks, and saveTree, removeTree; there if can.setup is
 *   scan               what the phone scan asks, or null
 *   live               what trying code on the real tree asks (panels/code/requests.js), or null
 *   signOut()
 *
 * The state is the one in docs/contracts/http.md, and besides:
 *   show.seconds   for how long the show has been on
 *   answers        false while the server does not answer; the rest is then what it last said
 *   gone           true when this tree was removed
 * The catalogue knows the own shows in it by the time it is told. What the
 * server refuses is an error, with its word for it as `reason`.
 */
import { setOwn } from '../shared/catalogue.js';
import { guarded } from './announcer.js';
import { inBrowser } from './in-browser.js';
import { ownShows } from './own-shows.js';
import { liveRequests, signInAgain } from './panels/code/requests.js';
import { scanRequests } from './panels/scan/requests.js';

const POLL_MS = 3000; // pause between two questions
const PATIENCE_MS = 5000; // for an answer
const AGAIN_MS = 1000; // until the next try without one

/** The address of a request about a tree; without one it is the first. */
const about = tree => path =>
  'api/' + path + (tree ? (path.includes('?') ? '&' : '?') + 'tree=' + encodeURIComponent(tree) : '');

/** Finds out which form applies. Files on GitHub Pages have no server behind
 * them, so there is nothing to ask. `at` is as for lookAt. */
export async function connect(at = {}) {
  if (location.hostname.endsWith('.github.io') || new URLSearchParams(location.search).has('demo')) return inBrowser();
  for (let tries = 0; tries < 3; tries++) {
    try {
      return onServer((await ask(about(at.tree)('state'))).body, at);
    } catch (e) {
      if (e.reason === 'unknown tree') {
        at = { ...at, tree: null };
        continue;
      } // it was removed meanwhile
      if (e.refused || e instanceof SyntaxError) break; // somebody else serves these files
      await new Promise(r => setTimeout(r, AGAIN_MS)); // ours is slow, or the Wi-Fi is
    }
  }
  return inBrowser();
}

/** The same server, with another tree: `tree` is its id. With `all`, what is
 * chosen goes to all trees; everything else is still about that one. It is over
 * when `signal` says so, but a choice on its way still arrives. An error if
 * nobody answers. */
export const lookAt = async at => onServer((await ask(about(at.tree)('state'))).body, at);

/** One question to the server: { body, late_s }, where late_s is how old the answer is on arrival. */
async function ask(address, body, patience = PATIENCE_MS) {
  const post = body !== undefined && {
    method: 'POST',
    ...(body instanceof Blob
      ? { body }
      : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  };
  const from = performance.now();
  const r = await fetch(address, { ...post, signal: AbortSignal.timeout(patience) });
  // A password was set, or changed: the server has a sign-in page in our place.
  if (r.status === 401) return signInAgain();
  if (!r.ok) {
    const answer = await r.json().catch(() => ({}));
    throw Object.assign(new Error(`${address}: ${r.status}`), {
      refused: true,
      status: r.status,
      reason: answer.error ?? '',
      answer,
    });
  }
  return { body: await r.json(), late_s: (performance.now() - from) / 2000 };
}

function onServer(first, { tree, all = false, signal }) {
  const of = about(tree);
  const more = tree ? '&all' : '?all';
  const toAll = path => of(path) + (all ? more : '');
  // Without lights of its own the server plays on made-up strings, and the
  // page is all there is to see. While it starts it does not know them yet.
  function isReal({ players, strings, trees }) {
    if (players === false) return false;
    const hasLights = !strings.length || strings.some(string => string.driver !== 'simulated');
    return hasLights || (all && !!trees?.some(one => one.real));
  }
  const can = { tree: isReal(first), setup: first.players !== false, scan: true, timetable: true, clips: true };
  let tell = () => {};
  let last = first;
  let answers = true;

  // What is on the tree: { id, params, start }. What was chosen here counts at
  // once, and an answer to a question from before the choice is old news,
  // however late it arrives. `turn` tells before from after.
  let show;
  let turn = 0;
  const heard = ({ show: { id, params = {} }, shown_s }, late_s) => ({
    id,
    params,
    start: performance.now() / 1000 - shown_s - late_s,
  });
  show = heard(first, 0);

  let asked = 0;
  let newest = 0; // questions are numbered; an answer older than another one is not used
  let heardAt = performance.now();
  function take({ body, late_s }, number, at) {
    if (at === turn && !waiting) show = heard(body, late_s);
    if (number > newest) {
      newest = number;
      last = body;
      heardAt = performance.now();
    }
    answers = true;
    report();
  }
  /** Seconds until the group's next one: what the server said, less what has passed since. */
  const left = () =>
    typeof last.next_s === 'number' ? Math.max(0, last.next_s - (performance.now() - heardAt) / 1000) : null;
  function report() {
    can.tree = isReal(last);
    if (signal?.aborted) return;
    setOwn({ ...last, effects: ownShows(last.effects) });
    tell({
      ...last,
      show: { id: show.id, params: show.params, seconds: performance.now() / 1000 - show.start },
      next_s: left(),
      answers,
    });
  }
  function silent() {
    if (answers) {
      answers = false;
      report();
    }
  }

  // ------------------------------------------------------------- choices
  // One at a time, and always the newest: while a slider is dragged the ones
  // between are skipped. Without an answer it waits here until the server is back.
  let waiting = null;
  let sending = false;
  let chosen = null;
  async function send() {
    if (sending || !waiting) return;
    sending = true;
    const choice = waiting;
    const number = ++asked;
    try {
      const answer = await ask(toAll('show'), {
        id: choice.id,
        params: choice.params,
        ...(choice.goOn && { go_on: true }),
      });
      if (waiting === choice) {
        waiting = null;
        turn++;
        take(answer, number, turn);
      }
      choice.done();
    } catch (e) {
      if (!e.refused) silent();
      else {
        if (waiting === choice) {
          waiting = null;
          turn++;
        }
        choice.failed(e);
      }
      poll(); // is it there again, and what does it show?
    }
    sending = false;
    if (waiting && answers) setTimeout(send, 100);
  }
  /** Any other change. Resolves to the server's answer. That counts as the
   * newest: a question asked after it may have overtaken it on the way. */
  async function change(path, body) {
    const at = turn;
    try {
      const answer = await ask((path === 'lights' ? toAll : of)(path), body);
      take(answer, ++asked, at);
      return answer.body;
    } catch (e) {
      if (!e.refused) silent();
      throw e;
    }
  }
  /** Saving goes by what the tree shows: a choice still on its way comes first. */
  async function save(path, body) {
    await chosen?.catch(() => {});
    return (await change(path, body)).saved;
  }
  // The brightness is dragged, too: only the newest is sent.
  let level = null;
  let dimming = null;
  async function dim() {
    try {
      while (level) {
        const next = level;
        level = null;
        await change('lights', next);
      }
    } finally {
      dimming = null;
    }
  }

  // ----------------------------------------------------------- questions
  let timer = 0;
  let polling = false;
  let misses = 0;
  async function poll() {
    clearTimeout(timer);
    if (polling || (signal?.aborted && !waiting)) return;
    polling = true;
    const number = ++asked;
    const at = turn;
    try {
      take(await ask(of('state')), number, at);
      misses = 0;
      send();
    } catch (e) {
      if (e.reason === 'unknown tree') {
        waiting?.done();
        waiting = null;
        if (!signal?.aborted) tell({ ...last, answers, gone: true });
      }
      if (++misses > 1) silent();
    }
    polling = false;
    clearTimeout(timer);
    if (!document.hidden) timer = setTimeout(poll, misses ? AGAIN_MS : POLL_MS);
  }

  return {
    can,
    watch(callback) {
      tell = guarded(callback);
      report();
      poll();
      document.addEventListener(
        'visibilitychange',
        () => {
          if (!document.hidden) poll();
        },
        { signal },
      );
    },
    show(id, params = {}, { goOn = false } = {}) {
      turn++;
      show = { id, params, start: id === show.id ? show.start : performance.now() / 1000 };
      const was = waiting;
      const same = was?.id === id;
      waiting?.done();
      report();
      return (chosen = new Promise((done, failed) => {
        waiting = { id, params, goOn: goOn || (same && was.goOn), done, failed };
        send();
      }));
    },
    lights(now) {
      if (Object.keys(now).join() !== 'brightness') return change('lights', now);
      level = now;
      return (dimming ??= dim());
    },
    favourite: (id, on, group) => change('favourite', { id, on, group }),
    rotate: (on, group) => change('rotate', { on, group }),
    // A choice still on its way comes first, or it would undo this one.
    async next() {
      await chosen?.catch(() => {});
      await change('next', {});
    },
    saveProfile: profile => save('profile', profile),
    saveRecipe: recipe => save('recipe', recipe),
    saveGroup: group => save('group', group),
    remove: id => change('remove', { id }),
    timetable: now => change('timetable', now),
    layout: async () => (await ask(of('layout'))).body,
    scan: scanRequests(of),
    live: liveRequests(of, () => poll()),
    // Sending a video and making it small takes a while.
    async saveClip(id, video) {
      await ask(of('clip?id=' + encodeURIComponent(id)), video, 300000);
      poll();
    },
    async signOut() {
      await ask(of('sign-out'), {});
      location.reload();
    },
    setup: {
      // The lights themselves are asked, and some take their time.
      get: async () => (await ask(of('setup'))).body,
      search: async address => (await ask(of('setup/search'), address ? { address } : {}, 15000)).body,
      blink: async string => (await ask(of('setup/blink'), string, 15000)).body,
      async save(setup) {
        const { body } = await ask(of('setup'), setup, 20000);
        poll();
        return body;
      },
      /** { id, name, sample }: without an id a new one; resolves to its id. `sample` (tree-choice.js) is what a
       * tree without strings begins as. */
      saveTree: async changes => (await change('tree', changes)).saved,
      /** How the tree looks in everybody's picture (web/trees/look.js): what is given is changed. */
      saveLook: look => change('look', look),
      removeTree: async id => {
        await ask(of('tree/remove'), { id }, 15000);
        poll();
      },
    },
  };
}
