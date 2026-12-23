/* What an effect can use, ours and yours: import { glow, settle } from 'magic-fairy-tree'.
 * The same name works in Node (player/effects.js) and in the browser (the import
 * map in index.html). What each is for: AGENTS.md. This list is a promise: it
 * may grow a little, but nothing leaves it, for somebody's effect may use it.
 */
// Numbers, and distances and directions in the room
export { TAU, mod, clamp, distance, dot, turnBy, turned, tilted } from './lib/math.js';
// How light comes, goes and ends
export { smooth, rise, bell, decay, comeAndGo, blink, soft } from './lib/curves.js';
export { rgb, mix, shade, addTo, tintTo, ramp, between, lighter } from './lib/colour.js';
// Chance that is the same everywhere, and smooth noise
export { Random, chanceOf, noise, noise3, fbm3 } from './lib/random.js';
// The tree: its LEDs, and points on it
export { ZTOP, REACH, strings, allLeds, landmarks, placesOf, likeFirst, bulbId, onNewTree } from './lib/tree.js';
export { radiusAt, onSurface, onTrunk, pointAt, somewhere, spiral, wide, wire, repeat } from './lib/tree.js';
// Painting
export { blank, paintBy, glow, cover, spot, settle } from './lib/light.js';
export { byNight, dimmed, awake, slow, glimmer } from './lib/dim.js';
// When things happen
export { cycle, recent, trail, happenings, uneven, alive, glints, beatAt, pulse } from './lib/time.js';
