/* Effects made in the lab, ready to play and to learn from: plain data, as
 * anybody can make them on the page or by hand (docs/architecture.md, Recipe).
 * What is left out has its usual value. Their texts are in
 * web/locales/<language>/recipes.js, under the id.
 */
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
    { block: 'candles', amount: 0.2, draught: 0.6, colors: ['#ff8c28', '#ffa03c'], seed: 5 },
    { block: 'snow', direction: 'up', colors: ['#ff7814', '#ff500a'], size: 0.7, speed: 1.6, amount: 0.55, seed: 8 },
  ] },
  { id: 'r-lanterns', name: 'Wishing Lanterns', mood: 'calm', layers: [
    { block: 'background', colors: ['#0a0f5a', '#280a5a', '#001446'], strength: 0.3 },
    { block: 'stars', colors: ['#8caaff', '#d7e1ff'], amount: 0.12, falling: 0, strength: 0.55 },
    { block: 'snow', direction: 'up', colors: ['#ff6e14', '#ff8c1e', '#ff4614'], size: 1.2, amount: 0.55, seed: 3 },
  ] },
  { id: 'r-gift_wrap', name: 'Gift Wrap', layers: [
    { block: 'shimmer', colors: ['#006e23', '#005a28'], amount: 0.5, strength: 0.4 },
    { block: 'ribbon', blend: 'cover', colors: ['#c80014', '#ff780f'], count: 2, turns: 1.5, width: 0.35, direction: 'sway', strength: 1 },
    { block: 'sparkle', colors: ['#ffdca0'], amount: 0.45, gather: 0.4 },
  ] },
  { id: 'r-rain_lake', name: 'Rain on the Lake', layers: [
    { block: 'background', colors: ['#001e78', '#005064', '#0a0a5a'], strength: 0.25 },
    { block: 'rings', colors: ['#28a0ff', '#00d2be', '#6e5aff'], rims: 2, fill: 0, amount: 0.6, strength: 1 },
    { block: 'sparkle', colors: ['#c8f0ff'], amount: 0.5, gather: 0.5 },
  ] },
  { id: 'r-carousel', name: 'Midnight Carousel', mood: 'party', layers: [
    { block: 'bands', direction: 'clockwise', count: 4, colors: ['#ff0f6e', '#ff6e0a', '#7814ff', '#00a0d2'], width: 0.5, waviness: 0.4, speed: 2 },
    { block: 'beat', shape: 'whole', bpm: 116, strength: 0.75, linger: 0.35 },
    { block: 'lights', direction: 'around', count: 4, colors: ['#ff9628'], tail: 1.5, size: 0.6 },
    { block: 'sparkle', colors: ['#fff0dc'], amount: 0.7 },
  ] },
  { id: 'r-ice_disco', name: 'Ice Disco', mood: 'party', layers: [
    { block: 'beat', blend: 'add', shape: 'up', bpm: 122, colors: ['#0050ff', '#6414ff', '#00b4c8'], strength: 0.9, linger: 0.3 },
    { block: 'ribbon', blend: 'multiply', colors: ['#ffffff'], count: 3, turns: 1, width: 0.55, speed: 2.5, strength: 0.6 },
    { block: 'sparkle', colors: ['#e6f5ff'], amount: 0.8, gather: 0.2, speed: 1.4 },
  ] },
  { id: 'r-owl_light', name: 'Owl Light', mood: 'night', layers: [
    { block: 'background', colors: ['#001e14', '#00142d', '#0a0528'], strength: 0.7, contrast: 1 },
    { block: 'shimmer', colors: ['#0a3200', '#002814'], amount: 0.35, strength: 0.5, speed: 0.5 },
    { block: 'lights', count: 3, colors: ['#783c05', '#005a32'], tail: 1.5, speed: 0.4, size: 0.8, strength: 0.7 },
  ] },
];
