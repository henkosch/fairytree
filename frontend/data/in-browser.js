/* The connection without a server (connection.js): everything is kept in this
 * browser, and the only tree is the one on the screen. It is the online demo.
 *
 * demo/keeping.js        what is kept
 * demo/scheduler.js      what plays, and the group that takes turns
 * demo/flash-checks.js   what may be seen while nothing may flash
 */
import { asShow } from '../../effects/engine/catalogue/book.js';
import { find, settingsOf, shows } from '../../effects/engine/catalogue/catalogue.js';
import { same, tidy } from '../../effects/engine/catalogue/settings.js';
import { applyGivenNow } from '../../shared/given.js';
import { guarded } from './announcer.js';
import { openFlashChecks } from './demo/flash-checks.js';
import { openKeeping } from './demo/keeping.js';
import { openScheduler } from './demo/scheduler.js';

const refuse = reason => {
  throw Object.assign(new Error(reason), { reason });
};
const needsServer = async () => refuse('no server');

export function inBrowser() {
  const keeping = openKeeping();
  const { book } = keeping;
  const checks = openFlashChecks({ keeping, changed, replace: takeOff });
  const scheduler = openScheduler({ keeping, isAllowed: checks.isAllowed, changed });
  let stopped = null; // taken off because it flashes, until something else is chosen
  let tell = () => {};

  /** As the server says it (docs/api/openapi.json), as far as there is something to say. */
  const state = () => ({
    show: { ...checks.seen(), seconds: scheduler.seconds() },
    brightness: keeping.get('brightness'),
    flashing: keeping.get('flashing'),
    favourites: book.group().shows,
    groups: book.groups(),
    profiles: book.profiles(),
    recipes: book.recipes(),
    rotate: book.rotation().on,
    group: book.rotation().group,
    next_s: scheduler.secondsLeft(),
    by_timetable: false,
    moment: null,
    stopped: keeping.get('flashing') ? null : stopped,
    timetable: null,
    players: false,
    password: false,
    strings: [],
    clips: {},
    answers: true,
  });
  function changed() {
    tell(state());
    checks.checkHeldBack();
  }
  /** Something that flashes is on and must not be. */
  function takeOff() {
    const { id } = keeping.get('show');
    scheduler.play(shows().find(show => checks.isAllowed(show.id)).id);
    stopped = id;
    changed();
  }

  // ------------------------------------------------------- saving and removing
  /** Whether this browser really keeps what was just saved. If not, a new one is not there either. */
  function mustBeStored(saved, isNew) {
    if (keeping.isStored) return;
    if (isNew) book.remove(saved);
    changed();
    refuse('not stored');
  }
  /** What is on, with all its settings: { id, params, show, settings }; `show` is null if nothing is. */
  function whatIsOn() {
    const { id, params } = keeping.get('show');
    const show = id === null ? null : find(id);
    return { id, params, show, settings: show && { ...settingsOf(show), ...params } };
  }
  /** The picture goes on under another name, as on the server; `params` is what was tuned on top of it. */
  const goOnAs = (id, params = {}) => keeping.set({ show: { id, params } });

  async function saveProfile(profile) {
    const before = whatIsOn();
    const saved = book.saveProfile(profile) ?? refuse('name');
    const now = find(saved);
    mustBeStored(saved, saved !== profile.id);
    const isTuned = Object.keys(before.params).length > 0;
    if (saved === before.id) goOnAs(saved, isTuned ? asShow(before.settings, now) : {});
    else if (before.show?.effect === now.effect && same(before.settings, settingsOf(now))) goOnAs(saved);
    checks.checkAll();
    changed();
    return saved;
  }
  async function saveRecipe(recipe) {
    const { params, show } = whatIsOn();
    const before = show && { ...settingsOf(show), ...tidy(params, show.effect.defaults) }.recipe;
    const saved = book.saveRecipe(recipe) ?? refuse('recipe');
    mustBeStored(saved, saved !== recipe.id);
    if (same(before?.layers, find(saved).params.recipe.layers)) goOnAs(saved);
    checks.checkAll();
    changed();
    return saved;
  }
  async function saveGroup(group) {
    const saved = book.saveGroup(group) ?? refuse('name');
    mustBeStored(saved, saved !== group.id);
    changed();
    return saved;
  }
  /** A profile that is on goes on as its effect, with the same settings. */
  async function remove(id) {
    const on = whatIsOn();
    if (!book.remove(id)) refuse('unknown');
    if (on.show && on.id === id) {
      const { id: effect } = on.show.effect;
      goOnAs(effect, asShow(on.settings, find(effect)));
    }
    changed();
  }

  return {
    can: { tree: false, setup: false, scan: false, timetable: false, clips: false, broker: false, backup: false, password: false },
    watch(callback) {
      tell = guarded(callback);
      scheduler.startTurn();
      changed();
      checks.checkAll();
    },
    async show(id, params = {}) {
      const show = id === null ? null : find(id);
      if (show && !keeping.get('flashing') && (await checks.wouldFlash(show, params))) refuse('flashing');
      const isSame = scheduler.isOn(id);
      stopped = null;
      scheduler.play(id, params);
      if (!isSame) scheduler.startTurn();
      changed();
    },
    async lights(changes) {
      applyGivenNow(changes, {
        brightness: brightness => keeping.set({ brightness }),
        flashing: flashing => keeping.set({ flashing }),
      });
      const { on } = changes, isDark = scheduler.isOn(null);
      if (on === false && !isDark) scheduler.play(null);
      if (on && isDark) {
        const { id, params } = keeping.lastOne();
        scheduler.play(id, params);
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
      const isOutside = on && !book.group(group).shows.some(scheduler.isOn);
      if (isOutside) scheduler.startTurn(0);
      else scheduler.startTurn();
      changed();
    },
    async next() {
      if (!book.rotation().on) return;
      stopped = null;
      scheduler.playNext();
      scheduler.startTurn();
      changed();
    },
    saveProfile,
    saveRecipe,
    saveGroup,
    remove,
    saveMicrophone: needsServer,
    endMoment: needsServer,
    timetable: needsServer,
    layout: async () => null,
    scan: null,
    live: null,
    backup: null,
    broker: null,
    saveClip: needsServer,
    setPassword: needsServer,
    signOut: needsServer,
  };
}
