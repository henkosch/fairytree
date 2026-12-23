/* Frost creeps over the tree from a few seeds, with a bright edge, and glitters.
 * Then it cracks: the shards flash and sparkle, and the night is dark again.
 */
import { Random, addTo, chanceOf, cycle, decay, distance, onNewTree, placesOf, rise, settle } from '../helpers.js';

export default {
  id: 'frost',
  mood: 'party',
  defaults: {
    cycle_s: 23, grow_s: 13, hold_s: 5,                      // from frost to frost, how long it grows, and stays
    seeds: 3,                                                // it begins at so many LEDs
    ice: [30, 90, 255], front: [200, 230, 255], night: [0, 0, 3],
    seed: 51,
  },
  colors(time, settings) {
    const { round, age } = cycle(time, settings.cycle_s), { freezes, cracks } = planOf(round, settings);
    const tick = Math.floor(10 * time);                      // so often other LEDs sparkle
    return settle(placesOf(settings).map((_, index) => {
      const colour = [...settings.night], frozen = age - freezes[index], cracked = age - cracks[index];
      if (frozen < 0) paintCold(colour, -frozen, settings);
      else if (cracked < 0) paintIce(colour, frozen, chanceOf(977 * tick + 31 * round + index), settings);
      else if (cracked < SHARDS_S) paintShard(colour, cracked, chanceOf(613 * tick + 17 * round + index), settings);
      return colour;
    }));
  },
};

// ---------------------------------------------------------------- the three things an LED goes through
/** A breath of cold, half a second before it freezes. */
function paintCold(colour, until, settings) {
  addTo(colour, settings.ice, 0.12 * decay(until, 0.5));
}
/** The edge of the frost passes it, and ice stays. Three in a hundred glitter. */
function paintIce(colour, since, lot, settings) {
  addTo(colour, settings.front, decay(since, 0.35));
  addTo(colour, settings.ice, 0.32 * rise(since, 0, 1));
  if (lot > 0.97) addTo(colour, settings.front, 0.9);
}
const SHARDS_S = 1.6;
/** It breaks in a white flash. For a while every fifth sparkles, weaker and weaker. */
function paintShard(colour, since, lot, settings) {
  addTo(colour, [255, 255, 255], 1.4 * decay(since, 0.12));
  if (lot > 0.8) addTo(colour, settings.front, 0.8 * (1 - since / SHARDS_S));
}

// ------------------------------------------------------------------- when that happens to each LED
const CRACK_PACE = 18;                                       // LED spacings a second
/** The seconds after which each LED `freezes`, and `cracks`, in one round. Looking for the nearest seed
 * of every LED takes long, so a plan is kept while its round lasts. */
const plans = new Map();
onNewTree(() => plans.clear());
function planOf(round, settings) {
  const key = [settings.seed, settings.seeds, settings.grow_s, settings.hold_s, settings.string, round].join();
  if (!plans.has(key)) {
    if (plans.size > 100) plans.clear();
    plans.set(key, plan(round, settings));
  }
  return plans.get(key);
}
function plan(round, { seed, seeds: count, grow_s, hold_s, ...settings }) {
  const places = placesOf(settings), chance = Random(seed * 1000 + round);
  const oneOfThem = () => places[chance.randrange(places.length)];
  const seeds = Array.from({ length: count }, oneOfThem), breaksAt = oneOfThem();
  // The frost comes from the nearest seed. It is not equally fast everywhere, so its edge is ragged, like feathers.
  const arrivals = places.map((place, index) => {
    const away = Math.min(...seeds.map(start => distance(place, start)));
    return away * (1 + 0.6 * chanceOf(7919 * round + index));
  });
  const last = Math.max(...arrivals) || 1;
  return {
    freezes: arrivals.map(arrival => arrival / last * grow_s),
    cracks: places.map(place => grow_s + hold_s + distance(place, breaksAt) / CRACK_PACE),
  };
}
