/* Rockets climb the tree and burst into two shells of sparks, one inside the
 * other. They sink, cool to embers and crackle out.
 */
import {
  Random, TAU, ZTOP, addTo, bell, blank, chanceOf, decay, distance, glow, mix, noise, onSurface, placesOf, radiusAt,
  recent, rise, settle,
} from '../helpers.js';

export default {
  id: 'fireworks',
  mood: 'party',
  flashes: true,
  defaults: {
    every_s: 1.7,                     // from one rocket to the next
    rise_s: 1.0, life_s: 2.4,         // how long it climbs, and how long its sparks live
    burst_leds: 7,                    // how far they fly
    shell_leds: 1.1,                  // how thick a shell is
    gravity: 2.2,
    ember: [255, 40, 0],
    seed: 2024,
  },
  colors(time, settings) {
    const places = placesOf(settings), picture = blank(settings, [0, 0, 0]);
    for (const number of recent(time, settings.every_s, 1.2 * settings.rise_s + settings.life_s)) {
      if (number < 0) continue;                              // the first one starts with the effect
      const rocket = rocketOf(number, settings), age = time - rocket.starts, since = age - rocket.climbs;
      if (age < 0 || since > settings.life_s) continue;
      if (since < 0) paintRocket(picture, places, rocket, age / rocket.climbs, time, settings);
      else paintBurst(picture, places, rocket, since, time, settings);
    }
    return settle(picture);
  },
};

const COLOURS = [
  [255, 25, 0], [255, 150, 15], [30, 255, 60], [40, 90, 255], [255, 0, 150], [255, 215, 170], [150, 40, 255],
];
/** What a rocket is like: when it `starts`, how long it `climbs`, where it bursts, how large, in which colours. */
function rocketOf(number, settings) {
  const chance = Random(settings.seed * 7 + number);
  const starts = (number + chance.uniform(0, 0.5)) * settings.every_s;
  const climbs = settings.rise_s * chance.uniform(0.8, 1.2);
  const angle = chance.uniform(0, TAU), z = ZTOP * chance.uniform(0.4, 0.85);
  const size = settings.burst_leds * chance.uniform(0.7, 1.25);
  const outer = chance.choice(COLOURS), inner = chance.random() < 0.4 ? chance.choice(COLOURS) : outer;
  return { number, starts, climbs, angle, z, size, outer, inner };
}

/** A hot head and a sputtering tail. The rocket gets slower towards the top. */
function paintRocket(picture, places, rocket, share, time, settings) {
  const angle = rocket.angle + 0.5 * share, z = rocket.z * (1 - (1 - share) ** 2);
  glow(picture, places, onSurface(angle, z, 0.3), 0.7, [255, 190, 90]);
  for (let k = 1; k <= 5; k++) {
    const point = onSurface(angle - 0.03 * k, z - 1.1 * k, 0.3);
    const sputter = noise(9 * rocket.number + k, 9 * time);
    glow(picture, places, point, 0.6, settings.ember, 0.55 * (1 - k / 6) * sputter);
  }
}

const FLASH_S = 0.18;
/** A white flash, then two shells that open quickly and slow down. Near the end sparks crackle inside them. */
function paintBurst(picture, places, rocket, since, time, settings) {
  const share = since / settings.life_s, middle = onSurface(rocket.angle, rocket.z, -0.45 * radiusAt(rocket.z));
  middle.z -= settings.gravity * since ** 2 / 2;
  if (since < FLASH_S) glow(picture, places, middle, 2.4, [255, 240, 225], 1.6 * (1 - since / FLASH_S));

  const radius = rocket.size * (1 - decay(since, 1 / 3.2)), fade = (1 - share) ** 1.6, cool = rise(share, 0.35, 0.85);
  const outer = mix(rocket.outer, settings.ember, cool), inner = mix(rocket.inner, settings.ember, cool);
  places.forEach((place, index) => {
    const away = distance(place, middle);
    if (away > radius + 4) return;
    addTo(picture[index], outer, fade * bell(away - radius, settings.shell_leds));
    addTo(picture[index], inner, fade * 0.8 * bell(away - 0.55 * radius, settings.shell_leds));
    const isCrackling = share > 0.5 && away < radius + 1 && crackles(rocket.number, index, time);
    if (isCrackling) addTo(picture[index], [255, 225, 190], 2.2 * (1 - share));
  });
}
/** Fourteen times a second another eighth of the LEDs flashes. */
const crackles = (number, index, time) => chanceOf((Math.floor(14 * time) + 1000 * number) * 211 + index) > 0.88;
