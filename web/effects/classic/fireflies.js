/* Fireflies wander over the tree in the summer grass, each flashing at its own
 * pace. Now and then they fall into step: one begins, and the flash runs
 * through all of them, four times. Then each goes its own way again.
 */
import {
  Random, TAU, addTo, bell, cycle, distance, landmarks, likeFirst, mix, mod, placesOf, pointAt, rise, wide,
} from '../helpers.js';
import { crests } from '../lib/curves.js';
import { finish } from '../lib/light.js';

const defaults = {
  night: [0, 3, 7], grass: [2, 7, 2],
  glow: [150, 235, 25],               // a flash at its brightest
  ember: [120, 38, 0],                // and what it cools to while it fades
  halo: [12, 38, 6],                  // the shine around it
  core_leds: 0.8, halo_leds: 2.4,     // how large both are
  count: 30, seed: 839,
  period_min_s: 3.2, period_max_s: 7.5,                      // from one flash of a fly to its next
  rise_s: 0.22, hold_s: 0.12, fade_s: 0.55,                  // the course of a flash
  wander_leds: 7, bob_leds: 2.5,      // how far they stray from home: sideways, up and down
  wander_min_s: 8, wander_max_s: 20,  // how long that takes
  sync_every_s: 26, sync_beats: 4, sync_beat_s: 1.35,        // the flashes in step
  sync_speed: 16,                     // how fast each of them runs through the tree, in LED spacings a second
};
export default [
  {
    id: 'fireflies', mood: 'calm', defaults,
    colors: (time, settings) => fireflies(likeFirst(settings), likeFirst(settings), time, settings),
    forString: (settings, number) => ({ ...settings, seed: settings.seed + number - 1 }),
  },
  {
    id: 'fireflies_3d', mood: 'calm', defaults: { ...defaults, count: 60 },
    colors: (time, settings) => fireflies(placesOf(settings), landmarks, time, settings),
  },
];

/** Paints the LEDs at the `places`; the flies live around the `homes`. */
function fireflies(places, homes, time, settings) {
  const picture = places.map((_, index) => meadow(index, time, settings));
  const lineup = lineupAt(homes, time, settings);
  for (const fly of swarm(homes.length, settings)) {
    const point = wandering(fly, homes[fly.home], time, settings);
    const own = flash(mod(time / fly.period + fly.phase, 1) * fly.period, settings);
    const together = flashInStep(lineup, point, settings);
    paintFly(picture, places, point, fly.bright * (own + (together - own) * lineup.share), settings);
  }
  return finish(picture);
}
/** A faint green moves through the grass. */
function meadow(index, time, { night, grass }) {
  const colour = [...night];
  addTo(colour, grass, crests(Math.sin(0.21 * time + 0.09 * index), 2));
  return colour;
}

// ----------------------------------------------------------------------------- one firefly
const swarms = new Map();
/** The flies with what is their own: at which of the `homes` each lives, its pace, its brightness, its four `sways`. */
function swarm(homes, { count, seed, period_min_s, period_max_s, wander_min_s, wander_max_s }) {
  const key = [homes, count, seed, period_min_s, period_max_s, wander_min_s, wander_max_s].join();
  if (!swarms.has(key)) {
    const chance = Random(seed);
    const sway = () => ({
      size: chance.uniform(0.5, 1),
      pace: TAU / chance.uniform(wander_min_s, wander_max_s),
      start: chance.uniform(0, TAU),
    });
    swarms.set(key, Array.from({ length: count }, (_, number) => ({
      home: Math.floor((number + chance.random()) * homes / count),
      period: chance.uniform(period_min_s, period_max_s), phase: chance.random(),
      bright: chance.uniform(0.55, 1),
      sways: [sway(), sway(), sway(), sway()],
    })));
  }
  return swarms.get(key);
}
/** Where a fly is just now: it strays round its home, sideways by two of its sways, up and down by the others. */
function wandering({ sways }, home, time, { wander_leds, bob_leds }) {
  const [left, right, up, down] = sways.map(({ size, pace, start }) => size * Math.sin(pace * time + start) / 1.5);
  const radius = Math.max(2, Math.hypot(home.x, home.y));
  return pointAt(home.angle + wander_leds * (left + right) / radius, radius, home.z + bob_leds * (up + down));
}
/** How bright a fly is so long after its flash began: quickly up, held for a moment, slowly down. */
function flash(age, { rise_s, hold_s, fade_s }) {
  if (age < rise_s) return rise(age, 0, rise_s);
  return Math.min(1, Math.exp((rise_s + hold_s - age) / fade_s));
}
function paintFly(picture, places, point, light, settings) {
  if (light < 0.01) return;
  const core = wide(settings.core_leds), halo = wide(settings.halo_leds), reach = 3.2 * halo;
  const colour = mix(settings.ember, settings.glow, light ** 0.6);
  places.forEach((place, index) => {
    if (Math.abs(place.z - point.z) > reach) return;         // most LEDs are dealt with here
    const away = distance(place, point);
    if (away > reach) return;
    addTo(picture[index], colour, light * bell(away, core));
    addTo(picture[index], settings.halo, light * bell(away, halo));
  });
}

// ------------------------------------------------------------------------ the flashes in step
const GATHER_S = 2;                   // so long they take to fall into step, and out of it
/** Now and then all flash together. `share` says how much, 0 to 1; `since` how long
 * ago the first of these flashes began, and `origin` the place where they begin. */
function lineupAt(homes, time, { seed, sync_every_s, sync_beats, sync_beat_s }) {
  const { round, age } = cycle(time, sync_every_s), since = age - 0.6 * sync_every_s;
  const untilEnd = sync_beats * sync_beat_s - since;
  const share = Math.max(0, Math.min(1, (since + GATHER_S) / GATHER_S, (untilEnd + GATHER_S) / GATHER_S));
  return { share, since, origin: homes[Random(seed * 31 + round).randrange(homes.length)] };
}
/** Each flash runs from the origin through the tree, so it comes to a fly a little later. */
function flashInStep({ share, since, origin }, point, settings) {
  if (share === 0) return 0;
  const here = since - distance(point, origin) / settings.sync_speed;
  const seen = settings.rise_s + settings.hold_s + 5 * settings.fade_s;    // after that nothing is left of it
  let light = 0;
  for (let beat = 0; beat < settings.sync_beats; beat++) {
    const age = here - beat * settings.sync_beat_s;
    if (age < seen) light = Math.max(light, flash(age, settings));
  }
  return light;
}
