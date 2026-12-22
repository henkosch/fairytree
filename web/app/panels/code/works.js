/* The programs somebody wrote in this browser: [{ key, name, text, mine }].
 * `mine` is false for one that came from elsewhere, until its reader pressed
 * Run: it must never run by itself. */
import { remembered } from '../../storage.js';

const store = remembered('magic-fairy-tree-code', { works: [], running: '' }, { works: 1 });
const MOST = 100;
export const works = () => store.get('works').filter(w => typeof w.key === 'string' && typeof w.text === 'string').map(w => ({ ...w, name: String(w.name || ''), mine: w.mine === true }));
export const newKey = () => Math.random().toString(36).slice(2, 10);
/** Keeps one, the latest first. False if this browser has no room for it. */
export function keepWork({ key, name, text, mine }) {
  const others = works().filter(w => w.key !== key);
  return others.length < MOST && store.set({ works: [{ key, name, text, mine }, ...others] });
}
export const dropWork = key => store.set({ works: works().filter(w => w.key !== key) });
/** Before a program runs its key is noted, and taken back when it went well. If
 * it was so bad that the whole page went down, it does not run by itself the next time. */
export const starting = key => store.set({ running: key });
export const wentWell = () => { if (store.get('running')) store.set({ running: '' }); };
export const endedBadly = key => store.get('running') === key;

/** A name for the file: small letters, digits and _, as data/effects wants it. */
export const fileName = name => (name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40).replace(/_+$/, '') || 'my_effect') + '.js';
