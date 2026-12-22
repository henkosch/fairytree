/* "Surprise me": a new recipe by chance, but from colours that go together and
 * layers that suit each other. The same seed always gives the same recipe.
 */
import { Random } from '../lib/random.js';
import { PALETTES } from './palettes.js';

const MOODS = ['calm', 'calm', 'calm', undefined, undefined, undefined, 'party', 'party', 'night'];

/** Fits a number to the steps of 0.05 that the settings have. */
const between = (r, a, b) => Math.round(20 * r.uniform(a, b)) / 20;
/** The one that carries the picture, on a dark or softly glowing tree. */
const BODIES = {
  bands: (r, c) => ({ colors: c.main, count: 2 + r.randrange(3), width: between(r, 0.3, 0.5), waviness: between(r, 0.3, 0.8), direction: r.choice(['sway', 'sway', 'swing', 'swing', 'up', 'clockwise']) }),
  ribbon: (r, c) => ({ colors: c.main, count: Math.min(c.main.length, 1 + r.randrange(3)), turns: r.choice([1, 1.5, 2, 2.5]), width: between(r, 0.3, 0.5), direction: r.choice(['up', 'down', 'sway']) }),
  curtains: (r, c) => ({ colors: c.main, size: between(r, 0.8, 1.6), rays: between(r, 0.3, 1) }),
  rings: (r, c) => ({ colors: c.main, size: between(r, 0.8, 1.8), amount: between(r, 0.45, 0.75), rims: 1 + r.randrange(2), fill: between(r, 0, 0.4) }),
  waves: (r, c) => ({ colors: c.main, amount: between(r, 0.6, 0.85), linger: between(r, 1, 2.5), front: between(r, 0.4, 1), direction: r.choice(['point', 'around', 'any']) }),
  lights: (r, c) => ({ colors: c.main, count: 5 + r.randrange(5), size: between(r, 1, 1.6), tail: between(r, 1, 2.5), direction: r.choice(['wander', 'wander', 'up', 'around']) }),
  candles: (r, c) => ({ colors: c.main.slice(0, 2), amount: between(r, 0.3, 0.7), draught: between(r, 0.6, 1) }),
  snow: (r, c) => ({ colors: [...c.main, c.spark], amount: between(r, 0.5, 0.7), size: between(r, 1, 1.5), direction: r.choice(['down', 'up']) }),
};
const FINISHES = {
  sparkle: (r, c) => ({ colors: [c.spark], amount: between(r, 0.4, 0.75), gather: between(r, 0, 0.7) }),
  stars: (r, c) => ({ colors: [c.spark, c.main[0]], amount: between(r, 0.1, 0.25), falling: between(r, 0.2, 0.6), strength: 0.8 }),
  lights: (r, c) => ({ colors: [r.choice(c.main), c.spark], count: 1 + r.randrange(2), tail: between(r, 2, 3.5), size: 0.6 }),
};

export function surprise(seed, name = `Surprise ${seed}`) {
  const r = Random(seed * 7907 + 3), c = PALETTES[seed % PALETTES.length], mood = r.choice(MOODS), night = mood === 'night', party = mood === 'party';
  const speed = night ? between(r, 0.4, 0.7) : party ? between(r, 1.3, 2) : between(r, 0.8, 1.2);
  const layers = [], add = (block, settings) => layers.push({ block, seed: 1 + r.randrange(9999), ...settings });
  // Candles would hardly show a beat.
  const body = r.choice(Object.keys(BODIES).filter(b => !(party && b === 'candles'))), dressed = BODIES[body](r, c);
  if (r.random() < 0.75) add('background', { colors: c.deep, strength: night ? 0.35 : body === 'candles' ? 0.2 : between(r, 0.25, 0.5), speed });
  else add('shimmer', { colors: c.deep, amount: between(r, 0.4, 0.8), strength: night ? 0.5 : 0.8, speed });
  add(body, { ...dressed, ...(body !== 'candles' && { speed }), blend: r.random() < 0.4 ? 'cover' : 'add', strength: night ? 0.25 : 0.9 });
  // Something that wakes and rests, so the whole has a rhythm.
  if (party) add('beat', { blend: 'mask', bpm: 100 + 2 * r.randrange(11), shape: r.choice(['whole', 'up', 'out', 'sides']), strength: between(r, 0.55, 0.75) });
  else if (body !== 'waves' && r.random() < 0.35) add('waves', { blend: 'mask', direction: r.choice(['point', 'around', 'any']), amount: 0.65, linger: 2.5, strength: between(r, 0.5, 0.65), speed });
  const finish = r.choice(Object.keys(FINISHES).filter(b => b !== body));
  add(finish, { ...FINISHES[finish](r, c), ...(night && { strength: 0.3 }), speed: party ? 1.3 : night ? 0.5 : 1 });
  return { id: `r-surprise_${seed}`, name, ...(mood && { mood }), layers };
}
