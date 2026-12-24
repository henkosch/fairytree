/* Saving everything somebody has set up as a file, and going back to such a file
 * (docs/contracts/http.md, settings-backup).
 *
 *   settings-backup.js        what the file holds, and which files of the data folder that is
 *   settings-check.js         whether a file may be used
 *   trees/reloadable-home.js  the home goes on with other files while the program runs
 *
 * What was set before is kept in before_restore.json. It is written together with all
 * the others: after a power cut there is both the way back and the new settings, or
 * neither.
 */
import { log } from '../../shared/node/log.js';
import { isMeasuring } from '../shows/catalogue.js';
import { LARGEST_FILE, fileTextOf } from '../../shared/settings-file.js';
import { dropClip } from '../shows/clips.js';
import { Refused } from '../lib/http.js';
import { ledsOf } from '../trees/layout-points.js';
import { changesFor, settingsNow } from './settings-backup.js';
import { checkSettings } from './settings-check.js';
import { FIRST_TREE } from '../trees/tree-list.js';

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

/** home      the one that lasts (trees/reloadable-home.js)
 * player    knows which strings there can be (docs/architecture/player-api.md)
 * store, version, plays, link    as in api/api.js
 * Returns what the page can ask (api/routes/settings-file.js). */
export function openSettingsFile({ home, player, store, version, plays, link }) {
  let isBusy = false;
  const check = file => checkSettings(file, player);
  /** Why settings could not be restored, { part, reason, ... }, or null if they could. */
  const obstacleTo = settings => check(settings).then(() => null, e => {
    if (e instanceof Refused) return e.more;
    throw e;
  });
  const isOff = tree => tree.shown().id === null;
  const notSaved = id => home.treeOf(id)?.notSaved() ?? {};
  /** What holds now, also what could not be saved. */
  const present = () => settingsNow(store, version, { notSaved, mayFlash: home.mayFlash() });

  /** Whether a tree is dark. One that is not here yet goes by the first tree. */
  const isDark = ({ id }) => isOff(home.treeOf(id) ?? home.treeOf(FIRST_TREE));
  /** What hangs on the trees now: [{ id, string }], and the same of a file. */
  const hangingOn = trees => trees.flatMap(({ id, strings }) => strings.map(string => ({ id, string })));
  const hangingHere = () => hangingOn(home.trees().map(tree => ({ id: tree.id, strings: tree.strings() })));
  /** Lights that hang on one tree now may be on another one in the file, also only some of them. Resolves to
   * `cameFrom(id)`: the trees that have those of this tree of the file now. The player judges that, as when it plays. */
  async function whereLightsAre(trees) {
    const here = hangingHere(), wanted = hangingOn(trees.map(({ id, strings = [] }) => ({ id, strings })));
    const overlaps = await player.findOverlaps([...here, ...wanted].map(({ string }) => string));
    // Somebody may have set up a tree meanwhile.
    if (JSON.stringify(here) !== JSON.stringify(hangingHere())) return whereLightsAre(trees);
    const treesOf = i => overlaps[here.length + i].filter(n => n < here.length).map(n => here[n]);
    return id => wanted.flatMap((one, i) => (one.id === id ? treesOf(i) : []));
  }
  /** The film of a profile or a recipe that is another one now is not true any more. */
  function dropOldClips(before, after) {
    const pictureOf = ({ name, ...picture }) => JSON.stringify(picture);
    const madeIn = ({ profiles, recipes }) => [...profiles, ...recipes];
    const now = new Map(madeIn(after).map(one => [one.id, pictureOf(one)]));
    for (const one of madeIn(before)) if (now.get(one.id) !== pictureOf(one)) dropClip(one.id, store.pathOf('clips'));
  }
  async function restore(settings) {
    const cameFrom = await whereLightsAre(settings.trees);
    const staysDark = tree => isDark(tree) || cameFrom(tree.id).some(isDark);
    if (home.trees().some(tree => isMeasuring(tree.shown().id))) throw new Refused(409, 'measuring');
    let before = null, left = null;
    function write() {
      left = new Map(home.trees().map(({ id }) => [id, notSaved(id)]));
      before = present();
      store.writeAll([store.asChange(BEFORE, before), ...changesFor(settings, store, staysDark, notSaved)]);
    }
    const takeBack = () => store.writeAll(changesFor(before, store, isDark, id => left.get(id) ?? {}));
    await home.reopen(write, takeBack);
    log('settings restored from a file of', settings.saved.slice(0, 10));
    dropOldClips(before, settings);
    await link.readAgain();
    return aboutFile(settings);
  }
  /** One at a time, and only where the lights are. */
  const alone = act => async file => {
    if (!plays) throw new Refused(409, 'the lights are not played from here');
    if (isBusy) throw new Refused(409, 'busy');
    isBusy = true;
    try {
      return await act(file);
    } finally {
      isBusy = false;
    }
  };

  return {
    /** The file. It has been checked, so nobody finds out that it cannot be used when they need it. */
    async save() {
      const settings = present(), obstacle = await obstacleTo(settings);
      if (obstacle) throw new Refused(409, 'cannot be saved', obstacle);
      if (Buffer.byteLength(fileTextOf(settings)) > LARGEST_FILE) throw new Refused(409, 'too large');
      return settings;
    },
    /** Also whether one could go back afterwards: whoever is asked has to know that before. */
    look: async file => (
      { ...aboutFile(await check(file)), no_way_back: await obstacleTo(present()) }
    ),
    restore: alone(async file => restore(await check(file))),
    /** What was set before the last time, or null. Nor is anything offered that would fail. */
    async before() {
      const before = store.read(BEFORE);
      return before && !await obstacleTo(before) ? aboutFile(before) : null;
    },
    /** Back to that. What is set now takes its place, so this can be undone, too. `saved`: when that was saved which
     * somebody was shown; since then another one may have restored something else. */
    undo: alone(async ({ saved }) => {
      const before = store.read(BEFORE);
      if (!before) throw new Refused(409, 'nothing to undo');
      if (before.saved !== saved) throw new Refused(409, 'changed meanwhile');
      return restore(await check(before));
    }),
  };
}
