/* Every text a person reads. t('ui.pause') looks up `pause` in
 * shared/locales/<language>/ui.js; t('effects.candles.title') goes deeper.
 * English is complete, so it stands in for whatever a language lacks: what
 * nobody has translated yet is marked with TO_TRANSLATE.
 *
 * A new language is a folder in shared/locales and a line here.
 */
import { memory } from '../data/storage.js';

export const LANGUAGES = { en: 'English', de: 'Deutsch', hu: 'Magyar' };
/** What the page itself needs; panels ask for theirs. */
export const FILES = ['ui', 'effects', 'tuning', 'lights', 'profiles', 'groups', 'own', 'playing'];
/** Stands instead of a text, of all texts of an effect, or of a whole file, until somebody translates it. */
export const TO_TRANSLATE = 'TO TRANSLATE';
const texts = {}; // language -> file -> texts
let language = 'en';

export const current = () => language;

/** Loads a file of texts, in the language in use and in English. */
export async function need(file) {
  await Promise.all(
    [...new Set([language, 'en'])].map(async one => {
      texts[one] ??= {};
      texts[one][file] ??= (await import(`../../shared/locales/${one}/${file}.js`)).default;
    }),
  );
}
export async function use(one) {
  const files = new Set([...FILES, ...Object.keys(texts[language] || {})]);
  language = LANGUAGES[one] ? one : 'en';
  await Promise.all([...files].map(need));
  document.documentElement.lang = language;
}
/** The language chosen before, or else the first of the browser's that we speak. */
export function start() {
  if (memory.get('language')) tellServer(memory.get('language'));
  const wanted = [memory.get('language'), ...(navigator.languages || [navigator.language])].map(l =>
    String(l || '')
      .slice(0, 2)
      .toLowerCase(),
  );
  return use(wanted.find(l => LANGUAGES[l]) || 'en');
}
export function choose(one) {
  memory.set({ language: one });
  tellServer(one);
  return use(one);
}
/** The sign-in page is the server's, and comes before any of ours. */
function tellServer(one) {
  document.cookie = `language=${one}; Max-Age=31536000; SameSite=Lax`;
}

/** The text, or undefined where a language has none. */
function find(one, key) {
  const text = key.split('.').reduce((o, k) => (o && Object.hasOwn(o, k) ? o[k] : undefined), texts[one]);
  return text === TO_TRANSLATE ? undefined : text;
}
/** A text by its key; {name} in it is replaced from `values`. */
export function t(key, values = {}) {
  const text = find(language, key) ?? find('en', key);
  if (typeof text !== 'string') return key;
  return text.replace(/\{(\w+)\}/g, (all, name) => values[name] ?? all);
}
export const has = key => typeof find('en', key) === 'string';

/** Fills in the texts of the page's own elements: data-t for what it says,
 * data-t-label for the name of a button that only has a picture (a picture
 * itself has a name, too, but none that pops up wherever the mouse rests). */
export function fill(root) {
  for (const el of root.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
  for (const el of root.querySelectorAll('[data-t-label]')) {
    const text = t(el.dataset.tLabel);
    el.setAttribute('aria-label', text);
    if (el.getAttribute('role') !== 'img') el.title = text;
  }
}
