/* The tree takes one whole [r, g, b] for each LED, and nothing else. */
import { refusal } from './reasons.js';

const isColour = px => Array.isArray(px) && px.length === 3 && px.every(v => Number.isInteger(v) && v >= 0 && v <= 255);
const shown = v => {
  try {
    return String(JSON.stringify(v, (key, x) => (typeof x === 'number' && !Number.isFinite(x) ? String(x) : x))).slice(
      0,
      60,
    );
  } catch (e) {
    return typeof v;
  }
};

/** Throws if what colors() returned at second `t` is no picture for a string of `leds` LEDs. */
export function checkFrame(frame, leds, t) {
  if (!Array.isArray(frame)) throw refusal('no_list', { is: frame === undefined ? 'undefined' : typeof frame });
  if (frame.length !== leds) throw refusal('number_of_colours', { wanted: leds, got: frame.length });
  const wrong = frame.findIndex(px => !isColour(px));
  if (wrong < 0) return;
  const values = { led: wrong, t: t.toFixed(2), is: shown(frame[wrong]) };
  if (Array.isArray(frame[wrong]) && frame[wrong].some(v => Number.isNaN(v))) throw refusal('number_missing', values);
  throw refusal('no_colour', values);
}
