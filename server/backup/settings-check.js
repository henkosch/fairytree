/* Checks a file with settings (docs/contracts/settings-file.md) before anything is
 * done with it. It may come from anywhere, so every part has to be what the page could
 * have asked for in a request of its own, and only what is known here gets through. One
 * wrong part refuses the whole file, and the answer names it.
 *
 * Effects somebody wrote are only texts here. They are tried in the sandbox when
 * they are in the folder, like any other file there (shows/own-effects.js).
 */
import { MOST_FILES, isUsableFile, isUsableText } from '../shows/own-effect-files.js';
import { find } from '../shows/catalogue.js';
import { standard } from '../../effects/engine/lib/tree.js';
import { checkRecipe, compactRecipe } from '../../effects/engine/recipes/recipe.js';
import { MOST, cleanName } from '../../effects/engine/catalogue/book.js';
import { RATES } from '../../shared/frame-rate.js';
import { sameLights } from '../../shared/same-lights.js';
import { isColour, tidy } from '../../effects/engine/catalogue/settings.js';
import { tidyLook } from '../../shared/trees/look.js';
import { isBrightness } from '../playback/brightness-flashing-frame-rate.js';
import { MOST_LEDS, areTooMany, openEntryCheck } from '../trees/string-entries.js';
import { LANGUAGES } from '../home-assistant/names.js';
import { Refused } from '../lib/http.js';
import { microphoneOf } from '../trees/old-music-migration.js';
import { ledsOf } from '../trees/layout-points.js';
import { isPort } from '../inputs/external-pictures.js';
import { isDevice } from '../inputs/microphone-devices.js';
import { cleanSlots } from '../playback/timetable.js';
import { FIRST_TREE, MOST_TREES, isTreeId } from '../trees/tree-list.js';
import { isSensitivity } from '../inputs/tree-sound.js';

export const PROGRAM = 'magic-fairy-tree';
/** Another number as soon as a program that knows only this one would misread the file. Whoever raises it teaches
 * checkSettings the older ones, too. */
export const FORMAT = 1;

const LONGEST_ID = 100, MOST_SHOWS = 2000, MOST_PARAMS = 100;
/** A tree is some 30 units high: nothing of it is farther away than this. */
const FARTHEST = 10000;
const MOST_TURNS = 60, MOST_SEEDS = 9999;
const MOST_LAYOUT_STRINGS = 50;

const isObject = value => !!value && typeof value === 'object' && !Array.isArray(value);
const isText = (value, longest = LONGEST_ID) => typeof value === 'string' && value.length <= longest;
const isYesOrNo = value => typeof value === 'boolean';
const isWhole = (value, most) => Number.isInteger(value) && value >= 1 && value <= most;

/** What is wrong: `part` is one of the texts `backup.parts` of the page; `reason` says more, in English. */
const wrong = (part, reason, more = {}) => new Refused(400, 'part', { part, ...more, reason });
/** Whether it is an object with nothing in it but these. */
function onlyWith(value, keys, part) {
  if (!isObject(value)) throw wrong(part, 'it is not an object');
  const strange = Object.keys(value).filter(key => !keys.includes(key));
  if (strange.length) throw wrong(part, `"${strange[0].slice(0, 40)}" is not known here`);
}
function listOf(value, most, part) {
  if (!Array.isArray(value)) throw wrong(part, 'it is not a list');
  if (value.length > most) throw wrong(part, `there are more than ${most}`);
  return value;
}
/** What is given, checked by the rule for its key; what is left out stays out. */
function checkEach(given, rules, part) {
  onlyWith(given, Object.keys(rules), part);
  for (const [key, value] of Object.entries(given)) if (!rules[key](value)) throw wrong(part, `${key} cannot be that`);
  return { ...given };
}
/** The checks for what is there, [part, check], in their order. */
const checksFor = (whole, checks) => Object.entries(checks).filter(([part]) => Object.hasOwn(whole, part));
/** What is there, each part as its check gives it back; what is left out stays out. */
const checkParts = (whole, checks) => (
  Object.fromEntries(checksFor(whole, checks).map(([part, check]) => [part, check(whole[part])]))
);
/** Two with the same id would be one and the same to the program. */
function haveOwnIds(list, part) {
  if (new Set(list.map(({ id }) => id)).size < list.length) throw wrong(part, 'two have the same id');
  return list;
}

// ------------------------------------------------------------------ one tree
const HOME = {
  flashing: isYesOrNo,
  fps: value => RATES.includes(value),
  home_assistant_language: value => LANGUAGES.includes(value),
};
const RECEIVE = { on: isYesOrNo, port: isPort };
const MICROPHONE = { sensitivity: isSensitivity, device: value => value === null || isDevice(value) };
/** As it was while following music was a mode: only the microphone is left of it. */
const FORMER_MUSIC = { ...MICROPHONE, on: isYesOrNo, effect: value => isText(value) };
const TURNS = { on: isYesOrNo, group: value => isText(value) };
const WOUND = {
  turns: value => Number.isFinite(value) && value >= 1 && value <= MOST_TURNS,
  from: value => ['top', 'bottom'].includes(value),
  clockwise: isYesOrNo, stacked: isYesOrNo, regular: isYesOrNo,
  seed: value => isWhole(value, MOST_SEEDS),
};

function checkTimetable(given) {
  onlyWith(given, ['on', 'slots'], 'timetable');
  const slots = cleanSlots(given.slots);
  if (!slots || !isYesOrNo(given.on)) throw wrong('timetable', 'these times make no sense');
  return { on: given.on, slots };
}
function checkLook(given) {
  const look = tidyLook(given);
  if (!look) throw wrong('look', 'it makes no sense');
  return look;
}
/** Whose points they are, kept while no string is set up (carryOver in trees/layout-points.js). */
function checkOwner(given) {
  onlyWith(given, ['driver', 'id', 'address', 'universe', 'first'], 'layout');
  if (!Object.values(given).every(value => Number.isFinite(value) || isText(value))) {
    throw wrong('layout', 'the string of the points is not clear');
  }
  return { ...given };
}
const isPoint = point => (
  Array.isArray(point) && point.length === 3 && point.every(value => Number.isFinite(value) && Math.abs(value) <= FARTHEST)
);
function checkPoints(string) {
  onlyWith(string, ['points', 'guessed', 'of'], 'layout');
  const { points, guessed } = string;
  if (!Array.isArray(points) || !points.length || points.length > MOST_LEDS || !points.every(isPoint)) {
    throw wrong('layout', `a string has 1 to ${MOST_LEDS} points of three numbers`);
  }
  return { points, ...(guessed === true && { guessed }), ...checkParts(string, { of: checkOwner }) };
}
function checkTrunk(given) {
  const isFine = Array.isArray(given) && given.length === 2 && given.every(Number.isFinite);
  if (!isFine) throw wrong('layout', 'the trunk is no point');
  return given;
}
function checkLayout(given) {
  onlyWith(given, ['strings', 'trunk', 'wound', 'guessed'], 'layout');
  const { strings, guessed } = given;
  const layout = {
    strings: listOf(strings, MOST_LAYOUT_STRINGS, 'layout').map(checkPoints),
    ...checkParts(given, { trunk: checkTrunk, wound: value => checkEach(value, WOUND, 'layout') }),
    ...(guessed === true && { guessed }),
  };
  try {
    standard(layout);                    // the effects have to be able to stand on it
  } catch (e) {
    throw wrong('layout', e.message);
  }
  return layout;
}
async function checkStrings(given, { entriesOf }) {
  const entries = await entriesOf(given).catch(e => {
    if (!(e instanceof Refused)) throw e;
    if (e.message === 'strings') throw wrong('strings', 'too many');
    const { string, reason } = e.more;
    const { name } = given[string] ?? {};
    throw wrong('strings', `string ${string + 1}${isText(name) && name ? ` (${cleanName(name)})` : ''}: ${reason}`);
  });
  if (areTooMany(entries.map(ledsOf))) throw wrong('strings', 'too many LEDs');
  return entries;
}
/** Every part of a tree, with what it has to be. What is left out has its usual value. */
const OF_A_TREE = {
  brightness(value) {
    if (!isBrightness(value)) throw wrong('brightness', 'it is 5 to 100');
    return value;
  },
  receive: value => checkEach(value, RECEIVE, 'receive'),
  microphone: value => checkEach(value, MICROPHONE, 'music'),
  music: value => checkEach(value, FORMER_MUSIC, 'music'),
  turns: value => checkEach(value, TURNS, 'groups'),
  timetable: checkTimetable,
  look: checkLook,
  strings: checkStrings,
  layout: checkLayout,
  layout_before: value => (value === null ? null : checkLayout(value)),
};
async function checkTree(given, entryCheck) {
  onlyWith(given, ['id', 'name', ...Object.keys(OF_A_TREE)], 'trees');
  const { id, name = '' } = given;
  if (!isText(id) || !isTreeId(id)) throw wrong('trees', 'the number of a tree is 1 to 9999');
  if (!isText(name)) throw wrong('trees', 'a name is a short text');
  const tree = { id, ...(name && { name: cleanName(name) }) };
  try {
    for (const [part, check] of checksFor(given, OF_A_TREE)) tree[part] = await check(given[part], entryCheck);
  } catch (e) {
    if (e instanceof Refused) Object.assign(e.more, { tree: id, ...(tree.name && { name: tree.name }) });
    throw e;
  }
  const { music, ...rest } = tree;
  return music ? { microphone: microphoneOf(music), ...rest } : tree;
}
/** Lights hang on one tree only, and no two strings write to the same part of a controller. */
async function doNotShare(trees, player) {
  const all = trees.flatMap(({ strings = [] }, i) => strings.map(string => ({ string, i })));
  const overlaps = await player.findOverlaps(all.map(({ string }) => string));
  for (const [k, { string, i }] of all.entries()) {
    const isSame = ({ string: other, i: its }, n) => (
      its !== i && ((!!string.address && sameLights(string, other)) || overlaps[k].includes(n))
    );
    if (all.some(isSame)) throw wrong('strings', 'the same lights are on two trees');
  }
}
async function checkTrees(given, player) {
  const trees = [], entryCheck = await openEntryCheck(player);
  for (const one of listOf(given, MOST_TREES, 'trees')) trees.push(await checkTree(one, entryCheck));
  if (!haveOwnIds(trees, 'trees').some(({ id }) => id === FIRST_TREE)) throw wrong('trees', `tree ${FIRST_TREE} is missing`);
  await doNotShare(trees, player);
  return trees;
}

// -------------------------------------------------------- what somebody made
function checkGroup(given) {
  onlyWith(given, ['id', 'name', 'shows'], 'groups');
  const { id, name = '', shows } = given;
  if (!isText(id) || !id || !isText(name)) throw wrong('groups', 'a group has an id and a name');
  // One of them may be gone by now: whoever plays the group leaves it out.
  if (!listOf(shows, MOST_SHOWS, 'groups').every(show => isText(show))) throw wrong('groups', 'its effects are a list of ids');
  return { id, name: cleanName(name), shows: [...new Set(shows)] };
}
/** The settings of an effect we cannot ask, for somebody wrote it: what it does not have is left out when it plays. */
function checkPlain(params) {
  const isFine = ([key, value]) => /^[A-Za-z]\w{0,39}$/.test(key) && (Number.isFinite(value) || isColour(value));
  const entries = Object.entries(params);
  if (entries.length > MOST_PARAMS || !entries.every(isFine)) throw wrong('profiles', 'its settings are numbers and colours');
  return { ...params };
}
function checkProfile(given) {
  onlyWith(given, ['id', 'name', 'effect', 'params'], 'profiles');
  const { id, effect, params = {} } = given, name = cleanName(given.name);
  if (!isText(id) || !/^p-[\w-]+$/.test(id)) throw wrong('profiles', 'an id begins with p-');
  if (!name || !isText(effect) || !isObject(params)) throw wrong('profiles', 'one has a name, an effect and settings');
  const ours = find(effect);
  const isOurs = ours?.effect.id === effect && !ours.titles;
  return { id, name, effect, params: isOurs ? tidy(params, ours.effect.defaults) : checkPlain(params) };
}
function checkOwnRecipe(given) {
  const { recipe, problems: [first] } = checkRecipe(given);
  if (!recipe) throw wrong('recipes', first.problem.replaceAll('_', ' ') + (first.layer ? `, layer ${first.layer}` : ''));
  return compactRecipe(recipe);
}
const checkGroups = given => haveOwnIds(listOf(given, MOST, 'groups').map(checkGroup), 'groups');
/** { file: text }. Windows takes names with other capitals for the same file. */
function checkEffects(given) {
  if (!isObject(given)) throw wrong('effects', 'they are not a list of files');
  const files = Object.entries(given), names = files.map(([file]) => file.toLowerCase());
  if (files.length > MOST_FILES) throw wrong('effects', `there are more than ${MOST_FILES}`);
  if (new Set(names).size < names.length) throw wrong('effects', 'two files have the same name');
  for (const [file, text] of files) {
    if (!isUsableFile(file)) throw wrong('effects', `"${file.slice(0, 40)}" cannot be the name of an effect`);
    if (!isUsableText(text)) throw wrong('effects', `${file} is too long, or no text`);
  }
  return Object.fromEntries(files);
}

/** Resolves to the settings in a file, made of nothing but what is known here, or to Refused:
 *   not ours   it is something else
 *   newer      a newer version of the program wrote it: `version`
 *   part       `part` of it cannot be that: `reason`, and `tree` with its `name` if it is one tree's
 * `player` knows which strings there can be (docs/architecture/player-api.md). */
export async function checkSettings(file, player) {
  if (file.program !== PROGRAM || !isWhole(file.format, Infinity)) throw new Refused(400, 'not ours');
  const version = isText(file.version, 20) ? file.version : '';
  if (file.format > FORMAT) throw new Refused(400, 'newer', { version });
  const parts = ['home', 'trees', 'groups', 'profiles', 'recipes', 'effects'];
  onlyWith(file, ['program', 'format', 'version', 'saved', ...parts], 'file');
  if (!isText(file.saved) || Number.isNaN(Date.parse(file.saved))) throw wrong('file', 'the date is missing');
  const { home = {}, trees, profiles = [], recipes = [], effects = {} } = file;
  return {
    program: PROGRAM, format: FORMAT, version, saved: new Date(file.saved).toISOString(),
    home: checkEach(home, HOME, 'home'),
    trees: await checkTrees(trees, player),
    ...checkParts(file, { groups: checkGroups }),
    profiles: haveOwnIds(listOf(profiles, MOST, 'profiles').map(checkProfile), 'profiles'),
    recipes: haveOwnIds(listOf(recipes, MOST, 'recipes').map(checkOwnRecipe), 'recipes'),
    effects: checkEffects(effects),
  };
}
