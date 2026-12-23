/* What was answered in the setup so far. It is told to the server all at once.
 *
 *   { revision, strings, saved, had, keep, anew, wound, sample }
 *   revision   of what is on the tree, as the server says it: somebody else may change that meanwhile
 *   strings    the entries of strings.json in their order, and with each what only the setup knows:
 *              kind (what the lights call themselves), asked (the number of LEDs had to be asked for),
 *              guessed (nobody has measured it), tree (another tree that has it now)
 *   saved      the strings as the server has them, for isSaved()
 *   had        whether there were strings on it
 *   keep       whether its measured layout stays; `anew` if its owner gave it up
 *   wound      how the strings are wound (docs/contracts/layout.md)
 *   sample     { key, treeChoice } of the sample that it is made of, if one was chosen here
 */
import { nextName } from '../../ui/names.js';

export const UNKNOWN_LEDS = 100; // as long as nobody has said how many there are

/** Lights that are only on the screen are nobody's. */
export const isReal = string => string.driver !== 'simulated';
/** One id may be only the end of the other, as the program before 1.0 kept them. */
const isSameId = (a, b) => !!a && !!b && (a.endsWith(b) || b.endsWith(a));
function isSame(a, b) {
  const isSameAddress = a.driver === b.driver && (a.address || '') === (b.address || '');
  return isSameAddress || isSameId(a.id, b.id);
}

/** What the server is told of a string. */
const entryOf = ({ kind, asked, guessed, tree, ...string }) => string;

/** Begins with what is on the tree now, or was copied from its sample. `now` is what the server says (GET
 * api/setup), `nameFor(n)` the name of a string that has none. */
export function answersFrom({ revision, strings, unmeasured, measured, wound }, nameFor) {
  const named = (string, i) => ({ ...string, name: string.name || nameFor(i + 1), guessed: unmeasured.includes(i) });
  const all = strings.map(named);
  return {
    revision,
    strings: all,
    saved: JSON.stringify(all.map(entryOf)),
    had: strings.length > 0,
    keep: measured,
    wound: { from: 'bottom', stacked: false, ...wound },
  };
}
/** Whether these lights are among the strings already. */
export const hasLights = ({ strings }, lights) => strings.some(string => string.address && isSame(string, lights));
/** The same, and not only another string on the same controller. */
export function hasString({ strings }, lights) {
  const isSamePart = string => string.universe === lights.universe && string.first === lights.first;
  return hasLights({ strings: strings.filter(isSamePart) }, lights);
}
export const ledsOf = ({ strings }) => strings.map(string => string.leds || UNKNOWN_LEDS);

/** The server cannot take a string, for `key` (POST api/setup), and now its owner knows. One that is on another
 * `tree` moves here if they press once more; one that only gets in the way of another there stays as it is. */
export function noteRefused(string, { key, tree }) {
  if (key === 'elsewhere') Object.assign(string, { tree, move: true });
  if (key === 'leds') string.asked = true;
}

/** Adds lights that were found, or whose owner has described them. Those of another tree move here. */
export function addLights({ strings }, { driver, address, id, leds, name, tree, ...others }, nameFor) {
  const names = strings.map(string => string.name);
  strings.push({
    driver,
    name: nextName(nameFor, names),
    kind: name || '',
    guessed: true,
    leds: leds || null,
    ...(tree && { tree, move: true }),
    ...(address && { address }),
    ...(id && { id }),
    ...others,
  });
}
/** Whether the strings are still as the server has them. */
export const isSaved = ({ strings, saved }) => JSON.stringify(strings.map(entryOf)) === saved;
/** The LEDs are somewhere else now, as `now` says (POST api/setup/maps). Whatever else was answered stays. */
export function placed(answers, { revision, measured, unmeasured }) {
  Object.assign(answers, { revision, keep: measured, anew: false });
  answers.strings.forEach((string, i) => {
    string.guessed = unmeasured.includes(i);
  });
}
/** What the server is told (POST api/setup). */
export function toSave({ revision, strings, keep, wound, anew }) {
  const entries = strings.map(entryOf);
  return { revision, strings: entries, ...(entries.length && !keep ? { wound, anew } : {}) };
}
