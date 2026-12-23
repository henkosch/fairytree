import {
  Random, TAU, ZTOP, addTo, alive, blank, bulbId, chanceOf, distance, glints, glow, mix, onSurface, onTrunk, placesOf,
  rise, settle,
} from 'magic-fairy-tree';

// A story in three parts: a star falls from the top, lies in the branches
// and waits, and the tree lifts it up again.
const FALL_S = 4, WAIT_S = 5, LIFT_S = 7, SHINE_S = 6, ALL_S = FALL_S + WAIT_S + LIFT_S + SHINE_S;

/** Where the star is, `age` seconds after a round has begun. */
function where(round, age, settings) {
  const chance = Random(settings.seed + round), side = chance.uniform(0, TAU), bottom = chance.uniform(2, 6);
  // Down it falls faster and faster, up it goes gently and winds round the tree.
  const down = Math.min(1, age / FALL_S) ** 2, up = rise(age, FALL_S + WAIT_S, FALL_S + WAIT_S + LIFT_S);
  const z = ZTOP + (bottom - ZTOP) * (down - up);
  return onSurface(side + 1.2 * down + TAU * 1.5 * up, z, z > ZTOP - 1 ? 0 : 0.3);
}
export default {
  title: { en: 'The Lost Star', hu: 'Az elveszett csillag' },
  story: { en: 'It fell among the branches. Wait a little: the tree gives it back.', hu: 'Az ágak közé esett. Várj egy kicsit: a fa visszaadja.' },
  mood: 'calm',
  defaults: { night: [0, 3, 26], star: [255, 200, 90], halo: [30, 190, 90], seed: 5 },
  colors(time, settings) {
    const places = placesOf(settings), picture = blank(settings, settings.night), round = Math.floor(time / ALL_S), age = time - round * ALL_S;
    places.forEach((place, index) => {
      const life = alive(time, settings, bulbId(settings, index), 0.7);
      picture[index] = picture[index].map(value => value * life);
    });
    const at = where(round, age, settings), found = age - FALL_S - WAIT_S - LIFT_S;  // below 0: it is still on its way
    // The branches around it glow green while they carry it.
    const carried = rise(age, FALL_S + 2, FALL_S + WAIT_S) * (1 - rise(age, ALL_S - SHINE_S, ALL_S - SHINE_S + 2));
    glow(picture, places, at, 4, settings.halo, 0.4 * carried);
    // Its trail: dust that stays where the star has been.
    for (let grain = Math.ceil((age - 2.5) / 0.08); grain * 0.08 < age; grain++) {
      if (grain < 0) continue;
      const left = 1 - (age - grain * 0.08) / 2.5;
      glow(picture, places, where(round, grain * 0.08, settings), 0.75, mix(settings.halo, settings.star, left), 0.3 * left ** 2 * chanceOf(97 * round + grain));
    }
    // Home again, its light runs down the whole tree and sinks back.
    if (found > 0) places.forEach((place, index) => {
      const behind = 7 * found - distance(place, onTrunk(ZTOP));
      const light = rise(behind, 0, 4) * (1 - rise(found, 3, SHINE_S));
      addTo(picture[index], settings.star, light * (0.12 + glints(time, bulbId(settings, index) + settings.seed, 1.8, 0.5, 0.12, 0.4)));
    });
    glow(picture, places, at, 1.4, settings.star, 1.2 * (0.8 + 0.2 * alive(3 * time, settings, round)));
    return settle(picture);
  },
};
