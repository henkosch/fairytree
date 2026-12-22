/* Favourites and their rotation: every 2-3 minutes another random favourite.
 * Kept in favourites.json, so both survive a restart.
 */
import fs from 'node:fs';
import path from 'node:path';
import { chosen, choose } from '../player/choice.js';
import { names } from '../player/effects.js';

const FAVOURITES = path.join(import.meta.dirname, '..', 'favourites.json');
const ROTATE_MIN_S = 120, ROTATE_MAX_S = 180;
let liked = { favourites: [], rotate: false };
try { liked = { ...liked, ...JSON.parse(fs.readFileSync(FAVOURITES, 'utf8')) }; } catch (e) { /* none yet */ }
const saveLiked = () => fs.writeFileSync(FAVOURITES, JSON.stringify(liked, null, 2));
let nextSwitch = 0;
/** The running effect gets a full turn from now. */
const later = () => { nextSwitch = Date.now() + 1000 * (ROTATE_MIN_S + Math.random() * (ROTATE_MAX_S - ROTATE_MIN_S)); };
function rotateNow() {
  const known = names(), now = chosen();
  const pool = liked.favourites.filter(n => known.includes(n) && n !== now);
  if (pool.length) {
    const name = pool[Math.floor(Math.random() * pool.length)];
    choose(name);
    console.log(new Date().toLocaleTimeString(), 'rotation', name);
  }
  later();
}
if (liked.rotate) later();      // after a restart the effect on the tree keeps its turn
setInterval(() => {
  if (!liked.rotate || Date.now() < nextSwitch) return;
  try { rotateNow(); } catch (e) { console.log('rotation failed:', e.message); later(); }
}, 2000);
export const likedState = () => ({ favourites: liked.favourites, rotate: liked.rotate, next_s: liked.rotate ? Math.max(0, Math.round((nextSwitch - Date.now()) / 1000)) : null });

export function setFavourite(effect, on) {
  liked.favourites = liked.favourites.filter(n => n !== effect);
  if (on) liked.favourites.push(effect);
  saveLiked();
}
export function setRotation(on) {
  liked.rotate = on;
  saveLiked();
  // Starting on something that is not a favourite: switch right away.
  if (on) { if (liked.favourites.includes(chosen())) later(); else nextSwitch = 0; }
}
/** A hand-picked effect gets its full turn. */
export function picked() { if (liked.rotate) later(); }
