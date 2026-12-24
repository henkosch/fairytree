/* The programs somebody wrote in this browser: [{ key, name, text, trusted }], and `own` for a step of the
 * tutorial that was set back to its first code: the version that stood there before.
 * Only a `trusted` one may run by itself. One that came from elsewhere is not, until
 * its reader has pressed Run. */
const NAME = 'magic-fairy-tree-code';
const MOST = 100;
const isObject = v => typeof v === 'object' && v !== null && !Array.isArray(v);
let kept = {}; // for a browser that stores nothing: then it lasts until the page is closed
/** Always as it is stored now: another tab may be writing, too. */
function load() {
  try {
    const v = JSON.parse(localStorage.getItem(NAME));
    return isObject(v) ? v : kept;
  } catch (e) {
    return kept;
  }
}
function store(changes) {
  kept = { ...load(), ...changes };
  try {
    localStorage.setItem(NAME, JSON.stringify(kept));
    return true;
  } catch (e) {
    return false;
  }
}
/** Those that this browser had no room for. They are in the list like the others, but only until the
 * page is closed; so the browser asks before that. */
let homeless = [];
const askFirst = e => {
  e.preventDefault();
};
function setHomeless(list) {
  homeless = list;
  if (list.length) globalThis.addEventListener?.('beforeunload', askFirst);
  else globalThis.removeEventListener?.('beforeunload', askFirst);
}
export const isHomeless = key => homeless.some(w => w.key === key);
const signature = ({ name, text }) => JSON.stringify([name, text]);
/** One as it is used here. `seen` is what it was when it was read or kept here the last time.
 * What was stored before `trusted` had that name called it `mine`. */
function asKept({ key, name, text, own, mine, trusted = mine }) {
  const one = { key, name: String(name || ''), text, trusted: trusted === true };
  if (typeof own === 'string') one.own = own;
  return { ...one, seen: signature(one) };
}
const stored = () =>
  (Array.isArray(load().works) ? load().works : [])
    .filter(w => isObject(w) && typeof w.key === 'string' && typeof w.text === 'string')
    .map(asKept);
export const works = () => [
  ...homeless.map(w => ({ ...w, seen: signature(w) })),
  ...stored().filter(w => !isHomeless(w.key)),
];
/** Stores exactly these. False if they are too many, or if the browser has no room for them. */
function storeThese(list) {
  return list.length <= MOST && store({ works: list.map(({ seen, ...work }) => work) });
}
const isIn = (list, { key }) => list.some(one => one.key === key);
/** Stores a list, and those without a home behind it: perhaps there is room for them now. False if the list does
 * not fit. */
function storeAll(list) {
  const waiting = homeless.filter(one => !isIn(list, one));
  if (storeThese([...list, ...waiting])) {
    setHomeless([]);
    return true;
  }
  if (!waiting.length) return false;
  // There is no room for them. What stood there of them before stays at least.
  const before = stored().filter(one => isIn(waiting, one));
  if (!storeThese([...list, ...before])) return false;
  setHomeless(waiting);
  return true;
}
/** What somebody changed in a step of the tutorial, under a key of its own. They are not in the list. */
export const lessonKey = n => `lesson-${n}`;
export const ownWorks = () => works().filter(w => !/^lesson-\d+$/.test(w.key));
/** What the tutorial remembers: { step, done: [n], seen: ['check'] }; `tab`: the hint about the key was read. */
export const progress = () => {
  const { step, done, seen, tab } = isObject(load().tutorial) ? load().tutorial : {};
  return {
    step: Number.isInteger(step) && step > 0 ? step : 1,
    done: Array.isArray(done) ? done : [],
    seen: Array.isArray(seen) ? seen : [],
    tab: tab === true,
  };
};
export const remember = changes => store({ tutorial: { ...progress(), ...changes } });
export const newKey = () => Math.random().toString(36).slice(2, 10);
/** Keeps one, the latest first. If another tab changed the same one meanwhile, this
 * becomes a new one beside it, and the answer is 'beside'. False if this browser has no room for it:
 * then it lasts until the page is closed. */
export function keepWork(work) {
  const all = works();
  const there = all.find(w => w.key === work.key);
  const beside = !!there && work.seen !== undefined && there.seen !== work.seen;
  if (beside) work.key = newKey();
  // It is another program now: what the one before did does not count any more.
  if (there && there.text !== work.text) wentWell(work.key);
  const { key, name, text, trusted, own } = work;
  const one = { key, name, text, trusted, own };
  work.seen = signature(work);
  if (!storeAll([one, ...stored().filter(w => w.key !== key && !isHomeless(w.key))])) {
    setHomeless([one, ...homeless.filter(w => w.key !== key)]);
    return false;
  }
  return beside ? 'beside' : true;
}
export function dropWork(key) {
  setHomeless(homeless.filter(w => w.key !== key));
  storeAll(stored().filter(w => w.key !== key && !isHomeless(w.key)));
}
/** Before a program runs its key is noted, and taken back when it came to an end.
 * If it was so bad that the whole page went down, it stays noted: then it does not
 * run by itself, in the editor or for its picture, until it has been changed or
 * somebody started it and it went well. */
const noted = () => {
  const { running } = load();
  if (Array.isArray(running)) return running;
  // An older page noted one only.
  return running ? [running] : [];
};
let latest = null; // the one that the editor on this page started last
const running = new Map(); // key -> who on this page runs it just now: that has not ended badly
/** `by` is 'editor', 'picture' or 'replay': they do not know of each other. */
export function starting(key, { by = 'editor' } = {}) {
  if (by === 'editor') latest = key;
  running.set(key, new Set(running.get(key)).add(by));
  store({ running: [...noted().filter(k => k !== key), key] });
}
export function wentWell(key = latest, { by = 'editor' } = {}) {
  running.get(key)?.delete(by);
  if (running.get(key)?.size) return; // another one is still at it
  running.delete(key);
  if (noted().includes(key)) store({ running: noted().filter(k => k !== key) });
}
export const endedBadly = key => noted().includes(key) && !running.has(key);

/** A name for the file: small letters, digits and _, as data/effects wants it. */
export const fileName = name =>
  (name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40)
    .replace(/_+$/, '') || 'my_effect') + '.js';
