/* Everything somebody has set up, as one object that can be saved as a file
 * (docs/contracts/settings-file.md): read out of the data folder here, and turned into
 * the files of a data folder again. Whether a file from outside may be used is decided
 * in settings-check.js, and what happens around it in settings-restore.js.
 *
 * What is left out is left out on purpose: the password of the page and its names, the
 * connection to Home Assistant, videos, clips and drivers. What is on the tree is no
 * setting either.
 */
import fs from 'node:fs';
import { EFFECTS, isUsableFile, isUsableText, ownFiles, readTexts } from '../shows/own-effect-files.js';
import { sameLights } from '../../shared/same-lights.js';
import { Refused } from '../lib/http.js';
import { untouchedSlot } from '../playback/scheduler.js';
import { given } from '../../shared/given.js';
import { FORMAT, PROGRAM } from './settings-check.js';
import { FIRST_TREE, openTreeList } from '../trees/tree-list.js';

/** What is kept with the brightness of a tree. */
const LIGHTS = ['brightness', 'receive', 'microphone'];
/** What holds for the whole home, in settings.json. */
const RULES = ['flashing', 'fps'];

const pick = (from, keys) => given(Object.fromEntries(keys.map(key => [key, from[key]])));
const without = (from, keys) => Object.fromEntries(Object.entries(from).filter(([key]) => !keys.includes(key)));
/** Whether something flashes is found out on every tree anew. */
const unmeasured = list => list.map(entry => without(entry, ['flashes']));

/** Where the first tree keeps what the others have in their tree.json. */
const lightsFile = id => (id === FIRST_TREE ? 'settings' : 'tree');
const turnsFile = id => (id === FIRST_TREE ? 'favourites' : 'tree');

// ------------------------------------------------------------------- reading
function treeNow({ id, name }, store, { brightness }) {
  const { rotate, group } = store.read(turnsFile(id)), { on, slots } = store.read('timetable');
  const look = store.read('look'), strings = store.read('strings'), layout = store.read('layout');
  return {
    id,
    ...(name && { name }),
    ...pick(store.read(lightsFile(id)), LIGHTS),
    ...(brightness && { brightness }),
    ...((rotate || group) && { turns: given({ on: !!rotate, group }) }),
    ...(store.has('timetable') && { timetable: { on: on !== false, slots } }),
    ...(look && { look }),
    ...(strings.length && { strings }),
    ...(layout && { layout }),
    // Null means something there: the ready-made tree.
    ...(store.has('layout_before') && { layout_before: store.read('layout_before') }),
  };
}
/** { texts: { file: text }, unread: [file] } of the effects somebody wrote. Files that could not be effects are
 * nobody's business here: they are neither saved nor touched. */
function effectsNow(store) {
  const { texts, unread } = readTexts(ownFiles(store, isUsableFile));
  return { texts: Object.fromEntries(Object.entries(texts).filter(([, text]) => isUsableText(text))), unread };
}

const groupsNow = store => store.read('favourites').groups.map(group => pick(group, ['id', 'name', 'shows']));

/** What is set now. `version`: of the program. An error if an effect cannot be read just now: a file without it would
 * be found out too late. The rest is what holds just now and is not in the files, for the disk is full or another program
 * holds them: `notSaved(id)` of a tree, { brightness, show } (storage/save-with-retry.js), and that nothing `mayFlash`. */
export function settingsNow(store, version, { notSaved = () => ({}), mayFlash = true } = {}) {
  const list = openTreeList(store), { flashing, fps } = store.read('settings');
  const { texts, unread } = effectsNow(store);
  if (unread.length) {
    throw new Refused(409, 'cannot be saved', { part: 'effects', reason: `${unread.join(', ')} cannot be read` });
  }
  return {
    program: PROGRAM, format: FORMAT, version, saved: new Date().toISOString(),
    home: {
      ...given({ flashing, fps, home_assistant_language: store.read('mqtt').language }),
      ...(!mayFlash && { flashing: false }),
    },
    trees: list.all().map(tree => treeNow(tree, list.storeOf(tree.id), notSaved(tree.id))),
    ...(store.has('favourites') && { groups: groupsNow(store) }),
    profiles: unmeasured(store.read('profiles')),
    recipes: unmeasured(store.read('recipes')),
    effects: texts,
  };
}

// ------------------------------------------------------------------- writing
const takeAway = (store, name) => (store.has(name) ? [store.asGone(name)] : []);
/** The change that gives a file this value. If there is none, or nothing in it, the file is taken away. Null is a value:
 * the ready-made tree in layout_before. */
function putOrTakeAway(store, name, value = {}) {
  const hasValue = value === null || Object.keys(value).length > 0;
  return hasValue ? [store.asChange(name, value)] : takeAway(store, name);
}
/** Without its list whatever is left of a scan is deleted when the home is opened (sweepScans in scan/scan-videos.js). */
const noScan = store => ['scans/list', 'scans/map'].flatMap(name => takeAway(store, name));
/** The videos of the scan count the LEDs of the strings that hung there then, and show the home of then. */
function forgetScan(store, strings) {
  const before = store.read('strings');
  const isSame = strings.length === before.length && strings.every((string, i) => sameLights(string, before[i]));
  return isSame ? [] : noScan(store);
}
/** What a tree shows is no part of the file: one that is here goes on, and one that comes begins like any new one.
 * But lights that are off stay off. `notSaved`: what is on, if that is not in the file yet. */
function putShow(store, isHere, isDark, notSaved) {
  const shown = isHere ? notSaved ?? store.read('show') : null;
  const asItIs = isHere && !notSaved ? [] : putOrTakeAway(store, 'show', notSaved);
  if (!isDark || shown?.id === null) return asItIs;
  const last = shown && { id: shown.id, params: shown.params ?? {} };
  return [store.asChange('show', { id: null, params: {}, since: new Date().toISOString(), last })];
}
function putTree(tree, store, { groups, isHere, isDark, notSaved }) {
  const { id, timetable, turns, strings = [], look, layout, layout_before: before } = tree;
  const { seen } = store.read('timetable'), rotation = turns && { rotate: turns.on, group: turns.group };
  const lights = pick(tree, LIGHTS), isFirst = id === FIRST_TREE;
  // Without groups of somebody's the book suggests some.
  const favourites = (groups || turns) && {
    groups: groups ?? [], ...(groups && { suggested: true }), rotate: false, ...rotation,
  };
  return [
    // Those of the first tree are written with what holds for the home (putHome).
    ...(isFirst ? putOrTakeAway(store, 'favourites', favourites) : putOrTakeAway(store, 'tree', { ...lights, ...rotation })),
    // In the dark its slot of now must not switch the lights on; the next one does what it says.
    ...putOrTakeAway(store, 'timetable', timetable && { ...timetable, seen, ...(isDark && untouchedSlot(timetable, Date.now())) }),
    ...putShow(store, isHere, isDark, notSaved.show),
    ...putOrTakeAway(store, 'look', look),
    ...forgetScan(store, strings),
    ...putOrTakeAway(store, 'strings', strings),
    ...putOrTakeAway(store, 'layout', layout),
    ...putOrTakeAway(store, 'layout_before', before),
  ];
}
function putHome({ home, trees }, store) {
  const first = trees.find(({ id }) => id === FIRST_TREE), present = store.read('settings');
  const { home_assistant_language: language, ...rules } = home;
  return [
    // The password and the names stay as they are here.
    store.asChange('settings', { ...without(present, [...LIGHTS, ...RULES]), ...rules, ...pick(first, LIGHTS) }),
    ...(language ? [store.asChange('mqtt', { ...store.read('mqtt'), language })] : []),
  ];
}
/** Whether another name means the file that is there: if only the capitals differ, and the folder finds it by both. It does
 * on Windows, on most Macs and on many sticks, and there the new one takes its place. Elsewhere it is another file. */
function isSameFile(store, file, other) {
  if (file.toLowerCase() !== other.toLowerCase()) return false;
  const isListed = Object.hasOwn(store.filesIn(EFFECTS), other);
  return !isListed && fs.existsSync(store.pathOf(`${EFFECTS}/${other}`));
}
function putEffects(wanted, store) {
  const { texts } = effectsNow(store), kept = store.read('own_effects');
  const stays = file => Object.hasOwn(wanted, file) || Object.keys(wanted).some(other => isSameFile(store, file, other));
  const files = [
    ...Object.keys(texts).filter(file => !stays(file)).map(file => store.asText(`${EFFECTS}/${file}`, null)),
    ...Object.entries(wanted).filter(([file, text]) => texts[file] !== text)
      .map(([file, text]) => store.asText(`${EFFECTS}/${file}`, text)),
  ];
  if (!files.length) return [];
  // What an earlier trial showed holds for the very same text only, and for what it shares with others.
  const isSame = ([, { good }]) => !!good && Object.entries(good.files).every(([file, text]) => wanted[file] === text);
  return [...files, ...putOrTakeAway(store, 'own_effects', Object.fromEntries(Object.entries(kept).filter(isSame)))];
}

/** The changes, for writeAll of the store, that make the data folder what `settings` say; they have been checked.
 * `isDark(tree)`: whether the lights of one of these trees have to stay off; `notSaved(id)` as in settingsNow. */
export function changesFor(settings, store, isDark, notSaved = () => ({})) {
  const { trees, groups, profiles, recipes, effects } = settings;
  const list = openTreeList(store), names = trees.map(tree => pick(tree, ['id', 'name']));
  const gone = [...list.all().map(({ id }) => id), ...list.removed()].filter(id => !trees.some(tree => tree.id === id));
  const isSeveral = names.length > 1 || !!names[0].name || store.has('trees');
  return [
    ...putHome(settings, store),
    ...putOrTakeAway(store, 'trees', isSeveral ? names : []),
    ...trees.flatMap(tree => (
      putTree(tree, list.storeOf(tree.id), {
        groups, isHere: list.has(tree.id), isDark: isDark(tree), notSaved: notSaved(tree.id),
      })
    )),
    ...gone.flatMap(id => noScan(list.storeOf(id))),
    ...putOrTakeAway(store, 'profiles', profiles),
    ...putOrTakeAway(store, 'recipes', recipes),
    ...putEffects(effects, store),
  ];
}
