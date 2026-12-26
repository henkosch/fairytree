/* The list of all effects for whoever writes a light show: docs/contracts/effects-list.md. */
import { shows, isMeasuring } from '../../effects/engine/catalogue/catalogue.js';
import { colours, numbers, seeds } from '../../effects/engine/catalogue/settings.js';
import texts from '../../shared/locales/en/effects.js';

const HEAD = `# The effects

Made by \`npm run effects-list\`. This is what a scene of a [light show](light-shows.md) can name in \`effect\`, and in \`settings\`, each with its usual value. ♪: it moves to sound. ⚡: it always flashes; others may flash on some trees.

`;

const short = value => (Array.isArray(value) ? JSON.stringify(value) : String(Number(value.toPrecision(3))));
function lineOf({ id, effect }) {
  const { defaults } = effect, { title, text } = texts[id];
  const names = [...numbers(defaults), ...colours(defaults), ...seeds(defaults)];
  const signs = [effect.sound ? ' ♪' : '', effect.flashes ? ' ⚡' : ''].join('');
  const settings = names.length ? names.map(name => `\`${name}\` ${short(defaults[name])}`).join(', ') : 'none';
  return `- **\`${id}\`**${signs} (${title}): ${text} Settings: ${settings}.\n`;
}
/** As it is without anything of the owner's own. */
export function effectsList() {
  const ours = shows().filter(({ id }) => !isMeasuring(id));
  return HEAD + ours.sort((a, b) => (a.id < b.id ? -1 : 1)).map(lineOf).join('');
}
