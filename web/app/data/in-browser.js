/* The connection without a server (connection.js): everything is kept in this
 * browser, and the only tree is the one on the screen. It is the online demo.
 */
import { asShow, nextOf, openBook } from '../../shared/book.js';
import { renamed } from '../../effects/former-names.js';
import { FIRST as FIRST_ID, find, isMeasuring, setOwn, settingsOf, shows } from '../../shared/catalogue.js';
import { flashes } from '../../shared/flashing.js';
import { openHeldBack, seenOf } from '../../shared/held-back.js';
import { openOwnChecks } from '../../shared/own-checks.js';
import { same, tidy } from '../../shared/settings.js';
import { guarded } from './announcer.js';
import { remembered } from './storage.js';

const TURN_S = [120, 180];
const FIRST = { id: FIRST_ID, params: {} };

export function inBrowser() {
  const kept = remembered(
    'magic-fairy-tree-demo',
    {
      show: FIRST,
      last: FIRST,
      groups: { groups: [], rotate: false },
      profiles: [],
      recipes: [],
      brightness: 100,
      flashing: true,
    },
    { groups: 4, profiles: 1, recipes: 1 },
  );
  const own = () => ({ profiles: kept.get('profiles'), recipes: kept.get('recipes') });
  setOwn(own());
  let stored = true;
  const book = openBook(
    { groups: kept.get('groups'), ...own() },
    {
      find,
      shows,
      save(what) {
        stored = kept.set({ [what]: what === 'groups' ? book.kept() : book[what]() });
        book.take({ [what]: kept.get(what) }); // with what another tab has added
        setOwn(own());
      },
    },
  );
  // A visit always starts with something to see.
  if (!find(kept.get('show').id)) kept.set({ show: find(kept.get('last').id) ? kept.get('last') : FIRST });
  // Kept by an older version, perhaps with settings that have other names now.
  const { id: wasOn, params: wasTuned } = kept.get('show');
  kept.set({ show: { id: wasOn, params: renamed(wasTuned, find(wasOn).effect.defaults) } });
  let stopped = null; // taken off because it flashes, until something else is chosen
  let tell = () => {};
  let since = Date.now();
  let timer = 0;
  let next = 0;
  const recent = [];

  const mayPlay = (show, params) => kept.get('flashing') || checks.isCalm(show, params);
  /** What is seen of the show that is on: if nothing may flash, only what is known to be harmless. */
  const seen = () => seenOf(kept.get('show'), { find, mayPlay });
  const state = () => ({
    show: { ...seen(), seconds: (Date.now() - since) / 1000 },
    brightness: kept.get('brightness'),
    flashing: kept.get('flashing'),
    favourites: book.group().shows,
    groups: book.groups(),
    profiles: book.profiles(),
    recipes: book.recipes(),
    rotate: book.rotation().on,
    group: book.rotation().group,
    next_s:
      book.rotation().on && inTurn().some(id => id !== kept.get('show').id)
        ? Math.max(0, Math.round((next - Date.now()) / 1000))
        : null,
    by_timetable: false,
    stopped: kept.get('flashing') ? null : stopped,
    timetable: null,
    players: false,
    password: false,
    strings: [],
    clips: {},
    answers: true,
  });
  function changed() {
    tell(state());
    heldBack.check();
  }
  /** Profiles and recipes are checked one after the other, without holding up the picture, and what somebody
   * tunes before it is put on. */
  const checks = openOwnChecks({
    book: {
      ...book,
      measured(entry, answer) {
        book.measured(entry, answer);
        changed();
      },
    },
    checkEverywhere: async (id, params, { seconds, rest_ms }) => flashes(find(id).effect, params, seconds, rest_ms),
    isMeasuring,
  });
  const heldBack = openHeldBack({
    show: {
      get: () => kept.get('show'),
      isHeldBack: () => seen().params !== kept.get('show').params,
      renewed: changed,
    },
    find,
    wouldFlash: checks.wouldFlash,
    replace: takeOff,
  });
  function play(id, params = {}) {
    if (id !== kept.get('show').id) since = Date.now();
    if (id === null && kept.get('show').id !== null) kept.set({ last: kept.get('show') });
    kept.set({ show: { id, params } });
    if (id !== null && id !== recent.at(-1)) recent.push(id);
  }

  const allowed = id => !!find(id) && mayPlay(find(id), {});
  /** Something that flashes is on and must not be. */
  function takeOff() {
    const { id } = kept.get('show');
    play(shows().find(show => allowed(show.id)).id);
    stopped = id;
    changed();
  }
  /** After a while another one of the group that takes turns. */
  function turn(wait = 1000 * (TURN_S[0] + Math.random() * (TURN_S[1] - TURN_S[0]))) {
    clearTimeout(timer);
    if (!book.rotation().on) return;
    next = Date.now() + wait;
    timer = setTimeout(() => {
      if (kept.get('show').id !== null) another();
      turn();
      changed();
    }, wait);
  }
  const inTurn = () => book.group(book.rotation().group).shows.filter(allowed);
  function another() {
    const id = nextOf(inTurn(), recent);
    if (id) play(id);
  }
  /** Whether this browser really keeps what was just saved. If not, a new one is not there either. */
  function mustBeStored(saved, isNew) {
    if (stored) return;
    if (isNew) book.remove(saved);
    changed();
    refuse('not stored');
  }
  const refuse = reason => {
    throw Object.assign(new Error(reason), { reason });
  };

  return {
    can: { tree: false, setup: false, scan: false, timetable: false, clips: false },
    watch(callback) {
      tell = guarded(callback);
      turn();
      changed();
      checks.checkAll();
    },
    async show(id, params = {}) {
      const show = id === null ? null : find(id);
      if (show && !kept.get('flashing') && (await checks.wouldFlash(show, params))) refuse('flashing');
      const again = id === kept.get('show').id;
      stopped = null;
      play(id, params);
      if (!again) turn();
      changed();
    },
    async lights({ on, brightness, flashing }) {
      if (brightness !== undefined) kept.set({ brightness });
      if (flashing !== undefined) kept.set({ flashing });
      const { id } = kept.get('show');
      if (on === false && id !== null) play(null);
      if (on && id === null) {
        const { id: lastId, params } = find(kept.get('last').id) ? kept.get('last') : FIRST;
        play(lastId, params);
      }
      changed();
    },
    async favourite(id, on, group) {
      if (!book.star(id, on, group)) refuse('unknown');
      changed();
    },
    async rotate(on, group) {
      book.setRotation(on, group);
      // Starting on something that is not in the group: switch right away.
      turn(on && !book.group(group).shows.includes(kept.get('show').id) ? 0 : undefined);
      changed();
    },
    async next() {
      if (!book.rotation().on) return;
      stopped = null;
      another();
      turn();
      changed();
    },
    async saveProfile(profile) {
      const before = kept.get('show');
      const on = before.id === null ? null : find(before.id);
      const settings = on && { ...settingsOf(on), ...before.params };
      const saved = book.saveProfile(profile) ?? refuse('name');
      const now = find(saved);
      mustBeStored(saved, profile.id === undefined);
      // The same as on the server: the picture goes on under the new name.
      if (saved === before.id)
        kept.set({ show: { id: saved, params: Object.keys(before.params).length ? asShow(settings, now) : {} } });
      else if (on?.effect === now.effect && same(settings, settingsOf(now)))
        kept.set({ show: { id: saved, params: {} } });
      checks.checkAll();
      changed();
      return saved;
    },
    async saveRecipe(recipe) {
      const { id, params } = kept.get('show');
      const on = id === null ? null : find(id);
      const before = on && { ...settingsOf(on), ...tidy(params, on.effect.defaults) }.recipe;
      const saved = book.saveRecipe(recipe) ?? refuse('recipe');
      mustBeStored(saved, saved !== recipe.id);
      // The same as on the server: the picture goes on under its own id from now on.
      if (same(before?.layers, find(saved).params.recipe.layers)) kept.set({ show: { id: saved, params: {} } });
      checks.checkAll();
      changed();
      return saved;
    },
    async saveGroup(group) {
      const saved = book.saveGroup(group) ?? refuse('name');
      mustBeStored(saved, group.id === undefined);
      changed();
      return saved;
    },
    async remove(id) {
      const show = kept.get('show');
      const of = show.id === id ? find(id) : null;
      if (!book.remove(id)) refuse('unknown');
      if (of)
        kept.set({
          show: { id: of.effect.id, params: asShow({ ...settingsOf(of), ...show.params }, find(of.effect.id)) },
        });
      changed();
    },
    async timetable() {
      refuse('no server');
    },
    layout: async () => null,
    scan: null,
    live: null,
    async saveClip() {
      refuse('no server');
    },
    async signOut() {
      refuse('no server');
    },
  };
}
