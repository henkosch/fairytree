/* Effects somebody wrote as a program: files in data/effects/ on the server.
 * They run in the players and in this browser, so everything about a file that
 * both have to agree on is here.
 */
import { cleanName } from '../effects/lib/recipe.js';

const MOODS = ['calm', 'party', 'night'];
const isObject = v => !!v && typeof v === 'object' && !Array.isArray(v);
const LONGEST_STORY = 400;

/** A text of the file, in one language or several: { en: '...', hu: '...' }. */
function texts(given, what, clean) {
  const all = typeof given === 'string' ? { en: given } : given ?? {};
  if (!isObject(all) || !Object.values(all).every(v => typeof v === 'string')) throw new Error(`${what} must be a text, or one for each language: { en: '...', hu: '...' }`);
  return Object.fromEntries(Object.entries(all).map(([language, text]) => [language, clean(text)]).filter(([language, text]) => /^[a-z]{2}$/.test(language) && text));
}
/** Makes a show of what a file exports: { effect, titles, stories }. Throws a plain word about what is wrong. */
export function ownEffect(id, module) {
  const made = module.default;
  if (!isObject(made)) throw new Error('it has no "export default { ... }"');
  const { mood, defaults = {}, colors, forString, title, story } = made;
  if (typeof colors !== 'function') throw new Error('colors(t, p) is missing');
  if (forString !== undefined && typeof forString !== 'function') throw new Error('forString must be a function');
  if (mood !== undefined && !MOODS.includes(mood)) throw new Error(`mood can be ${MOODS.join(', ')}, or left out`);
  if (!isObject(defaults)) throw new Error('defaults must be an object');
  const titles = texts(title, 'title', cleanName), stories = texts(story, 'story', text => text.replace(/\s+/g, ' ').trim().slice(0, LONGEST_STORY));
  if (!Object.keys(titles).length) titles.en = id.slice(4).replace(/[_-]+/g, ' ');
  // The file may say what it likes about its id: its name decides.
  return { effect: { id, mood, defaults, colors, ...(forString && { forString }) }, titles, stories };
}

const known = new Map();       // id -> { version, effect }: the newest that this page has, and which one it asked for
/** The shows of a list from the server, as far as this page has loaded them.
 * `then()` is called when another one is there. */
export function ownShows(list = [], then) {
  for (const { id, version, file } of list) {
    const have = known.get(id) ?? {};
    if (have.version === version) continue;
    known.set(id, { ...have, version });
    // Until the new one is there the one before goes on.
    import(`../own-effects/${version}/${file}`).then(module => {
      if (known.get(id).version !== version) return;
      known.set(id, { version, effect: ownEffect(id, module).effect });
      then();
    }).catch(e => console.error(`${file} does not run in this browser:`, e));
  }
  return list.map(one => ({ ...one, effect: known.get(one.id).effect })).filter(one => one.effect);
}
