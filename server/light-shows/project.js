/* The project of a light show: a small text file, show.json, that says which effect or film is seen from when on
 * (docs/contracts/light-shows.md). It is read strictly. Whoever writes one, a person or an AI, hears of the first
 * mistake where it is and what it should be: a word that nobody knows here is a mistake, too, and not left out.
 */
import { cleanName } from '../../shared/clean-name.js';
import { colours, numbers, seeds, tidy } from '../../effects/engine/catalogue/settings.js';
import { Refused } from '../lib/http.js';

export const LONGEST_S = 1200;
const MOST_SCENES = 500, LONGEST_FADE_S = 30, LONGEST_LEAD_IN_S = 86400;
const MUSIC = /\.(mp3|m4a|wav|flac|ogg)$/i;
/** The name of a folder or a file on any system, and nothing that leads out of its folder. */
const NAME = /^[^\\/:*?"<>|.\p{C}][^\\/:*?"<>|\p{C}]{0,99}$/u;
/** What a scene can hear: the song, the made-up rhythm of an effect without a microphone, or a silent room. */
const SOUNDS = ['music', 'rhythm', 'silence'];
const LANGUAGES = ['en', 'hu', 'de'];

const SHOW = ['name', 'music', 'seconds', 'opening_s', 'ending_s', 'scenes'];
const SCENE = ['at', 'melt_s', 'effect', 'second', 'settings', 'sound'], FILM_SCENE = ['at', 'melt_s', 'film', 'second'];

/** The mistake: where it is, as in `scenes[2].at`, and what is wrong there. */
export class Mistake extends Refused {
  constructor(place, what) {
    super(422, 'mistake', { place, what });
  }
}
export const isName = text => NAME.test(text);
const isObject = value => !!value && typeof value === 'object' && !Array.isArray(value);
const quoted = value => JSON.stringify(value).slice(0, 80);

function known(object, names, place) {
  if (!isObject(object)) throw new Mistake(place || 'show.json', 'this has to be an object: { ... }');
  const strange = Object.keys(object).find(name => !names.includes(name));
  if (strange) throw new Mistake(place ? `${place}.${strange}` : strange, `there is no "${strange}" here, only ${names.join(', ')}`);
}
function number(value, { from, to, place }) {
  if (Number.isFinite(value) && value >= from && value <= to) return value;
  throw new Mistake(place, `this has to be a number of seconds from ${from} to ${to}, not ${quoted(value ?? null)}`);
}

/** A text, or one for each language: { en, hu, de }. */
function nameOf(value, usual) {
  if (value === null) return { en: usual };
  const texts = typeof value === 'string' ? { en: value } : value;
  known(texts, LANGUAGES, 'name');
  const tidied = Object.entries(texts).map(([language, text]) => [language, cleanName(text)]).filter(([, text]) => text);
  if (!tidied.length) throw new Mistake('name', 'this has to be a text, or { "en": "...", "hu": "...", "de": "..." }');
  return Object.fromEntries(tidied);
}
function musicOf(value) {
  if (value === null) return null;
  if (typeof value !== 'string' || !isName(value)) {
    throw new Mistake('music', `this has to be the name of a file beside show.json, without a folder, not ${quoted(value)}`);
  }
  if (!MUSIC.test(value)) throw new Mistake('music', `the song has to be an mp3, m4a, wav, flac or ogg file, not ${quoted(value)}`);
  return value;
}

/** The name of a film beside show.json. Whether it is there, and what is in it, is seen later (films.js). */
function filmOf(value, place) {
  if (typeof value === 'string' && isName(value)) return value;
  throw new Mistake(place, `this has to be the name of a file beside show.json, without a folder, not ${quoted(value)}`);
}

/** The settings of a scene, as the effect can use them. What is out of range is put at its end, as everywhere. */
function settingsOf(value, show, place) {
  const { defaults } = show.effect, names = [...numbers(defaults), ...colours(defaults), ...seeds(defaults)];
  known(value, names, place);
  const tidied = tidy(value, defaults, {});
  const wrong = Object.keys(value).find(name => !Object.hasOwn(tidied, name));
  if (wrong) throw new Mistake(`${place}.${wrong}`, `this has to be like ${quoted(defaults[wrong])}, not ${quoted(value[wrong])}`);
  return tidied;
}
/** What the player has to know of a scene; `find` is the catalogue's, and `codeOf` gives the text of an own effect. */
function sceneOf(scene, place, { seconds, music, find, codeOf }) {
  const isFilm = isObject(scene) && Object.hasOwn(scene, 'film');
  known(scene, isFilm ? FILM_SCENE : SCENE, place);
  const { at = null, melt_s = 0, effect = null, second = 0, settings = {}, sound = music ? 'music' : 'rhythm' } = scene;
  const times = {
    at: number(at, { from: 0, to: seconds, place: `${place}.at` }),
    melt_s: number(melt_s, { from: 0, to: LONGEST_FADE_S, place: `${place}.melt_s` }),
    second: number(second, { from: 0, to: isFilm ? LONGEST_S : LONGEST_LEAD_IN_S, place: `${place}.second` }),
  };
  const dark = { effect: null, code: null, params: {}, sound: null, film: null };
  if (isFilm) return { ...times, ...dark, film: filmOf(scene.film, `${place}.film`) };
  if (!Object.hasOwn(scene, 'effect')) {
    throw new Mistake(`${place}.effect`, 'this is missing: the id of an effect, or null for the dark; or name a "film" instead');
  }
  if (!SOUNDS.includes(sound)) throw new Mistake(`${place}.sound`, `this has to be one of ${SOUNDS.join(', ')}, not ${quoted(sound)}`);
  if (sound === 'music' && !music) throw new Mistake(`${place}.sound`, 'the show has no music');
  if (effect === null) return { ...times, ...dark };
  const show = typeof effect === 'string' ? find(effect) : null;
  if (!show || show.measuring) throw new Mistake(`${place}.effect`, `there is no effect ${quoted(effect)}`);
  return {
    ...times, effect: show.effect.id, code: codeOf(show.effect.id) ?? null,
    params: { ...show.params, ...settingsOf(settings, show, `${place}.settings`) },
    sound: show.effect.sound && sound !== 'rhythm' ? sound : null,
    film: null,
  };
}
function scenesOf(list, about) {
  if (!Array.isArray(list) || !list.length || list.length > MOST_SCENES) {
    throw new Mistake('scenes', `this has to be a list of 1 to ${MOST_SCENES} scenes: [{ "at": 0, "effect": "fairy" }]`);
  }
  const scenes = list.map((scene, i) => sceneOf(scene, `scenes[${i}]`, about));
  if (scenes[0].at !== 0) throw new Mistake('scenes[0].at', 'the first scene has to begin at 0');
  scenes.slice(1).forEach(({ at }, i) => {
    if (at <= scenes[i].at) throw new Mistake(`scenes[${i + 1}].at`, `it has to begin after the one before, which begins at ${scenes[i].at}`);
  });
  scenes.forEach(({ at, melt_s }, i) => {
    const lasts_s = (scenes[i + 1]?.at ?? about.seconds) - at;
    if (lasts_s <= 0) throw new Mistake(`scenes[${i}].at`, `the show is over at ${about.seconds}`);
    if (melt_s > lasts_s) throw new Mistake(`scenes[${i}].melt_s`, `the scene is only ${Number(lasts_s.toFixed(3))} seconds long`);
  });
  return scenes;
}

/** Reads the text of a show.json: { name: { en, hu, de }, music, seconds, opening_s, ending_s, scenes }, the scenes as
 * the player wants them, but for the sound: null, or 'music' or 'silence'. `id` is the name of its folder. */
export function readProject(text, { id, find, codeOf }) {
  let show;
  try {
    show = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch (e) {
    throw new Mistake('show.json', `this is no JSON: ${e.message}`);
  }
  known(show, SHOW, '');
  const { name = null, music = null, seconds = null, opening_s = 0, ending_s = 1, scenes = null } = show;
  const lasts = number(seconds, { from: 1, to: LONGEST_S, place: 'seconds' }), song = musicOf(music);
  return {
    name: nameOf(name, id),
    music: song,
    seconds: lasts,
    opening_s: number(opening_s, { from: 0, to: LONGEST_FADE_S, place: 'opening_s' }),
    ending_s: number(ending_s, { from: 0, to: LONGEST_FADE_S, place: 'ending_s' }),
    scenes: scenesOf(scenes, { seconds: lasts, music: song, find, codeOf }),
  };
}
