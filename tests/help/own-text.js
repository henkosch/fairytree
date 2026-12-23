/* For the tests: loads the text of an effect without a fence. Only for texts of
 * our own; there are hundreds of them. */
import { drawer } from '../../web/effects/draw.js';

const HELPERS = new URL('../../web/effects/helpers.js', import.meta.url).href;
/** Resolves to the effect. */
export async function effectOf(text) {
  const module = text.replace(/'magic-fairy-tree'/g, `'${HELPERS}'`);
  return (await import('data:text/javascript;base64,' + Buffer.from(module).toString('base64'))).default;
}
/** What draws such an effect on a string: a function of the seconds. */
export const drawingOf = (effect, string) => drawer(effect, {}, string);
