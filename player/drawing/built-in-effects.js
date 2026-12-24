/* The effects that come with the program (effects/), as they are now (shared/node/hot-reload.js),
 * and the tree they stand on. */
import { loadFresh } from '../../shared/node/hot-reload.js';
import livingRoom from '../../shared/trees/living_room.js';
import { directRun } from './direct-run.js';

let now;                                 // the modules in use: { draw, catalogue, openEffectHost, openToSound }
let layout = livingRoom;                 // of the tree in use
await loadFresh(
  [
    'effects/engine/draw.js', 'effects/engine/catalogue/catalogue.js', 'effects/engine/effect-host.js',
    'effects/engine/hearing/to-sound.js',
  ],
  ([draw, catalogue, { openEffectHost }, { openToSound }]) => {
    draw.useTree(layout);
    now = { draw, catalogue, openEffectHost, openToSound };
  },
);

/** Puts the tree of a layout into use (without one: the living-room tree). One that cannot be used is
 * an error, and the tree stays as it was. */
export function useLayout(next) {
  now.draw.useTree(next ?? livingRoom);
  layout = next ?? livingRoom;
}
export const layoutInUse = () => layout;
export const strings = () => now.draw.strings();
/** How many LEDs string n (1, 2, ...) has in the layout. */
export const pointsOf = n => strings()[n - 1]?.length ?? 0;
export const isMeasuring = id => now.catalogue.isMeasuring(id);

/** effects/engine/hearing/to-sound.js, on the tree in use. */
export const openToSound = how => now.openToSound(how);

/** What draws one of ours, by its id, on the tree of a layout (effect-run.js). */
export function runOf(id, on) {
  const show = now.catalogue.find(id);
  if (!show) throw new Error('no effect ' + id);
  return directRun(show.effect, on, now);
}
