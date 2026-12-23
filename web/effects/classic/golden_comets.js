/* Golden comets climb the tree one after the other. */
import { TAU, ZTOP, addTo, bell, blank, glow, mix, mod, onSurface, placesOf, rgb, rise, settle } from '../helpers.js';
import { wire } from '../lib/wire.js';

const defaults = {
  background: [0, 0, 34],
  tail: [255, 110, 0],
  core: [0, 53, 32],                  // on top of the gold, in the middle of the head
  lap_s: 10,                          // the way from the foot to the tip
};
export default [
  { id: 'golden_comets', mood: 'party', defaults, colors: alongTheWire },
  { id: 'golden_comets_3d', mood: 'calm', defaults, colors: roundTheTree },
];

// ------------------------------------------------------------------------- round the tree
const COMETS = 5;                     // evenly spread over the way
function roundTheTree(time, settings) {
  const places = placesOf(settings), picture = blank(settings, settings.background);
  for (let number = 0; number < COMETS; number++) {
    paintComet(picture, places, mod(time / settings.lap_s + number / COMETS, 1), settings);
  }
  return settle(picture);
}
/** Its way round the tree, four times: where it is after a share of it. */
const path = share => onSurface(TAU * 4 * share, ZTOP * share, 0.2);
const GRAINS = 13, GRAIN = 1.2 / 110;                        // the tail, and from one grain of it to the next
function paintComet(picture, places, share, { tail, core }) {
  for (let grain = GRAINS; grain >= 1; grain--) {
    const at = share - grain * GRAIN;
    // The tail grows out of the foot. Its grains fade in there, or they would show one by one.
    const strength = (1 - grain / (GRAINS + 1)) ** 1.6 * rise(at / GRAIN, 0, 3);
    glow(picture, places, path(at), 0.9, tail, 0.55 * strength);
  }
  glow(picture, places, path(share), 1, tail, 0.9);
  glow(picture, places, path(share), 0.7, core, 1);
}

// ------------------------------------------- the first version: the same along the wire
const APART = 40;                     // steps of wire from one comet to the next
const TAIL = 16;
function alongTheWire(time, settings) {
  const { step } = wire(settings), travelled = 4 + 200 / settings.lap_s * time;
  return placesOf(settings).map((_, index) => {
    const behind = mod(travelled - index * step + 10, APART) - 10;         // below 0: the comet is still to come
    const head = bell(behind, 1.35), tail = behind < 0 ? head : (1 - rise(behind, 0, TAIL)) ** 1.6;
    const colour = mix(settings.background, settings.tail, 0.55 * tail + 0.45 * head);
    addTo(colour, settings.core, head);
    return rgb(...colour);
  });
}
