/* The programs somebody wrote in this browser: [{ key, name, text, mine }].
 * `mine` is false for one that came from elsewhere, until its reader pressed
 * Run: it must never run by itself. */
const NAME = 'magic-fairy-tree-code', MOST = 100;
const isObject = v => typeof v === 'object' && v !== null && !Array.isArray(v);
let kept = {};                           // for a browser that stores nothing: then it lasts until the page is closed
/** Always as it is stored now: another tab may be writing, too. */
function load() { try { const v = JSON.parse(localStorage.getItem(NAME)); return isObject(v) ? v : kept; } catch (e) { return kept; } }
function store(changes) {
  kept = { ...load(), ...changes };
  try { localStorage.setItem(NAME, JSON.stringify(kept)); return true; } catch (e) { return false; }
}
const signature = ({ name, text }) => JSON.stringify([name, text]);
/** Each with `seen`: what it was when it was read or kept here the last time. */
export const works = () => (Array.isArray(load().works) ? load().works : []).filter(w => isObject(w) && typeof w.key === 'string' && typeof w.text === 'string')
  .map(({ key, name, text, mine }) => { const one = { key, name: String(name || ''), text, mine: mine === true }; return { ...one, seen: signature(one) }; });
/** What somebody changed in a step of the tutorial, under a key of its own. They are not in the list. */
export const lessonKey = n => `lesson-${n}`;
export const ownWorks = () => works().filter(w => !/^lesson-\d+$/.test(w.key));
/** What the tutorial remembers: { step, done: [n], seen: ['check'] }. */
export const progress = () => { const { step, done, seen } = isObject(load().tutorial) ? load().tutorial : {}; return { step: Number.isInteger(step) && step > 0 ? step : 1, done: Array.isArray(done) ? done : [], seen: Array.isArray(seen) ? seen : [] }; };
export const remember = changes => store({ tutorial: { ...progress(), ...changes } });
export const newKey = () => Math.random().toString(36).slice(2, 10);
/** Keeps one, the latest first. If another tab changed the same one meanwhile, this
 * becomes a new one beside it, and the answer is 'beside'. False if this browser has no room for it. */
export function keepWork(work) {
  const all = works(), there = all.find(w => w.key === work.key), beside = !!there && work.seen !== undefined && there.seen !== work.seen;
  if (beside) work.key = newKey();
  const others = all.filter(w => w.key !== work.key).map(({ seen, ...w }) => w), { key, name, text, mine } = work;
  // It is another program now: what the one before did does not count any more.
  if (there && there.text !== text) wentWell(work.key);
  if (others.length >= MOST || !store({ works: [{ key, name, text, mine }, ...others] })) return false;
  work.seen = signature(work);
  return beside ? 'beside' : true;
}
export const dropWork = key => store({ works: works().filter(w => w.key !== key).map(({ seen, ...w }) => w) });
/** Before a program runs its key is noted, and taken back when it came to an end.
 * If it was so bad that the whole page went down, it stays noted: then it does not
 * run by itself, in the editor or for its picture, until it has been changed or
 * somebody started it and it went well. */
const noted = () => { const { running } = load(); return Array.isArray(running) ? running : running ? [running] : []; };
let latest = null;                       // the one that the editor on this page started last
export function starting(key, { forPicture = false } = {}) {
  if (!forPicture) latest = key;
  store({ running: [...noted().filter(k => k !== key), key] });
}
export function wentWell(key = latest) { if (noted().includes(key)) store({ running: noted().filter(k => k !== key) }); }
export const endedBadly = key => noted().includes(key);

/** A name for the file: small letters, digits and _, as data/effects wants it. */
export const fileName = name => (name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40).replace(/_+$/, '') || 'my_effect') + '.js';
