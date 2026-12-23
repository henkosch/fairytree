/* A clear night: some bulbs are stars, most of them faint and a few bright, all
 * twinkling, and now and then one falls and leaves a trail.
 */
import { Random, TAU, ZTOP, chanceOf, decay, noise, onSurface, recent, rise, soft } from '../helpers.js';
import { pick } from '../lib/colour.js';
import { amount, colors, number, often, speed } from './settings.js';

export default {
  id: 'stars', blend: 'add', strength: 0.9,
  settings: [
    colors('#d7e1ff', '#ffbe78', '#8caaff'),
    speed(),
    amount(0.45),
    number('falling', 0, 1, 0.05, 0.4),                      // how often one falls
  ],
  paint(time, settings, canvas) {
    paintSky(canvas, time, settings);
    if (settings.falling) paintFallingStars(canvas, time, settings);
  },
};

function paintSky(canvas, time, { colors: list, speed: fast, amount: many, seed }) {
  const share = Math.max(many, 0.05);                        // of the bulbs that are stars
  canvas.places.forEach((_, index) => {
    const star = seed * 1000 + canvas.numberOf(index) * 5, size = (chanceOf(star) - 1 + share) / share;
    if (size <= 0) return;
    const twinkle = 0.25 + 0.75 * rise(noise(star + 2, 1.7 * time * fast ** 0.6), 0.1, 0.8);
    const breath = 0.6 + 0.4 * noise(star + 3, 0.3 * time * fast);
    const colour = list[Math.floor(chanceOf(star + 1) ** 1.5 * list.length)];                  // most have the first
    canvas.add(index, colour, (0.12 + 0.88 * size ** 2.5) * twinkle * breath);
  });
}

const FLIES_S = 1, FADES_S = 0.9;
function paintFallingStars(canvas, time, { colors: list, speed: fast, falling, seed }) {
  const lasts = FLIES_S + FADES_S, own = time * fast, every = 5 / often(falling);
  for (const star of recent(own, every, lasts * fast)) {
    // The speed says how often one falls; it flies at a pace of its own.
    const chance = Random(seed * 1000 + 19 * star), since = (own - (star + 0.8 * chance.random()) * every) / fast;
    if (since >= 0 && since <= lasts) paintFall(canvas, chance, since, pick(list, star));
  }
}
const GRAINS = 34;
/** The grains of its trail stay where it flew. */
function paintFall(canvas, chance, since, colour) {
  const angle = chance.uniform(0, TAU), z = ZTOP * chance.uniform(0.65, 0.97);
  const aside = chance.random() < 0.5 ? -1.5 : 1.5, deep = chance.uniform(8, 13);
  const ends = Math.min(1, (FLIES_S + FADES_S - since) / 0.3);
  for (let grain = 0; grain <= GRAINS; grain++) {
    const share = grain / GRAINS, age = since - share * FLIES_S;
    if (age <= 0) return;                                    // it has not come that far yet
    const light = 0.55 * rise(age, 0, 0.09) * decay(age, 0.28) * ends;
    canvas.glow(onSurface(angle + aside * share, z - deep * share), soft(0.65, 8), colour, light);
  }
}
