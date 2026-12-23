/* A little steam train climbs a spiral track round the tree, lit windows behind
 * it, and leaves puffs of glowing smoke hanging in the branches. When it reaches
 * the top it lights the star, and gold runs down over the tree. The star goes
 * out slowly while the next train is already on its way.
 */
import {
  TAU, ZTOP, addTo, alive, bell, blank, bulbId, chanceOf, cover, cycle, decay, distance, glints, glow, mix, noise,
  onTrunk, placesOf, rise, settle, shade, soft, spiral, turnBy,
} from '../helpers.js';

export default {
  id: 'steam_train',
  mood: 'calm',
  defaults: {
    rails: [0, 10, 44], windows: [255, 105, 12], lamp: [255, 215, 140], smoke: [120, 60, 255], star: [255, 175, 50],
    climb_s: 26, rest_s: 8,           // the way up, and the pause until the next train
    wagon_count: 4,
    seed: 5,
  },
  colors(time, settings) {
    const places = placesOf(settings), picture = blank(settings, [0, 0, 5]);
    paintRails(picture, places, time, settings);
    for (const trip of trips(time, settings)) {
      paintSmoke(picture, places, trip, settings);
      paintTrain(picture, places, trip, time, settings);
      paintStar(picture, places, trip, time, settings);
      paintGold(picture, places, trip, time, settings);
    }
    return settle(picture);
  },
};

const TURNS = 3.6;                    // how many times the track goes round the tree
/** Dim, blue as snow, so that one sees where the train will go. */
function paintRails(picture, places, time, settings) {
  const fromTurnToTurn = ZTOP / TURNS;
  places.forEach(({ height, angle }, index) => {
    const above = turnBy(TAU * TURNS * height, angle) / TAU * fromTurnToTurn;       // how far above the nearest rail
    addTo(picture[index], settings.rails, bell(above, 0.9) * alive(time, settings, bulbId(settings, index), 0.75));
  });
}

// ----------------------------------------------------------------------------- the trips
/** This trip and the one before: `age` in seconds since the train set out, `arrival` how long it takes to the star. */
function trips(time, settings) {
  const { round, age } = cycle(time, settings.climb_s + settings.rest_s);
  const trip = (number, since) => ({ number, age: since, arrival: arrivalOf(number, settings) });
  const now = trip(round, age);
  return round > 0 ? [trip(round - 1, age + settings.climb_s + settings.rest_s), now] : [now];
}
/** How far the engine has come along the track: it puffs and pants, now quicker, now slower. */
function travelled(age, number, { climb_s, seed }) {
  const share = age / climb_s, panting = noise(seed + number, 5 * share) - noise(seed + number, 0);
  return spiral(TURNS).length * (share + 0.07 * panting);
}
/** When the engine is at the end of the track: found by halving the time it may be in. */
function arrivalOf(number, settings) {
  let early = 0.8 * settings.climb_s, late = 1.2 * settings.climb_s;
  for (let i = 0; i < 18; i++) {
    const middle = (early + late) / 2;
    if (travelled(middle, number, settings) < spiral(TURNS).length) early = middle;
    else late = middle;
  }
  return late;
}

// ----------------------------------------------------------------- the smoke and the train
const PUFF_EVERY_S = 0.42, PUFF_LASTS_S = 5.5;
const FRESH = [190, 120, 255], OLD = [20, 10, 120];
/** Each puff was let out at its own moment. It hangs there, swells, climbs a little and thins out. */
function paintSmoke(picture, places, { number, age, arrival }, settings) {
  const first = Math.max(1, Math.ceil((age - PUFF_LASTS_S) / PUFF_EVERY_S));
  for (let puff = first; puff * PUFF_EVERY_S < Math.min(age, arrival); puff++) {
    const born = puff * PUFF_EVERY_S, since = age - born, share = since / PUFF_LASTS_S;
    const point = spiral(TURNS).at(travelled(born, number, settings), 0.5, 1.9 + 2.6 * (1 - decay(since, 2.2)));
    const colour = mix(mix(FRESH, settings.smoke, rise(since, 0, 1.2)), OLD, share);
    const thick = 0.3 + 0.35 * chanceOf(settings.seed * 997 + number * 211 + puff);
    const strength = thick * rise(since, 0, 0.35) * (1 - rise(share, 0.25, 1));
    glow(picture, places, point, 0.85 + 1.1 * Math.sqrt(share), colour, strength);
  }
}
const WAGON = 3.3;                    // from one wagon to the next
const FIRE = [230, 14, 0];
function paintTrain(picture, places, { number, age }, time, settings) {
  const track = spiral(TURNS), engine = travelled(age, number, settings), speed = track.length / settings.climb_s;
  if (engine - WAGON * (settings.wagon_count + 1) >= track.length) return;       // all of it has arrived
  /** It comes out of the snow at the foot, and whoever arrives melts into the light of the star. */
  const seen = way => rise(way, -2, 1) * (1 - rise(way, track.length - 2.5, track.length));
  const on = way => track.at(way, 0.3);

  for (let wagon = 1; wagon <= settings.wagon_count; wagon++) {
    const way = engine - 0.6 - WAGON * wagon;
    const flicker = 0.7 + 0.3 * noise(settings.seed * 50 + wagon, 1.5 * time);
    cover(picture, places, on(way), soft(0.95, speed), shade(settings.windows, flicker), seen(way));
  }
  cover(picture, places, on(engine - 0.8), 1, FIRE, seen(engine));
  const lamp = engine + 1;
  glow(picture, places, on(lamp + 3), 1.9, settings.lamp, 0.14 * seen(lamp));    // what it shows of the way
  cover(picture, places, on(lamp), 0.95, settings.lamp, seen(lamp));
}

// ------------------------------------------------------------------ the star and the gold
const STAR_FADES_S = 13;
/** The engine lights it, and it goes out while the next train climbs. */
function paintStar(picture, places, { age, arrival }, time, settings) {
  const since = age - arrival;
  if (since <= 0) return;
  const level = 1 - rise(since, settings.rest_s, settings.rest_s + STAR_FADES_S);
  const breath = 0.75 + 0.25 * noise(settings.seed + 70, 1.6 * time);
  glow(picture, places, onTrunk(ZTOP), 1.7, settings.star, 1.5 * rise(since, 0, 0.5) * level * breath);
  glow(picture, places, onTrunk(ZTOP - 1), 3.6, settings.star, 0.4 * rise(since, 0, 1) * level * breath);
}
const GOLD_PACE = 8;                  // LED spacings a second
/** A wave of gold runs down from the star and leaves glittering dust. */
function paintGold(picture, places, { age, arrival }, time, settings) {
  const since = age - arrival;
  if (since <= 0 || since >= settings.rest_s + STAR_FADES_S + 1) return;
  places.forEach((place, index) => {
    const behind = GOLD_PACE * since - distance(place, onTrunk(ZTOP));             // below 0: not here yet
    const dust = rise(behind, 0, 3) * decay(behind, 3.5 * GOLD_PACE);
    addTo(picture[index], settings.star, 0.5 * bell(behind, soft(1.5, GOLD_PACE)) * decay(since, 2.5));
    if (dust < 0.02) return;
    const glitter = glints(time, bulbId(settings, index) * 7 + settings.seed, 1.6, 0.5, 0.12, 0.45);
    addTo(picture[index], settings.star, 1.1 * dust * glitter);
  });
}
