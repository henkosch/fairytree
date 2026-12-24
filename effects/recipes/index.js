/* Effects made in the lab, ready to play and to learn from: plain data, as
 * anybody can make them on the page or by hand (docs/contracts/effects.md, Recipe).
 * What is left out has its usual value. Their texts are in
 * shared/locales/<language>/effects.js, under the id.
 */
/** Those that flash (docs/contracts/effects.md, Effect): measured, not judged. */
export const FLASHING = ['r-masquerade'];
export const RECIPES = [
  // Curtains that smoulder until a surge runs round the tree and wakes them.
  { id: 'r-polar_night', name: 'Polar Night', mood: 'calm', layers: [
    { block: 'curtains', colors: ['#00be5f', '#7800b4', '#c80078'], rays: 0.8, strength: 1 },
    { block: 'waves', blend: 'mask', strength: 0.85, direction: 'around', linger: 2.5, front: 1, amount: 0.55, seed: 4 },
    { block: 'background', colors: ['#00083c', '#001e46'], strength: 0.2 },
    { block: 'stars', colors: ['#d7e1ff', '#aac3ff'], amount: 0.1, falling: 0.35, strength: 0.8 },
  ] },
  // A low fire, candles above it, and sparks that fly up between them.
  { id: 'r-hearth', name: 'By the Hearth', mood: 'calm', layers: [
    { block: 'fire', height: 0.35, colors: ['#5a0000', '#c81400', '#ff5a0a'], speed: 0.8, strength: 0.4 },
    { block: 'lights', direction: 'up', count: 4, colors: ['#ffc864', '#ff500a'], tail: 0.8, size: 0.45, speed: 1.5 },
    { block: 'candles', amount: 0.12, draught: 0.6, colors: ['#ff780f'], seed: 5 },
  ] },
  { id: 'r-lanterns', name: 'Wishing Lanterns', mood: 'calm', layers: [
    { block: 'background', colors: ['#0a0f5a', '#001446'], strength: 0.2 },
    { block: 'stars', colors: ['#8caaff', '#d7e1ff'], amount: 0.08, falling: 0, strength: 0.5 },
    { block: 'lights', direction: 'up', count: 6, colors: ['#ff7814', '#ff961e'], size: 1.3, tail: 0.5, speed: 0.4, seed: 3 },
  ] },
  // One warm light with a long trail, in a cold white world.
  { id: 'r-sleigh', mood: 'calm', name: 'Sleigh Ride', layers: [
    { block: 'background', colors: ['#00145a', '#000a32'], strength: 0.25 },
    { block: 'snow', colors: ['#c8dcff', '#5a82ff'], amount: 0.45, size: 0.9, seed: 2 },
    { block: 'lights', direction: 'around', count: 1, colors: ['#ffa028', '#ff3c14'], size: 1.4, tail: 4, speed: 0.8, seed: 4 },
  ] },
  { id: 'r-rain_lake', mood: 'calm', name: 'Rain on the Lake', layers: [
    { block: 'background', colors: ['#001e78', '#005064', '#0a0a5a'], strength: 0.25 },
    { block: 'rings', colors: ['#28a0ff', '#00d2be', '#6e5aff'], rims: 2, fill: 0, amount: 0.6, strength: 1 },
    { block: 'sparkle', colors: ['#c8f0ff'], amount: 0.5, gather: 0.5 },
  ] },
  { id: 'r-masquerade', name: 'Masquerade', mood: 'party', layers: [
    { block: 'waves', direction: 'around', colors: ['#ff0a50', '#ff780a', '#a014ff'], amount: 0.7, speed: 1.3, linger: 0.8, front: 0.8, strength: 1 },
    { block: 'beat', shape: 'whole', bpm: 96, strength: 0.6, linger: 0.4 },
    { block: 'sparkle', colors: ['#ffdca0'], amount: 0.55, gather: 0.3 },
  ] },
  { id: 'r-ice_disco', name: 'Ice Disco', mood: 'party', layers: [
    { block: 'rings', colors: ['#00a0ff', '#3c50ff', '#00d2dc'], rims: 1, fill: 0.15, amount: 0.7, size: 1.2, speed: 1.4, strength: 1 },
    { block: 'beat', shape: 'out', bpm: 116, strength: 0.85, linger: 0.3 },
    { block: 'sparkle', colors: ['#e6f5ff'], amount: 0.6 },
  ] },
  { id: 'r-owl_light', name: 'Owl Light', mood: 'night', layers: [
    { block: 'shimmer', colors: ['#001e28', '#00280f'], amount: 0.35, strength: 0.6, speed: 0.6 },
    { block: 'stars', colors: ['#5a6eff'], amount: 0.06, falling: 0, strength: 0.5 },
    { block: 'lights', count: 2, colors: ['#ff8c1e'], tail: 3, speed: 0.6, size: 1.2, strength: 1 },
  ] },
];
