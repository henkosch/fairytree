/* Calm snowfall. Near flakes are bright and fast, far ones dim, blue and slow.
 * All of them sway, lean together in the breeze, come down on a branch, glitter
 * once more and melt. Now it snows thicker, now thinner.
 */
import {
  TAU, ZTOP, addTo, allLeds, bell, blank, mix, noise, placesOf, radiusAt, recent, rise, settle, somewhere, strings,
  turnBy, wide,
} from '../helpers.js';

export default {
  id: 'snow_3d',
  mood: 'calm',
  defaults: {
    every_s: 0.42,                    // from one flake to the next, when it snows hard
    speed_leds: 2.4, sway_leds: 0.8, melt_s: 7, size_leds: 0.85,
    night: [0, 0, 6], flake: [225, 232, 255],
    ice: [60, 110, 255],              // the colour of far flakes, and of those that melt
    seed: 2412,
  },
  colors(time, settings) {
    const places = placesOf(settings), picture = blank(settings, settings.night);
    const events = { every: settings.every_s, lasts: longestLife(settings), seed: settings.seed * 53, late: 1 };
    for (const { age, chance } of recent(time, events)) {
      if (chance.random() > thickness(time - age, settings)) continue;
      const flake = flakeOf(chance, settings), lies = age - flake.falls;     // below 0 while it is in the air
      if (lies > settings.melt_s) continue;
      paintFlake(picture, places, where(flake, age, time, settings), look(flake, age, lies, settings), settings);
    }
    return settle(picture);
  },
};

// ------------------------------------------------------------------------- the way of a flake
const SKY = ZTOP + 2;                 // where the flakes come from
const SLOWEST = 0.65;                 // the pace of the farthest flake
const longestLife = ({ speed_leds: speed, melt_s }) => SKY / (SLOWEST * speed) + melt_s;

/** What chance has decided about a flake: how `near` it is (0 to 1), its `speed`, at which `angle` it
 * comes down, how long it `falls`, how it sways, and when it `glitters` as it lies there. */
function flakeOf(chance, settings) {
  const near = chance.random() ** 1.5, speed = settings.speed_leds * (SLOWEST + 0.7 * near);
  const { angle, z: branch } = somewhere(chance, 0.3, 23.2), falls = (SKY - branch) / speed;
  const sway = { pace: chance.uniform(0.7, 1.2), phase: chance.uniform(0, TAU) };
  return { near, speed, angle, falls, sway, glitters: chance.uniform(1, 4) };
}
/** How many of the flakes there are, 0 to 1, in spells. On a few LEDs fewer, or the tree drowns in them. */
const thickness = (born, { seed }) => (0.3 + 0.9 * noise(seed + 2, 0.07 * born)) * Math.min(1, allLeds.length / 250);

/** Where it is now, and how far from the trunk. The last bit it goes straight down onto its branch. */
function where({ speed, angle, falls, sway }, age, time, settings) {
  const fallen = Math.min(age, falls), free = rise(falls - fallen, 0, 1.5);
  const z = SKY - speed * fallen, radius = Math.max(radiusAt(z), 1.5);
  const swayed = settings.sway_leds * Math.sin(sway.pace * fallen + sway.phase);
  return { angle: angle + free * (swayed + breeze(time, settings)) / radius, z, radius };
}
/** All of them lean together, slowly, this way and that. */
const breeze = (time, { seed }) => 1.6 * (noise(seed + 1, 0.11 * time) - 0.5);

/** Its colour and how much light it has: far flakes and melting ones are blue and dim. */
function look({ near, glitters }, age, lies, settings) {
  const melted = Math.max(0, lies) / settings.melt_s, cold = Math.min(1, 0.35 * (1 - near) + 1.2 * melted);
  const lastGlitter = lies > 0 ? 0.5 * bell(lies - glitters, 0.18) : 0;
  const light = (0.4 + 0.8 * near) * (1 - melted) ** 1.6 + lastGlitter;
  return { colour: mix(settings.flake, settings.ice, cold), light: light * rise(age, 0, 0.8) };
}

// ------------------------------------------------------------------------- its light on the LEDs
/** A flake shares the same amount of light among the LEDs near it, on all strings: so it glides
 * from one to the next and does not blink. On a tree with many LEDs it has more to share. */
function paintFlake(picture, places, point, { colour, light }, settings) {
  const size = wide(settings.size_leds), touched = ledsNear(places, point, size);
  let total = 0;
  for (const leds of strings) {
    for (const { share } of leds === places ? touched : ledsNear(leds, point, size)) total += share;
  }
  const strength = 1.7 * Math.max(1, allLeds.length / 400) * light / (total + 0.35);
  for (const { index, share } of touched) addTo(picture[index], colour, strength * share);
}
/** The LEDs of a string near a flake, each with the `share` it takes. What counts is where they are when one
 * looks at the tree, not how deep between the branches. */
function ledsNear(leds, { angle, z, radius }, size) {
  const found = [], reach = 3 * size;
  for (let index = 0; index < leds.length; index++) {
    const above = leds[index].z - z;
    if (above > reach || above < -reach) continue;           // most LEDs are dealt with here
    const beside = turnBy(leds[index].angle, angle) * radius;
    const away = Math.sqrt(above * above + beside * beside);
    if (away < reach) found.push({ index, share: bell(away, size) });
  }
  return found;
}
