/* Now and then a wave with a bright front runs over the tree, and the light
 * behind it stays a while. As a mask it uncovers the layers below: they flare
 * up as it passes and sink back.
 */
import {
  REACH, Random, ZTOP, bell, decay, distance, lighter, noise3, recent, rise, soft, somewhere, tilted, turnBy,
} from '../helpers.js';
import { pick } from '../lib/colour.js';
import { fromMiddle } from '../lib/tree.js';
import { amount, colors, direction, number, often, speed } from './settings.js';

export default {
  id: 'waves', blend: 'add', strength: 0.9,
  settings: [
    colors('#00c8b4', '#5a50ff'),
    speed(),
    amount(),
    number('linger', 0.3, 4, 0.1, 1.5),                      // how long the light stays, in seconds
    number('front', 0, 1, 0.05, 0.6),                        // how bright the front is
    direction('point', 'around', 'any', 'up', 'down'),
  ],
  paint(time, settings, canvas) {
    const { linger, seed } = settings, own = time * settings.speed, lasts = 5 + 3 * linger;
    const every = Math.max(4 * (0.6 + 0.27 * linger) / often(settings.amount), 0.9 * settings.speed);
    const ragged = canvas.places.map(({ x, y, z }) => 2.4 * noise3(seed + 3, 0.25 * x, 0.25 * y, 0.25 * z) - 1.2);
    for (const wave of recent(own, every, lasts)) {
      const chance = Random(seed * 1013 + wave), age = own - (wave + 0.8 * chance.random()) * every;
      if (age < 0 || age > lasts) continue;
      const wayTo = COURSES[settings.direction](somewhere(chance, 0.05, 0.9), chance);
      const strength = chance.uniform(0.7, 1) * rise(age, 0, 0.35 * settings.speed) * decay(age, 2.5 + linger);
      const ends = Math.min(1, (lasts - age) / 1.5), colour = pick(settings.colors, wave);
      // The front is a little uneven.
      const behindAt = (place, index) => PACE * age - wayTo(place) - ragged[index];
      paintWave(canvas, behindAt, colour, strength * ends, own, settings);
    }
  },
};

const PACE = 6.5;                     // LED spacings a second, at speed 1
/** `behindAt` says how far the front has already passed a place; below 0 it is not here yet. */
function paintWave(canvas, behindAt, colour, strength, own, { linger, speed: fast, front, seed }) {
  const width = soft(1.1, PACE * fast), glows = PACE * Math.max(linger, 0.4 * fast), bright = lighter(colour, 0.35);
  canvas.places.forEach((place, index) => {
    const behind = behindAt(place, index);
    if (behind < -3.2 * width) return;
    // The glow begins softly right behind the front.
    const glow = decay(Math.max(0, behind), glows) / (1 + Math.exp(-2 * behind / width));
    canvas.add(index, bright, strength * front * bell(behind, width));
    canvas.add(index, colour, 0.8 * strength * glow * canvas.breath(index, own, seed));
  });
}

/** For each direction how far a place is from where the wave begins, in LED spacings. */
const COURSES = {
  up: () => place => place.z + 2,
  down: () => place => ZTOP + 2 - place.z,
  point: ({ point }) => place => distance(place, point),
  /** Both ways round the tree. */
  around: ({ angle, z }) => place =>
    Math.abs(turnBy(place.angle, angle)) * Math.max(Math.hypot(place.x, place.y), 2) + 0.4 * Math.abs(place.z - z),
  /** A plane from anywhere, right through the tree. */
  any({ angle }, chance) {
    const { n } = tilted(Math.acos(chance.uniform(-1, 1)), angle);
    const fromEdge = Math.hypot(n.x, n.y) * REACH + Math.abs(n.z) * ZTOP / 2 + 2;
    return place => fromMiddle(place, n) + fromEdge;
  },
};
