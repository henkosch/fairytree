/* A mirror ball. The music turns it, and at every strong beat its spots jump on to
 * other places, light up and fade. Every few beats a new colour climbs up through them.
 */
import {
  TAU, addTo, bell, carriedBy, chanceOf, decay, mix, mod, paintBy, pick, radiusAt, rise, shade, wide,
} from '../helpers.js';

export default {
  id: 'disco_music', mood: 'party', sound: true, flashes: true,
  defaults: {
    colour_1: [255, 165, 70], colour_2: [70, 110, 255], colour_3: [255, 30, 120], colour_4: [0, 205, 190],
    white: [255, 240, 220], // the edge of a new colour, and the middle of a spot on the beat
    seed: 94,
  },
  colors(time, settings, sound) {
    const awake = rise(sound.swell, 0, 0.25);
    const { now, before, climbed } = coloursNow(sound.beats, settings);
    const jumps = jumpsNow(sound.beats, settings);
    const turned = TURNS * (carriedBy(sound).flow + 0.25 * time);
    return paintBy(settings, (height, angle, { z }) => {
      const isNew = 1 - rise(height, climbed - 0.1, climbed + 0.1);
      const edge = bell(height - climbed, 0.06);
      const colour = shade(now, 0.02 * awake);
      const shown = mix(before, now, isNew);
      for (const { number, along, up, light, size } of jumps) {
        const { away, shines } = nearest(angle, z, turned + along, 0.12 * Math.sin(0.4 * time) + up, number);
        const spot = awake * light * shines * bell(away, size);
        addTo(colour, shown, spot);
        addTo(colour, settings.white, spot * (0.65 * edge + 0.3 * light * spot ** 2));
      }
      return colour;
    });
  },
};

const TURNS = 0.24; // round the trunk while the music is loud for a second
const SPOTS = 4; // in each row
const ROW = 5.4; // LED spacings from one row to the next

// ------------------------------------------------------------------------- the spots
const STRONG = 0.45; // what is weaker lets them glide on
const LEAVES_S = 0.5; // so long the spots of before can still be seen
/** All the spots at once, where the latest beats have put them: { number, along, up, light, size }. */
function jumpsNow(beats, { seed }) {
  const strong = beats.filter(({ strength }) => strength > STRONG);
  const jumps = strong.map(({ number, age, strength }, i) => {
    const leaves = 1 - rise(strong[i + 1]?.age ?? 0, 0, LEAVES_S);
    const flare = strength ** 1.5 * decay(age, 0.45);
    return {
      number,
      along: chanceOf(seed * 100 + number),
      up: chanceOf(seed * 200 + number),
      light: rise(age, -0.03, 0.03) * leaves * (GLIDES + (1.8 - GLIDES) * flare),
      size: wide(0.88 + 0.35 * flare),
    };
  });
  // Beats are forgotten after eight seconds; before that the spots of a ball that nothing pushes take over.
  const alone = rise(strong.at(-1)?.age ?? Infinity, 4, 7.5);
  if (jumps.length) jumps.at(-1).light *= 1 - alone;
  jumps.push({ number: 0, along: 0, up: 0, light: GLIDES * alone, size: wide(0.88) });
  return jumps.filter(({ light }) => light > 0.004);
}
const GLIDES = 0.45; // how bright the spots are between the beats

/** How far a place is `away` from the middle of the nearest spot, in LED spacings, and how much that one `shines`: at
 * each jump other ones do. In every other row the spots are between those of its neighbours. */
function nearest(angle, z, turned, up, number) {
  const rows = z / ROW + up;
  const row = Math.floor(rows);
  const alongRow = SPOTS * (angle / TAU - turned) + 0.5 * mod(row, 2);
  const spot = 10 * row + mod(Math.floor(alongRow), SPOTS);
  const fromSpotToSpot = (TAU * Math.max(radiusAt(z), 2.4)) / SPOTS;
  const lessCrowded = 0.28 + 0.72 * Math.min(1, radiusAt(z) / 3.5); // at the tip they are close together
  return {
    away: Math.hypot(fromMiddleOf(alongRow) * fromSpotToSpot, fromMiddleOf(rows) * ROW),
    shines: (0.12 + 0.88 * rise(chanceOf(100 * number + spot), 0.6, 0.85)) * lessCrowded,
  };
}
/** Things in a row, one from each whole number to the next: how far x is from the middle of its own, -0.5 to 0.5. */
const fromMiddleOf = x => x - Math.floor(x) - 0.5;

// ------------------------------------------------------------------------ the colours
const EVERY = 16; // beats
const CLIMBS_S = 1; // from the foot to the tip
/** The colour of now, the one before it, and how high the new one has come: above 1 the whole tree has it. */
function coloursNow(beats, { colour_1, colour_2, colour_3, colour_4 }) {
  const COLOURS = [colour_1, colour_2, colour_3, colour_4];
  const { number = 0, age = Infinity } = beats.at(-1) ?? {};
  const phrase = Math.floor(number / EVERY);
  // It waits for a strong beat, but not for ever.
  const starts = beats.find(beat => beat.number >= phrase * EVERY && (beat.strength > 0.7 || beat.number % EVERY >= 4));
  const isLongAgo = beats.length > 0 && beats[0].number > phrase * EVERY; // when it began is forgotten
  const since = isLongAgo ? Infinity : (starts?.age ?? -1);
  const rests = rise(age, 4, 7.5); // without beats it goes back to the first one
  return {
    now: mix(pick(COLOURS, phrase), colour_1, rests),
    before: mix(pick(COLOURS, phrase - 1), colour_1, rests),
    climbed: Math.min(1.5, 1.4 * (since / CLIMBS_S) - 0.2),
  };
}
