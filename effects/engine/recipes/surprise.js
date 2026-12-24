/* "Surprise me": a new recipe by chance, but from colours that go together and
 * layers that suit each other. The same seed always gives the same recipe.
 */
import { Random } from '../../helpers.js';
import { PALETTES } from './palettes.js';

/** More often calm than anything else; `undefined` is a recipe without a mood. */
const MOODS = ['calm', 'calm', 'calm', undefined, undefined, undefined, 'party', 'party', 'night'];
/** What a mood asks for: between which speeds, how strong the main layers are, and what the finish gets besides. */
const USUAL = { speeds: [0.8, 1.2], shimmer: 0.8, body: 0.9, finish: { speed: 1 } };
const STYLES = {
  party: { ...USUAL, speeds: [1.3, 2], finish: { speed: 1.3 } },
  // Everything dim and slow.
  night: { speeds: [0.4, 0.7], background: 0.35, shimmer: 0.5, body: 0.25, finish: { strength: 0.3, speed: 0.5 } },
};

/** Something between two numbers, in the steps of 0.05 that the settings have. */
const within = (chance, from, to) => Math.round(20 * chance.uniform(from, to)) / 20;

/** The one that carries the picture, on a dark or softly glowing tree. Each draws its settings by chance. */
const BODIES = {
  bands: (chance, { main }) => ({
    colors: main,
    count: 2 + chance.randrange(3),
    width: within(chance, 0.3, 0.5),
    waviness: within(chance, 0.3, 0.8),
    direction: chance.choice(['sway', 'sway', 'swing', 'swing', 'up', 'clockwise']),
  }),
  ribbon: (chance, { main }) => ({
    colors: main,
    count: Math.min(main.length, 1 + chance.randrange(3)),
    turns: chance.choice([1, 1.5, 2, 2.5]),
    width: within(chance, 0.3, 0.5),
    direction: chance.choice(['up', 'down', 'sway']),
  }),
  curtains: (chance, { main }) => ({ colors: main, size: within(chance, 0.8, 1.6), rays: within(chance, 0.3, 1) }),
  rings: (chance, { main }) => ({
    colors: main,
    size: within(chance, 0.8, 1.8),
    amount: within(chance, 0.45, 0.75),
    rims: 1 + chance.randrange(2),
    fill: within(chance, 0, 0.4),
  }),
  waves: (chance, { main }) => ({
    colors: main,
    amount: within(chance, 0.6, 0.85),
    linger: within(chance, 1, 2.5),
    front: within(chance, 0.4, 1),
    direction: chance.choice(['point', 'around', 'any']),
  }),
  lights: (chance, { main }) => ({
    colors: main,
    count: 5 + chance.randrange(5),
    size: within(chance, 1, 1.6),
    tail: within(chance, 1, 2.5),
    direction: chance.choice(['wander', 'wander', 'up', 'around']),
  }),
  candles: (chance, { main }) => ({
    colors: main.slice(0, 2),
    amount: within(chance, 0.3, 0.7),
    draught: within(chance, 0.6, 1),
  }),
  snow: (chance, { main, spark }) => ({
    colors: [...main, spark],
    amount: within(chance, 0.5, 0.7),
    size: within(chance, 1, 1.5),
    direction: chance.choice(['down', 'up']),
  }),
};
/** The few brightest points, on top of everything. */
const FINISHES = {
  sparkle: (chance, { spark }) => ({
    colors: [spark],
    amount: within(chance, 0.4, 0.75),
    gather: within(chance, 0, 0.7),
  }),
  stars: (chance, { main, spark }) => ({
    colors: [spark, main[0]],
    amount: within(chance, 0.1, 0.25),
    falling: within(chance, 0.2, 0.6),
    strength: 0.8,
  }),
  lights: (chance, { main, spark }) => ({
    colors: [chance.choice(main), spark],
    count: 1 + chance.randrange(2),
    tail: within(chance, 2, 3.5),
    size: 0.6,
  }),
};

export function surprise(seed, name = `Surprise ${seed}`) {
  const chance = Random(seed * 7907 + 3), palette = PALETTES[seed % PALETTES.length];
  const mood = chance.choice(MOODS), style = STYLES[mood] ?? USUAL, speed = within(chance, ...style.speeds);
  // Candles would hardly show a beat.
  const body = chance.choice(Object.keys(BODIES).filter(block => mood !== 'party' || block !== 'candles'));
  const bodySettings = BODIES[body](chance, palette);
  const layers = [
    ground(chance, palette, body, speed, style),
    bodyLayer(chance, body, bodySettings, speed, style),
    ...rhythm(chance, body, mood, speed),
    finish(chance, palette, body, style),
  ];
  return { id: `r-surprise_${seed}`, name, ...(mood && { mood }), layers };
}

// The order in which chance is drawn makes the recipe: people have links to theirs, so it must stay.
const layer = (chance, block, settings) => ({ block, seed: 1 + chance.randrange(9999), ...settings });
/** What lies under everything: clouds or shimmering bulbs in the deep colours. */
function ground(chance, { deep }, body, speed, style) {
  if (chance.random() >= 0.75) {
    const many = within(chance, 0.4, 0.8);
    return layer(chance, 'shimmer', { colors: deep, amount: many, strength: style.shimmer, speed });
  }
  let strength = style.background;
  // Candles want it dark.
  if (!strength) strength = body === 'candles' ? 0.2 : within(chance, 0.25, 0.5);
  return layer(chance, 'background', { colors: deep, strength, speed });
}
function bodyLayer(chance, body, bodySettings, speed, style) {
  const blend = chance.random() < 0.4 ? 'cover' : 'add', hasSpeed = body !== 'candles';
  return layer(chance, body, { ...bodySettings, ...(hasSpeed && { speed }), blend, strength: style.body });
}
/** Something that wakes and rests, so the whole has a rhythm: a beat, now and then waves, or nothing. */
function rhythm(chance, body, mood, speed) {
  if (mood === 'party') {
    const bpm = 88 + 2 * chance.randrange(9), shape = chance.choice(['whole', 'up', 'out', 'sides']);
    return [layer(chance, 'beat', { blend: 'mask', bpm, shape, strength: within(chance, 0.55, 0.75) })];
  }
  if (body === 'waves' || chance.random() >= 0.35) return [];
  const direction = chance.choice(['point', 'around', 'any']), strength = within(chance, 0.5, 0.65);
  return [layer(chance, 'waves', { blend: 'mask', direction, amount: 0.65, linger: 2.5, strength, speed })];
}
function finish(chance, palette, body, style) {
  const block = chance.choice(Object.keys(FINISHES).filter(one => one !== body));
  return layer(chance, block, { ...FINISHES[block](chance, palette), ...style.finish });
}
