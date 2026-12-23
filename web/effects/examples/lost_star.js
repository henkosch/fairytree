import {
  Random, TAU, ZTOP, addTo, alive, bulbId, chanceOf, cycle, distance, glints, glow, mix, onSurface, onTrunk, ownSeed,
  placesOf, rise, settle, shade, trail,
} from 'magic-fairy-tree';

// A story in four parts: a star falls from the top, lies in the branches and
// waits, the tree lifts it up again, and it shines.
const FALL_S = 4, WAIT_S = 5, LIFT_S = 7, SHINE_S = 6;
const LIFTS_AT = FALL_S + WAIT_S, HOME_AT = LIFTS_AT + LIFT_S, ALL_S = HOME_AT + SHINE_S;

export default {
  title: { en: 'The Lost Star', hu: 'Az elveszett csillag' },
  story: {
    en: 'It fell among the branches. Wait a little: the tree gives it back.',
    hu: 'Az ágak közé esett. Várj egy kicsit: a fa visszaadja.',
  },
  mood: 'calm',
  defaults: { night: [0, 3, 26], star: [255, 200, 90], halo: [30, 190, 90], seed: 5 },
  colors(time, settings) {
    const places = placesOf(settings), { round, age } = cycle(time, ALL_S);
    const picture = places.map((place, index) =>
      shade(settings.night, alive(time, settings, bulbId(settings, index), 0.7)));
    // The branches around it glow green while they carry it.
    const carried = rise(age, FALL_S + 2, LIFTS_AT) * (1 - rise(age, HOME_AT, HOME_AT + 2));
    glow(picture, places, star(round, age, settings), 4, settings.halo, 0.4 * carried);
    paintDust(picture, places, round, age, settings);
    if (age > HOME_AT) paintJoy(picture, places, age - HOME_AT, time, settings);
    const twinkle = 0.8 + 0.2 * alive(3 * time, settings, round);
    glow(picture, places, star(round, age, settings), 1.4, settings.star, 1.2 * twinkle);
    return settle(picture);
  },
};

/** Where the star is, `age` seconds after a round has begun. */
function star(round, age, settings) {
  const chance = Random(settings.seed + round), side = chance.uniform(0, TAU), bottom = chance.uniform(2, 6);
  // Down it falls faster and faster, up it goes gently and winds round the tree.
  const down = Math.min(1, age / FALL_S) ** 2, up = rise(age, LIFTS_AT, HOME_AT);
  const z = ZTOP + (bottom - ZTOP) * (down - up);
  return onSurface(side + 1.2 * down + TAU * 1.5 * up, z, z > ZTOP - 1 ? 0 : 0.3);
}

/** Its trail: dust that stays where the star has been. */
function paintDust(picture, places, round, age, settings) {
  for (const { number, born, age: since } of trail(age, 0.08, 2.5)) {
    const left = 1 - since / 2.5, strength = 0.3 * left ** 2 * chanceOf(97 * round + number);
    glow(picture, places, star(round, born, settings), 0.75, mix(settings.halo, settings.star, left), strength);
  }
}

/** Home again, its light runs down the whole tree and sinks back. */
function paintJoy(picture, places, since, time, settings) {
  places.forEach((place, index) => {
    const behind = 7 * since - distance(place, onTrunk(ZTOP));  // below 0: it is not here yet
    const light = rise(behind, 0, 4) * (1 - rise(since, 3, SHINE_S));
    const glitter = glints(time, ownSeed(settings, index), 1.8, 0.5, 0.12, 0.4);
    addTo(picture[index], settings.star, light * (0.12 + glitter));
  });
}
