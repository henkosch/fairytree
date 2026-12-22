/* Favourites and their rotation: every 2-3 minutes another random favourite.
 * Both are kept, so they survive a restart.
 */
import { now } from '../player/clock.js';
import { log } from './log.js';

const ROTATE_MIN_S = 120, ROTATE_MAX_S = 180;

export function openFavourites(store, show, known) {
  const liked = store.read('favourites');
  const group = liked.groups[0] ??= { id: 'favourites', shows: [] };      // only one so far
  const save = () => store.write('favourites', liked);

  let nextSwitch = 0;
  /** What is on the tree gets a full turn from now. */
  const later = () => { nextSwitch = now() + ROTATE_MIN_S + Math.random() * (ROTATE_MAX_S - ROTATE_MIN_S); };
  function rotate() {
    const pool = group.shows.filter(id => known(id) && id !== show.get().id);
    if (pool.length) {
      const id = pool[Math.floor(Math.random() * pool.length)];
      show.set(id);
      log('rotation', id);
    }
    later();
  }
  later();                                 // after a restart the tree keeps its turn
  // Lights off means off: the rotation waits for somebody to switch them on. Nor
  // does it come between while somebody films the scan pattern.
  const timer = setInterval(() => { if (liked.rotate && ![null, 'scan'].includes(show.get().id) && now() >= nextSwitch) rotate(); }, 2000);

  return {
    state: () => ({ favourites: group.shows, rotate: liked.rotate, next_s: liked.rotate ? Math.max(0, Math.round(nextSwitch - now())) : null }),
    set(id, on) {
      group.shows = group.shows.filter(other => other !== id);
      if (on) group.shows.push(id);
      save();
    },
    setRotation(on) {
      liked.rotate = on;
      save();
      // Starting on something that is not a favourite: switch right away.
      if (on) { if (group.shows.includes(show.get().id)) later(); else nextSwitch = 0; }
    },
    /** What is picked by hand gets its full turn. */
    picked: later,
    close() { clearInterval(timer); },
  };
}
