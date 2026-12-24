/* Saving everything somebody has set up as a file, and going back to such a file
 * (docs/contracts/http.md, settings-backup).
 *
 *   settings-backup.js   what the file holds, and which files of the data folder that is
 *   settings-check.js    whether a file may be used
 *   lasting-home.js      the home goes on with other files while the program runs
 *
 * What was set before is kept in before_restore.json. It is written together with all
 * the others: after a power cut there is both the way back and the new settings, or
 * neither.
 */
import { withLimits } from '../shared/node/driver-limits.js';
import { log } from '../shared/node/log.js';
import { findDrivers } from '../player/drivers/index.js';
import { isMeasuring } from './catalogue.js';
import { isReal, sameLights } from '../shared/same-lights.js';
import { LARGEST_FILE, fileTextOf } from '../shared/settings-file.js';
import { dropClip } from './clips.js';
import { Refused, outsideHome } from './http.js';
import { ledsOf } from './points.js';
import { changesFor, settingsNow } from './settings-backup.js';
import { checkSettings } from './settings-check.js';
import { FIRST_TREE } from './tree-list.js';

const BEFORE = 'before_restore';

/** For the page: what is in a file. */
function aboutFile({ saved, version, trees, groups = [], profiles, recipes, effects }) {
  const strings = trees.flatMap(tree => tree.strings ?? []);
  return {
    saved, version,
    trees: trees.length,
    strings: strings.length,
    leds: strings.map(ledsOf).reduce((sum, leds) => sum + leds, 0),
    slots: trees.reduce((sum, tree) => sum + (tree.timetable?.slots.length ?? 0), 0),
    // The favourites, and those that we suggest, have no name of their own.
    groups: groups.filter(({ name }) => name).length,
    profiles: profiles.length,
    recipes: recipes.length,
    effects: Object.keys(effects).filter(file => !file.startsWith('_')).length,
  };
}

/** home      the one that lasts (lasting-home.js)
 * store, version, plays, link    as in api.js
 * Returns what the page can ask: request -> handler (http.js). */
export function settingsRequests({ home, store, version, plays, link }) {
  let isBusy = false;
  const check = async file => checkSettings(file, withLimits(await findDrivers(log)));
  /** Why settings could not be restored, { part, reason, ... }, or null if they could. */
  const obstacleTo = settings => check(settings).then(() => null, e => {
    if (e instanceof Refused) return e.more;
    throw e;
  });
  const isOff = tree => tree.shown().id === null;
  const notSaved = id => home.treeOf(id)?.notSaved() ?? {};

  /** Whether the lights of a tree of the file have to stay off. One that is not here yet goes by the first tree. And
   * lights that hang on a dark tree now may be on another one in the file. */
  function isDark({ id, strings = [] }) {
    const hangsHere = tree => tree.strings().some(one => isReal(one) && strings.some(other => sameLights(one, other)));
    return isOff(home.treeOf(id) ?? home.treeOf(FIRST_TREE)) || home.trees().some(tree => isOff(tree) && hangsHere(tree));
  }
  /** The film of a profile or a recipe that is another one now is not true any more. */
  function dropOldClips(before, after) {
    const pictureOf = ({ name, ...picture }) => JSON.stringify(picture);
    const madeIn = ({ profiles, recipes }) => [...profiles, ...recipes];
    const now = new Map(madeIn(after).map(one => [one.id, pictureOf(one)]));
    for (const one of madeIn(before)) if (now.get(one.id) !== pictureOf(one)) dropClip(one.id, store.pathOf('clips'));
  }
  async function restore(settings) {
    if (home.trees().some(tree => isMeasuring(tree.shown().id))) throw new Refused(409, 'measuring');
    let before = null, left = null;
    function write() {
      left = new Map(home.trees().map(({ id }) => [id, notSaved(id)]));
      before = settingsNow(store, version, notSaved);
      store.writeAll([store.asChange(BEFORE, before), ...changesFor(settings, store, isDark, notSaved)]);
    }
    const takeBack = () => store.writeAll(changesFor(before, store, isDark, id => left.get(id) ?? {}));
    await home.reopen(write, takeBack);
    log('settings restored from a file of', settings.saved.slice(0, 10));
    dropOldClips(before, settings);
    await link.readAgain();
    return aboutFile(settings);
  }
  /** One at a time, and only where the lights are. */
  const alone = handler => async request => {
    if (!plays) throw new Refused(409, 'the lights are not played from here');
    if (isBusy) throw new Refused(409, 'busy');
    isBusy = true;
    try {
      return await handler(request);
    } finally {
      isBusy = false;
    }
  };

  return {
    /** The file. It has been checked, so nobody finds out that it cannot be used when they need it. */
    async 'GET settings-backup'() {
      const settings = settingsNow(store, version, notSaved), obstacle = await obstacleTo(settings);
      if (obstacle) throw new Refused(409, 'cannot be saved', obstacle);
      if (Buffer.byteLength(fileTextOf(settings)) > LARGEST_FILE) throw new Refused(409, 'too large');
      return settings;
    },
    /** Also whether one could go back afterwards: whoever is asked has to know that before. */
    'POST settings-backup/check': outsideHome(async ({ body }) => (
      { ...aboutFile(await check(body)), no_way_back: await obstacleTo(settingsNow(store, version)) }
    )),
    'POST settings-backup/restore': outsideHome(alone(async ({ body }) => restore(await check(body)))),
    /** What was set before the last time, or null. Nor is anything offered that would fail. */
    async 'GET settings-backup/before'() {
      const before = store.read(BEFORE);
      return before && !await obstacleTo(before) ? aboutFile(before) : null;
    },
    /** Back to that. What is set now takes its place, so this can be undone, too. */
    'POST settings-backup/undo': outsideHome(alone(async () => {
      const before = store.read(BEFORE);
      if (!before) throw new Refused(409, 'nothing to undo');
      return restore(await check(before));
    })),
  };
}
