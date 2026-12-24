/* Lights the turns of the wire one by one from its beginning, to check the map
 * of the tree: a line of white LEDs should run straight up the front, an orange
 * one up the back. The first LED is green, the last one red.
 */
import { TAU, addTo, bell, mix, mod, placesOf, shade, turnBy } from '../helpers.js';
import { pick } from '../engine/lib/colour.js';
import { finish } from '../engine/lib/light.js';

export default {
  id: 'calibrate',
  measuring: true,
  defaults: {
    step_s: 2.5,                      // from one turn to the next
  },
  colors(time, settings) {
    const places = placesOf(settings), turns = turnsOf(places), last = places.length - 1;
    const lit = mod(Math.floor(time / settings.step_s), turns[last] + 1);
    const fadesIn = Math.min(1, mod(time, settings.step_s) / 0.25);
    const picture = places.map((_, index) => {
      const isLit = turns[index] === lit;
      return isLit ? shade(brightTurn(places, index, lit), fadesIn) : darkTurn(places, index);
    });
    picture[0] = [0, 200, 0];
    picture[last] = [200, 0, 0];
    return finish(picture);
  },
};

/** For each LED in which turn of the wire it is. */
function turnsOf(places) {
  const turned = places.slice(1).reduce((sum, { angle }, k) => sum + turnBy(angle, places[k].angle), 0);
  const way = turned < 0 ? -1 : 1, turns = [0];
  for (let index = 1; index < places.length; index++) {
    // A new turn starts where the angle jumps back to 0, or to a whole turn if the wire runs the other way.
    const isNew = way * places[index].angle < way * places[index - 1].angle;
    turns.push(turns[index - 1] + (isNew ? 1 : 0));
  }
  return turns;
}
const TURNS = [
  [255, 0, 0], [255, 110, 0], [200, 200, 0], [0, 255, 0], [0, 200, 230], [0, 0, 255], [190, 0, 255], [255, 0, 120],
];
const FRONT = [255, 255, 255], BACK = [255, 140, 0];
function brightTurn(places, index, turn) {
  const front = nearness(places, index, 0), back = nearness(places, index, TAU / 2);
  const colour = shade(pick(TURNS, turn), 1 - front - back);
  addTo(colour, FRONT, front);
  addTo(colour, BACK, back);
  return colour;
}
const darkTurn = (places, index) => mix([3, 3, 3], [63, 63, 63], nearness(places, index, 0));
/** 1 for the LED of a turn that is right at an angle, less for its neighbours. */
function nearness(places, index, angle) {
  const place = places[index], beside = places[index + 1] ?? places[index - 1] ?? place;
  const step = Math.max(0.02, Math.abs(turnBy(beside.angle, place.angle)));
  return bell(turnBy(place.angle, angle), 0.6 * step);
}
