/* The profiles, recipes and groups somebody made: the rules for changing them, the same
 * on the server and in the browser of the online demo.
 *
 *   profile  { id, name, effect, params, flashes }   only the changed params
 *   recipe   { id, name, mood, layers }              recipes.js
 *   group    { id, name, shows: [ids] }              the first one is "the favourites"
 *
 * A group may hold ids that mean nothing (any more): whoever plays it leaves
 * them out. The suggested groups have no name until somebody gives them one;
 * the page calls them by their id.
 */
import { cleanName as cleaned } from '../../../shared/clean-name.js';
import { NEW, isMeasured, openRecipes, unmeasured } from './recipes.js';
import { changed, same, tidy } from './settings.js';

export const FAVOURITES = 'favourites';
const SUGGESTED = ['calm', 'party', 'night'];
const LONGEST = 60; // letters in a name
export const MOST = 200; // entries of a kind

const newId = kind => `${kind}-${Math.random().toString(36).slice(2, 10)}`;
export const cleanName = name => cleaned(name).slice(0, LONGEST);
const isText = v => typeof v === 'string' && v.length <= 100;
/** A profile or group that somebody saves without an id is a new one. */
const isNew = entry => !Object.hasOwn(entry, 'id');

/** `groups` is { groups, rotate, group, suggested }: rotate says whether they
 * take turns while nothing else decides, and group which one. `save(what)` is
 * called with 'groups', 'profiles' or 'recipes' after every change that somebody makes; if that is an error, nothing
 * has changed. `note(what)` is called when something was found out about profiles or recipes: that holds in any case. */
export function openBook({ groups: kept, profiles, recipes: own = [] }, { find, shows, save, note = save }) {
  const recipes = openRecipes(own, { save: () => save('recipes'), note: () => note('recipes') });
  kept.groups[0] ??= { id: FAVOURITES, name: '', shows: [] };
  if (!kept.suggested) {
    kept.suggested = true;
    for (const mood of SUGGESTED)
      kept.groups.push({
        id: 'g-' + mood,
        name: '',
        shows: shows()
          .filter(s => s.effect.mood === mood)
          .map(s => s.id),
      });
  }
  // Written by hand, or by an older version.
  for (const g of kept.groups) {
    g.id = isText(g.id) ? g.id : newId('g');
    g.name = cleanName(g.name);
    g.shows = [...new Set(g.shows)].filter(isText);
  }
  const areShows = list => Array.isArray(list) && list.every(id => isText(id) && find(id));
  const favourites = () => kept.groups.find(g => g.id === FAVOURITES) ?? kept.groups[0];
  /** Without an id the favourites. */
  const groupOf = id => kept.groups.find(g => g.id === (id ?? favourites().id));

  /** For what somebody changes: if it cannot be kept that is an error, and everything is as before. */
  const keptOrNot =
    change =>
    (...given) => {
      const before = { groups: structuredClone(kept), profiles, recipes: recipes.list() };
      try {
        return change(...given);
      } catch (e) {
        for (const key of Object.keys(kept)) delete kept[key];
        Object.assign(kept, before.groups);
        profiles = before.profiles;
        recipes.take(before.recipes);
        throw e;
      }
    };

  function addGroup({ name, shows: list = [] }) {
    if (!cleanName(name) || !areShows(list) || kept.groups.length >= MOST) return null;
    const group = { id: newId('g'), name: cleanName(name), shows: [...new Set(list)] };
    kept.groups.push(group);
    save('groups');
    return group.id;
  }
  function changeGroup({ id, name, shows: list }) {
    const group = kept.groups.find(g => g.id === id);
    if (!group || (list && !areShows(list))) return null;
    if (cleanName(name)) group.name = cleanName(name);
    if (list) group.shows = [...new Set(list)];
    save('groups');
    return id;
  }

  function addProfile({ name, effect, params }) {
    const of = find(effect);
    if (!cleanName(name) || !of || of.effect.id !== effect || profiles.length >= MOST) return null;
    const profile = { id: newId('p'), name: cleanName(name), effect, params: tidy(params, of.effect.defaults) };
    profiles = [...profiles, profile];
    save('profiles');
    return profile.id;
  }
  function changeProfile({ id, name, params }) {
    const old = profiles.find(p => p.id === id);
    if (!old) return null;
    const next = { ...(params ? withSettings(old, params) : old), name: cleanName(name) || old.name };
    profiles = profiles.map(p => (p === old ? next : p));
    save('profiles');
    return id;
  }
  function withSettings(profile, wanted) {
    const of = find(profile.effect), params = of ? tidy(wanted, of.effect.defaults) : {};
    // Other settings may flash, or not any more: it has to be measured.
    return { ...(same(params, profile.params) ? profile : unmeasured(profile)), params };
  }

  /** Whether these profiles flash is not known any more. */
  function forgetProfiles(isMeant) {
    if (!profiles.some(p => isMeant(p) && isMeasured(p))) return;
    profiles = profiles.map(p => (isMeant(p) ? unmeasured(p) : p));
    note('profiles');
  }
  function forgetAll() {
    forgetProfiles(() => true);
    recipes.forgetMeasured();
  }

  /** What measuring a profile or recipe showed, unless it was changed in the meantime. */
  function measured(entry, flashes) {
    recipes.measured(entry, flashes);
    if (!profiles.includes(entry)) return;
    profiles = profiles.map(p => (p === entry ? { ...p, flashes } : p));
    note('profiles');
  }

  return {
    /** The groups with everything about them, to be kept. */
    kept: () => kept,
    /** Goes on with other lists, from wherever they are kept. */
    take(lists) {
      if (lists.groups) Object.assign(kept, lists.groups);
      if (lists.profiles) profiles = lists.profiles;
      if (lists.recipes) recipes.take(lists.recipes);
    },
    profiles: () => profiles,
    recipes: recipes.list,
    saveRecipe: keptOrNot(recipes.save),
    groups: () => kept.groups,
    group: groupOf,
    rotation: () => ({ on: !!kept.rotate, group: (groupOf(kept.group) ?? kept.groups[0]).id }),
    setRotation: keptOrNot((on, group) => {
      Object.assign(kept, { rotate: on, group: groupOf(group)?.id ?? kept.groups[0].id });
      save('groups');
    }),

    /** Puts a show into a group or takes it out. False if there is no such group or show. */
    star: keptOrNot((id, on, group) => {
      const g = groupOf(group);
      if (!g || !isText(id) || (on && !find(id))) return false;
      g.shows = g.shows.filter(other => other !== id);
      if (on) g.shows.push(id);
      save('groups');
      return true;
    }),
    /** A new group, or changes to one. Returns its id, null if it makes no sense. */
    saveGroup: keptOrNot(group => (isNew(group) ? addGroup(group) : changeGroup(group))),
    /** A new profile, or changes to one. Returns its id, null if it makes no sense. */
    saveProfile: keptOrNot(profile => (isNew(profile) ? addProfile(profile) : changeProfile(profile))),
    /** A profile or recipe nobody has measured yet: { entry, effect, params }, or nothing. Some may be left out. */
    unmeasured(isLeftOut = () => false) {
      const isOpen = entry => !isMeasured(entry) && !isLeftOut(entry) && find(entry.id);
      const p = profiles.find(isOpen);
      const r = p ? null : recipes.list().find(isOpen);
      return p
        ? { entry: p, effect: p.effect, params: p.params }
        : r && { entry: r, effect: NEW, params: find(r.id).params };
    },
    /** Another tree: what flashed on the one before may not on this one, and the other way round. Or only
     * another version of this `effect`. */
    forgetMeasured: effect => (effect ? forgetProfiles(profile => profile.effect === effect) : forgetAll()),
    measured,
    /** One that seemed harmless flashes all the same. */
    flashesAfterAll(id) {
      const entry = [...profiles, ...recipes.list()].find(one => one.id === id);
      if (entry) measured(entry, true);
    },
    /** Removes a profile or recipe, also from all groups, or a group. The favourites stay. */
    remove: keptOrNot(id => {
      const isProfile = profiles.some(p => p.id === id);
      const isRecipe = !isProfile && recipes.list().some(r => r.id === id);
      if (!isProfile && !isRecipe && !kept.groups.slice(1).some(g => g.id === id)) return false;
      // First out of the groups: if the second one cannot be kept, a favourite is lost, but nothing that somebody made.
      if (kept.groups.some(g => g.id === id || g.shows.includes(id))) {
        kept.groups = kept.groups.filter(g => g.id !== id);
        for (const g of kept.groups) g.shows = g.shows.filter(x => x !== id);
        save('groups');
      }
      if (isProfile) {
        profiles = profiles.filter(p => p.id !== id);
        save('profiles');
      }
      if (isRecipe) recipes.remove(id);
      return true;
    }),
  };
}

/** Whose turn is next: anyone but the last few, as far as the group is large enough. */
export function nextOf(pool, recent, random = Math.random) {
  const wait = Math.min(5, Math.floor(pool.length / 2));
  const last = wait ? recent.slice(-wait) : [];
  const ready = pool.filter(id => !last.includes(id));
  return ready[Math.floor(random() * ready.length)] ?? null;
}

/** The same picture as another show: its settings, told as changes to that one. */
export const asShow = (settings, { effect, params }) =>
  changed(tidy(settings, effect.defaults, {}), { ...effect.defaults, ...params });
