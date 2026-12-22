import {
  Random, ZTOP, addTo, alive, bulbId, chanceOf, distance, glints, noise, onTrunk, placesOf, rise, settle, soft,
  tintTo,
} from 'magic-fairy-tree';

// A bell rings in the treetop, at moments nobody can foretell. Each stroke is
// a ring of gold that runs down the tree; the windows it passes light up, glow
// for a while and go dark again. Between the strokes the snow glimmers blue.
const PACE = 9;  // LED spacings a second
const LASTS_S = 11;  // a stroke is forgotten after that

/** The strokes that can still be seen. Chance decides, but from the
 * stroke's number: every string and every browser gets the same. */
function strokes(time, settings) {
  const list = [];
  for (let count = Math.floor((time - LASTS_S) / settings.every_s) - 1; count <= Math.floor(time / settings.every_s); count++) {
    const chance = Random(settings.seed * 131 + count), at = (count + chance.uniform(0, 0.8)) * settings.every_s;
    if (time >= at && time - at < LASTS_S) list.push({ at, loud: chance.uniform(0.6, 1) });
  }
  return list;
}
export default {
  title: { en: 'Midnight Bells', hu: 'Éjféli harang' },
  story: { en: 'The first stroke wakes the highest window, and then, one after the other, the whole village.', hu: 'Az első kondulás a legfelső ablakot ébreszti fel, aztán sorra az egész falut.' },
  mood: 'calm',
  defaults: { snow: [10, 30, 90], gold: [255, 150, 30], window: [255, 80, 8], every_s: 6, seed: 12 },
  colors(time, settings) {
    const now = strokes(time, settings), top = onTrunk(ZTOP), width = soft(1.2, PACE);  // the faster, the softer: then nothing flickers
    return settle(placesOf(settings).map((place, index) => {
      const number = bulbId(settings, index), away = distance(place, top);
      // Below everything: snow that drifts between dark and dim, no two bulbs alike.
      const drift = rise(noise(settings.seed, 0.12 * place.z + place.angle + 0.35 * time), 0.35, 0.9);
      const colour = settings.snow.map(value => value * (0.15 + 0.85 * drift) * alive(time, settings, number, 0.6));
      const isWindow = chanceOf(number * 13 + settings.seed) < 0.4;
      for (const stroke of now) {
        const age = time - stroke.at, ahead = away - PACE * age;  // > 0: the ring is not here yet
        const fade = stroke.loud * (1 - rise(age, LASTS_S - 3, LASTS_S));  // gone before it is forgotten
        addTo(colour, settings.gold, fade * Math.exp(-0.5 * (ahead / width) ** 2) * Math.exp(-age / 3));
        if (isWindow && ahead < 0) {
          const since = -ahead / PACE, stays = 2 + 5 * chanceOf(number * 7 + stroke.at);  // each window goes dark in its own time
          tintTo(colour, settings.window, fade * rise(since, 0, 0.5) * (1 - rise(since, stays, stays + 1.5)) * (0.6 + 0.4 * noise(number, 2 * time)));
        }
      }
      addTo(colour, [255, 225, 190], 0.6 * glints(time, number * 5 + settings.seed, 4, 0.25, 0.1, 0.3));  // here and there a snowflake catches the light
      return colour;
    }));
  },
};
