/* How a block tells what can be set on it. This is data: the editor draws its
 * controls from it, checkRecipe() refuses what does not fit, and a person or an
 * AI writing a recipe reads it. Names and explanations of the settings are in
 * shared/locales/<language>/lab.js, under the key.
 *
 *   { key, kind: 'colors', max, default: ['#ff6414', ...] }   1 to `max` colours, and each gets its turn
 *   { key, kind: 'number', min, max, step, default }          a step of 1 means whole numbers
 *   { key, kind: 'choice', options: ['up', ...], default }
 *   { key, kind: 'switch', default }                          true or false
 *
 * The usual ones mean the same in every block: speed 1 and size 1 are how the
 * block looks best, and amount goes from little (0) to a lot (1).
 */
import { between, pick } from '../../helpers.js';

export const number = (key, min, max, step, value) => ({ key, kind: 'number', min, max, step, default: value });
export const choice = (key, options, value = options[0]) => ({ key, kind: 'choice', options, default: value });
export const colors = (...list) => ({ key: 'colors', kind: 'colors', max: 6, default: list });
export const speed = (value = 1) => number('speed', 0.2, 2, 0.05, value);
export const size = (value = 1) => number('size', 0.4, 3, 0.05, value);
export const amount = (value = 0.5) => number('amount', 0, 1, 0.05, value);
export const direction = (...options) => choice('direction', options);

// ------------------------------------------------- what they come to when a block is painted
/** How often something happens, from an amount of 0 to 1: a quarter as often to four times as often. */
export const often = howMuch => 4 ** (2 * howMuch - 1);
/** The colour of one of `count` things. If there are more colours than things, each thing slides
 * on to the next colour from time to time, so all get their turn. */
export const turnOf = (list, thing, count, time) =>
  list.length > count ? between(list, thing + time / 8) : pick(list, thing);
