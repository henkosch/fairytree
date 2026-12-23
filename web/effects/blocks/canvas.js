/* What a block paints one layer on: the light of every LED of a string, and
 * how much the layer covers there, so layers can hide or reveal each other.
 */
import { allLeds, bulbId, chanceOf, noise, onNewTree, strings, wide } from '../helpers.js';
import { GLOW_REACH, ballLight } from '../lib/light.js';

/**
 * places                      the LEDs of the string
 * numberOf(index)             the number of one of them in the whole tree
 * breath(index, time, seed, depth)   its own slow breath, to multiply a surface with: 1, or down to 1 - depth
 * between(low, high, use)     calls use(place, index) for those between two heights
 * add(index, colour, strength, covers)   adds light to one; `covers`, 0 to 1, is how much it hides what is below
 * glow(point, size, colour, strength)    adds a soft ball of light at a point of the room
 * light                       what was painted: red, green, blue (255 is full light, more is allowed) and
 *                             how much is covered, for each LED
 */
function newCanvas(string) {
  const places = strings[string - 1], light = new Float64Array(4 * places.length), between = byHeight(places);
  const numberOf = index => bulbId({ string }, index);

  function breath(index, time, seed, depth = 0.45) {
    const number = numberOf(index);
    return 1 - depth * noise(seed * 1000 + number, 1.6 * time + 10 * chanceOf(number));
  }
  function add(index, colour, strength, covers = strength) {
    const at = 4 * index;
    light[at] += colour[0] * strength;
    light[at + 1] += colour[1] * strength;
    light[at + 2] += colour[2] * strength;
    light[at + 3] += covers;
  }
  function glow({ x, y, z }, size, colour, strength = 1) {
    if (strength <= 0.002) return;                           // nobody would see it
    const width = wide(size), reach = GLOW_REACH * width;
    between(z - reach, z + reach, (place, index) => {
      const away2 = (place.x - x) ** 2 + (place.y - y) ** 2 + (place.z - z) ** 2;
      if (away2 < reach * reach) add(index, colour, ballLight(strength, away2, width));
    });
  }
  return { places, numberOf, breath, between, add, glow, light };
}

/** Finds LEDs near a point quickly: a function between(low, high, use) that calls
 * use(place, index) for those from one height to another, and looks at no others. */
function byHeight(places) {
  const order = places.map((_, index) => index).sort((one, other) => places[one].z - places[other].z);
  const heights = Float64Array.from(order, index => places[index].z);
  function firstFrom(low) {
    let from = 0, to = heights.length;
    while (from < to) {
      const half = (from + to) >> 1;
      if (heights[half] < low) from = half + 1;
      else to = half;
    }
    return from;
  }
  return (low, high, use) => {
    for (let k = firstFrom(low); k < heights.length && heights[k] <= high; k++) use(places[order[k]], order[k]);
  };
}

// One for each string, used again and again; and the LEDs of all strings by their height.
const canvases = new Map();
let everywhere = null;
onNewTree(() => {
  canvases.clear();
  everywhere = null;
});
/** The canvas of a string (1, 2, ...), blank. */
export function canvasOf(string) {
  if (!canvases.has(string)) canvases.set(string, newCanvas(string));
  const canvas = canvases.get(string);
  canvas.light.fill(0);
  return canvas;
}
/** Like canvas.between, but among the LEDs of all strings: use(place). */
export function onAllStrings(low, high, use) {
  everywhere ??= byHeight(allLeds);
  everywhere(low, high, use);
}
