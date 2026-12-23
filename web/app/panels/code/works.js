/* The programs somebody wrote in this browser: [{ key, name, text, trusted }], and `own` for a step of the
 * tutorial that was set back to its first code: the version that stood there before.
 * Only a `trusted` one may run by itself. One that came from elsewhere is not, until
 * its reader has pressed Run. */
const NAME = 'magic-fairy-tree-code', MOST = 100;
/** What the helpers were called while the program was being made. Whoever tried
 * the editor then keeps a program that runs. */
const FORMER = { geo: 'placesOf', lerp3: 'mix', dist3: 'distance', dot3: 'dot', h01: 'chanceOf' };
const FORMER_PLACES = ['height', 'angle', 'x', 'y', 'z'];          // place[4] was z
export const upToDate = text => text
  .replace(/(?<![\w.])(geo|lerp3|dist3|dot3|h01)\b(?= *[(,}])/g, name => FORMER[name])
  .replace(/\bplace\[([0-4])\]/g, (_, k) => `place.${FORMER_PLACES[k]}`);
const isObject = v => typeof v === 'object' && v !== null && !Array.isArray(v);
let kept = {};                           // for a browser that stores nothing: then it lasts until the page is closed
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
  const one = { key, name: String(name || ''), text: upToDate(text), trusted: trusted === true };
  if (typeof own === 'string') one.own = upToDate(own);
  return { ...one, seen: signature(one) };
}
const stored = () => (Array.isArray(load().works) ? load().works : []).filter(w => isObject(w) && typeof w.key === 'string' && typeof w.text === 'string')
  .map(asKept);
export const works = () => [...homeless.map(w => ({ ...w, seen: signature(w) })), ...stored().filter(w => !isHomeless(w.key))];
/** Stores a list, those without a home first: perhaps there is room for them now. False if not all of them fit. */
function storeAll(list) {
  const plain = some => some.map(({ seen, ...w }) => w), others = homeless.filter(w => !list.some(o => o.key === w.key)), older = stored().filter(w => others.some(o => o.key === w.key)), all = [...plain(list), ...others];
  if (all.length <= MOST && store({ works: all })) {
    setHomeless([]);
    return true;
  }
  // Otherwise at least what stood there before stays.
  if (others.length && list.length + older.length <= MOST && store({ works: plain([...list, ...older]) })) {
    setHomeless(others);
    return true;
  }
  return false;
}
/** What somebody changed in a step of the tutorial, under a key of its own. They are not in the list. */
export const lessonKey = n => `lesson-${n}`;
export const ownWorks = () => works().filter(w => !/^lesson-\d+$/.test(w.key));
/** What the tutorial remembers: { step, done: [n], seen: ['check'] }; `tab`: the hint about the key was read. */
export const progress = () => {
  const { step, done, seen, tab } = isObject(load().tutorial) ? load().tutorial : {};
  return { step: Number.isInteger(step) && step > 0 ? step : 1, done: Array.isArray(done) ? done : [], seen: Array.isArray(seen) ? seen : [], tab: tab === true };
};
export const remember = changes => store({ tutorial: { ...progress(), ...changes } });
export const newKey = () => Math.random().toString(36).slice(2, 10);
/** Keeps one, the latest first. If another tab changed the same one meanwhile, this
 * becomes a new one beside it, and the answer is 'beside'. False if this browser has no room for it:
 * then it lasts until the page is closed. */
export function keepWork(work) {
  const all = works(), there = all.find(w => w.key === work.key), beside = !!there && work.seen !== undefined && there.seen !== work.seen;
  if (beside) work.key = newKey();
  // It is another program now: what the one before did does not count any more.
  if (there && there.text !== work.text) wentWell(work.key);
  const { key, name, text, trusted, own } = work, one = { key, name, text, trusted, own };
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
let latest = null;                       // the one that the editor on this page started last
const running = new Map();               // key -> who on this page runs it just now: that has not ended badly
/** `by` is 'editor', 'picture' or 'replay': they do not know of each other. */
export function starting(key, { by = 'editor' } = {}) {
  if (by === 'editor') latest = key;
  running.set(key, new Set(running.get(key)).add(by));
  store({ running: [...noted().filter(k => k !== key), key] });
}
export function wentWell(key = latest, { by = 'editor' } = {}) {
  running.get(key)?.delete(by);
  if (running.get(key)?.size) return;                  // another one is still at it
  running.delete(key);
  if (noted().includes(key)) store({ running: noted().filter(k => k !== key) });
}
export const endedBadly = key => noted().includes(key) && !running.has(key);

/** A name for the file: small letters, digits and _, as data/effects wants it. */
export const fileName = name => (name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40).replace(/_+$/, '') || 'my_effect') + '.js';
