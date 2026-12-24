/* What an effect that somebody wrote as a program has to be: a file in
 * data/effects/ on the server, or a text in the effect editor. */
import { cleanName } from './clean-name.js';
import { applyGivenNow } from './given.js';
import { refusal } from './reasons.js';

const MOODS = ['calm', 'party', 'night'];
const isObject = v => !!v && typeof v === 'object' && !Array.isArray(v);
const LONGEST_STORY = 400;

/** A text of the file, in one language or several: { en: '...', hu: '...' }. */
function texts(given, what, clean) {
  const all = typeof given === 'string' ? { en: given } : (given ?? {});
  if (!isObject(all) || !Object.values(all).every(v => typeof v === 'string')) throw refusal('no_text', { what });
  const cleaned = Object.entries(all).map(([language, text]) => [language, clean(text)]);
  return Object.fromEntries(cleaned.filter(([language, text]) => /^[a-z]{2}$/.test(language) && text));
}
/** Makes a show of what a file exports: { effect, titles, stories }. Throws a plain word about what is wrong. */
export function ownEffect(id, module) {
  const made = module.default;
  if (!isObject(made)) throw refusal('no_export');
  const { mood, sound = false, defaults = {}, colors, forString, title, story } = made;
  if (typeof colors !== 'function') throw refusal('no_colors');
  applyGivenNow(made, {
    forString(its) {
      if (typeof its !== 'function') throw refusal('no_function');
    },
    mood(its) {
      if (!MOODS.includes(its)) throw refusal('mood');
    },
  });
  if (typeof sound !== 'boolean') throw refusal('sound');
  if (!isObject(defaults)) throw refusal('defaults');
  const titles = texts(title, 'title', cleanName);
  const stories = texts(story, 'story', text => text.replace(/\s+/g, ' ').trim().slice(0, LONGEST_STORY));
  if (!Object.keys(titles).length) titles.en = id.slice(4).replace(/[_-]+/g, ' ');
  // The file may say what it likes about its id: its name decides.
  return { effect: { id, mood, sound, defaults, colors, ...(forString && { forString }) }, titles, stories };
}
