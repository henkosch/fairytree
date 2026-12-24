import {
  ZTOP, addTo, alive, bell, bulbId, chanceOf, comeAndGo, decay, distance, glints, noise, onTrunk, ownSeed, placesOf,
  recent, rise, settle, shade, soft, tintTo,
} from 'magic-fairy-tree';

// A bell rings in the treetop, at moments nobody can foretell. Each stroke is
// a ring of gold that runs down the tree; the windows it passes light up, glow
// for a while and go dark again. Between the strokes the snow glimmers blue.
export default {
  title: { en: 'Midnight Bells', hu: 'Éjféli harang' },
  story: {
    en: 'The first stroke wakes the highest window, and then, one after the other, the whole village.',
    hu: 'Az első kondulás a legfelső ablakot ébreszti fel, aztán sorra az egész falut.',
  },
  mood: 'calm',
  defaults: { snow: [10, 30, 90], gold: [255, 150, 30], window: [255, 80, 8], every_s: 6, seed: 12 },
  colors(time, settings) {
    const strokes = strokesNow(time, settings);
    return settle(placesOf(settings).map((place, index) => {
      const number = bulbId(settings, index), colour = snowAt(place, number, time, settings);
      for (const stroke of strokes) paintStroke(colour, stroke, place, number, time, settings);
      // Here and there a snowflake catches the light.
      addTo(colour, [255, 225, 190], 0.6 * glints(time, ownSeed(settings, index), 4, 0.25, 0.1, 0.3));
      return colour;
    }));
  },
};

/** Snow that drifts between dark and dim, no two bulbs alike. */
function snowAt(place, number, time, settings) {
  const drift = rise(noise(settings.seed, 0.12 * place.z + place.angle + 0.35 * time), 0.35, 0.9);
  return shade(settings.snow, (0.15 + 0.85 * drift) * alive(time, settings, number, 0.6));
}

const PACE = 9;  // LED spacings a second
const LASTS_S = 11;  // a stroke is forgotten after that
/** The strokes that can still be seen. What chance decides comes from their numbers: every string and
 * every browser gets the same. */
function strokesNow(time, settings) {
  const events = recent(time, { every: settings.every_s, lasts: LASTS_S, seed: settings.seed * 131 });
  return events.map(({ number, age, chance }) => ({ number, age, loud: chance.uniform(0.6, 1) }));
}

/** What a stroke does to one light: the ring passes it, and if it is a window it is lit for a while. */
function paintStroke(colour, stroke, place, number, time, settings) {
  const behind = PACE * stroke.age - distance(place, onTrunk(ZTOP));  // below 0: the ring is not here yet
  const strength = stroke.loud * (1 - rise(stroke.age, LASTS_S - 3, LASTS_S));  // gone before it is forgotten
  const ring = bell(behind, soft(1.2, PACE));  // the faster, the softer: then nothing flickers
  addTo(colour, settings.gold, strength * ring * decay(stroke.age, 3));

  const isWindow = chanceOf(number * 13 + settings.seed) < 0.4;
  if (!isWindow || behind < 0) return;
  const stays = 3.5 + 5 * chanceOf(number * 7 + stroke.number);  // each window goes dark in its own time
  const candle = 0.6 + 0.4 * noise(number, 2 * time);
  tintTo(colour, settings.window, strength * candle * comeAndGo(behind / PACE, stays, 0.5, 1.5));
}
