/* The bass drop, when the music has one. As long as the bass keeps away, rings climb
 * the tree, and every stroke lights them up and pushes them on: the denser it gets, the faster
 * and hotter they are. The first deep drum after that bursts in white gold inside the
 * top of the tree and comes crashing down. While the bass goes on, every deep drum sends a shock wave.
 */
import {
  Random, TAU, ZTOP, addTo, bell, blank, carriedBy, chanceOf, clamp, decay, distance, mix, mod, noise, onSurface, onTrunk, ownSeed,
  placesOf, rise, settle,
} from '../helpers.js';

export default {
  id: 'bass_drop_music', mood: 'party', sound: true, flashes: true,
  defaults: {
    night: [3, 0, 8],
    build: [90, 10, 255], // the rings at first; the more tense it gets, the more they are hot
    hot: [255, 0, 95], cold: [0, 190, 255], // the waves
    burst: [255, 205, 120],
    seed: 92,
  },
  colors(time, settings, sound) {
    const places = placesOf(settings);
    const picture = blank(settings, settings.night.map(value => value * rise(sound.swell, 0, 0.25)));
    const drums = sound.beats.filter(({ age }) => age < BASS_KEPT_S).map(beat => drumOf(beat, sound));
    const deep = drums.filter(({ bass }) => bass > 0.2);
    paintRings(picture, places, tensionOf(deep, sound), climbedBy(time, carriedBy(sound).flow, sound.beats), settings);
    for (const drum of deep) if (drum.age < LASTS_S) paintWave(picture, places, besideDrop(drum, deep), time, settings);
    return settle(picture);
  },
};

// ---------------------------------------------------------------------- the drums
const BASS_KEPT_S = 2.5; // for these the bass before them is still remembered
const QUIET_S = 2; // the bass has to keep away that long
/** How much bass a beat has, and how much of a drop it is, both 0 to 1: a drop comes after a time without bass.
 * What is softer is a snare: in a break, when nothing deep is heard, even that seems to have some. */
function drumOf(beat, sound) {
  let loudest = 0;
  for (let after = 0; after < 0.08; after += 0.01) loudest = Math.max(loudest, sound.ago(Math.max(0, beat.age - after)).bass);
  let sum = 0;
  let looks = 0;
  for (let before = 0.1; before < QUIET_S; before += 0.05, looks++) sum += sound.ago(beat.age + before).bass;
  return { ...beat, bass: rise(loudest, 0.35, 0.75), drop: rise(loudest, 0.6, 0.9) * (1 - rise(sum / looks, 0.08, 0.28)) };
}

/** A drum just after the drop is softer: the burst has the tree to itself. */
function besideDrop(drum, deep) {
  const before = deep.filter(({ number }) => number < drum.number);
  const covered = before.reduce((most, { age, drop }) => Math.max(most, drop * (1 - rise(age - drum.age, 0.3, 1.8))), 0);
  return { ...drum, bass: drum.bass * (1 - 0.7 * covered) };
}

// ------------------------------------------------------------- the rings before the drop
/** How much it builds up, 0 to 1, and how hot the rings are. */
function tensionOf(deep, { swell, beat, beats }) {
  const waits = since => rise(since, 0.7, 1.8);
  const [before, last] = [deep.at(-2)?.age ?? Infinity, deep.at(-1)?.age ?? Infinity];
  // The drum that ends it lets the rings fade, or they would vanish from one picture to the next.
  const fading = last < 0.3 ? waits(before - last) * (1 - rise(last, 0, 0.3)) : 0;
  const strokes = beats.reduce((sum, { age, strength }) => sum + strength * (1 - rise(age, 0.5, 2)), 0);
  const struck = 0.8 + 0.25 * swell + 0.6 * beat;
  return { light: struck * rise(swell, 0, 0.3) * Math.max(waits(last), fading), heat: clamp(strokes / 7, 0, 1) };
}
const PUSH = 1 / 6; // of the way to the next ring
/** How far the rings have climbed, in rings. They go with time and loudness, and every stroke gives them a push. */
function climbedBy(time, flow, beats) {
  const { number = 0, age = Infinity } = beats.at(-1) ?? {};
  const waiting = beats.reduce((sum, beat) => sum + 1 - rise(beat.age, 0, 0.22), 0);
  const pushed = PUSH * (number - waiting);
  // The beats are forgotten after eight seconds. Until then the rings go on to where they are without any push.
  const toNext = (Math.ceil(PUSH * number) - PUSH * number) * rise(age, 4, 7.5);
  return 0.2 * time + 0.6 * flow + pushed + toNext;
}
const RING = 0.075; // how thick a ring is: a small part of the way to the next
function paintRings(picture, places, { light, heat }, climbed, settings) {
  if (light < 0.005) return;
  const colour = mix(settings.build, settings.hot, heat);
  const strength = light * (0.55 + 0.45 * heat);
  places.forEach(({ height }, index) => {
    // One and a half rings fit on the tree. Under each a glow, which begins a little below it.
    const ahead = mod(1.5 * height - climbed, 1);
    const behind = 1 - ahead;
    const glow = 0.4 * behind * decay(behind, 0.22) * (1 - bell(behind, RING));
    addTo(picture[index], colour, strength * (bell(Math.min(ahead, behind), RING) + glow));
  });
}

// ------------------------------------------------------------------- the burst and the waves
const LASTS_S = 2.2;
const WHITE = [255, 240, 225];
/** What a drum sets off. A usual one is a wave from somewhere on the tree, which soon slows down. The drop bursts
 * inside the top of the tree and comes crashing down to the foot: there the whole tree cannot light up at once. */
function waveOf({ number, age, strength, bass, drop }, settings) {
  const chance = Random(settings.seed * 100 + number);
  const beside = onSurface(chance.uniform(0, TAU), ZTOP * chance.uniform(0.08, 0.62));
  const reach = 4 + 2.5 * strength + 21 * drop;
  const slows_s = 0.4 + 1.2 * drop;
  return {
    point: between(beside, onTrunk(0.72 * ZTOP), drop),
    colour: mix(chance.random() < 0.5 ? settings.hot : settings.cold, settings.burst, drop),
    front: reach * (1 - decay(age, slows_s)) + 1.5 * age,
    speed: (reach / slows_s) * decay(age, slows_s),
    light: bass * (0.5 + 0.6 * strength + 0.25 * drop) * rise(age, -0.03, 0.04 + 0.08 * drop) * (1 - rise(age, 0.15, 1.1 + 1.1 * drop)),
  };
}
function paintWave(picture, places, drum, time, settings) {
  const { point, colour, front, speed, light } = waveOf(drum, settings);
  const width = 0.95 + (0.03 - 0.018 * drum.drop) * speed;
  places.forEach((place, index) => {
    const behind = front - distance(place, point); // below 0: it has not come so far
    if (behind < -3 * width) return;
    const edge = bell(behind, width);
    const own = ownSeed(settings, index);
    // The drop leaves golden sparks on some of the lights, the others only a short glow.
    const spark = chanceOf(own + drum.number) < 0.3 ? drum.drop * (0.2 + noise(own, 5 * time)) * decay(behind, 7) : 0;
    addTo(picture[index], colour, light * (0.85 * edge + ((0.24 - 0.12 * drum.drop) * decay(behind, 2.4) + 0.8 * spark) * (1 - edge)));
    addTo(picture[index], WHITE, light * 0.4 * edge * decay(drum.age, 0.3)); // white only at first
  });
}
const between = (from, to, share) => {
  const at = axis => from[axis] + (to[axis] - from[axis]) * share;
  return { x: at('x'), y: at('y'), z: at('z') };
};
