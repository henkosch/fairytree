/* The connection without a server (connection.js): everything is kept in this
 * browser, and the only tree is the one on the screen. It is the online demo.
 */
import { asShow, nextOf, openBook } from '../../shared/book.js';
import { renamed } from '../../effects/former-names.js';
import { FIRST as FIRST_ID, find, setOwn, settingsOf, shows } from '../../shared/catalogue.js';
import { flashes } from '../../shared/flashing.js';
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

  const state = () => ({
    show: { ...kept.get('show'), seconds: (Date.now() - since) / 1000 },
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
  const changed = () => tell(state());
  function play(id, params = {}) {
    if (id !== kept.get('show').id) since = Date.now();
    if (id === null && kept.get('show').id !== null) kept.set({ last: kept.get('show') });
    kept.set({ show: { id, params } });
    if (id !== null && id !== recent.at(-1)) recent.push(id);
  }

  const allowed = id => {
    const s = find(id);
    return !!s && (kept.get('flashing') || (!s.flashes && s.measured));
  };
  /** Something that flashes is on and must not be. What is not measured yet waits for that. */
  function stop() {
    const { id } = kept.get('show');
    const s = id === null ? null : find(id);
    if (s?.flashes && s.measured && !kept.get('flashing')) {
      play(shows().find(x => !x.flashes).id);
      stopped = id;
    }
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
  /** Profiles and recipes are measured one after the other, without holding up the picture. */
  let measuring = null;
  const measure = () =>
    (measuring ??= (async () => {
      for (let one; (one = book.unmeasured());) {
        const of = find(one.entry.id);
        book.measured(one.entry, of ? await flashes(of.effect, of.params) : false);
        stop();
        changed();
      }
    })().finally(() => {
      measuring = null;
    }));

  return {
    can: { tree: false, setup: false, scan: false, timetable: false, clips: false },
    watch(callback) {
      tell = guarded(callback);
      turn();
      changed();
      measure();
    },
    async show(id, params = {}) {
      const show = id === null ? null : find(id);
      if (
        show &&
        !kept.get('flashing') &&
        ((show.flashes && show.measured) ||
          ((!show.measured || Object.keys(params).length) &&
            (await flashes(show.effect, { ...show.params, ...params }, 10))))
      )
        refuse('flashing');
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
        const last = kept.get('last');
        const isAllowed = allowed(last.id);
        play(isAllowed ? last.id : shows()[0].id, isAllowed ? last.params : {});
      }
      stop();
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
      measure();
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
      measure();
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
