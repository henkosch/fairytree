/* What an effect in data/effects/ can use: import { glow, settle } from 'magic-fairy-tree'.
 * The same name works in Node (player/effects.js) and in the browser (the import
 * map in index.html). What each is for: AGENTS.md. Only add here: somebody's
 * effect may use any of them.
 */
// Numbers, colours, directions
export { TAU, mod, clamp, smooth, rgb, lerp3, ramp, turnBy, dist3, dot3, tilted } from './lib/math.js';
// Chance that is the same everywhere, and smooth noise
export { Random, h01, noise, noise3, fbm3 } from './lib/random.js';
// The tree
export { ZTOP, REACH, strings, allLeds, landmarks, geo, likeFirst, bulbId, heightOf, radiusAt, onSurface, onTrunk, pointAt, spiral, wide, wire, repeat, onNewTree } from './lib/tree.js';
// Painting
export { blank, glow, cover, spot, settle, paintBy, addTo, tintTo, glints, blink } from './lib/light.js';
export { dimmed, awake, slow, glimmer, byNight } from './lib/dim.js';
// When things happen
export { happenings, alive, hit, pulse, beatAt } from './lib/time.js';
export { rise, soft, uneven, between, lighter } from './blocks/tools.js';
