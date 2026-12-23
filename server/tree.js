/* One tree: its strings and where their LEDs are, what it shows, how bright,
 * its timetable, its scan, and the players on its strings. A home can have
 * several. What they share is handed in as `home`: favourites, profiles, own
 * effects, and whether anything may flash.
 */
import { createHash } from 'node:crypto';
import { keep } from './keeper.js';
import { inUse, load, openEffects } from '../player/effects.js';
import { openRun } from '../player/run.js';
import { placesOf } from '../web/effects/draw.js';
import { runFlashes } from '../web/shared/flashing.js';
import livingRoom from '../web/trees/living_room.js';
import { tidyLook, widened } from '../web/trees/look.js';
import { openFlashing } from './flashing.js';
import { openLights } from './lights.js';
import { openLive } from './live.js';
import { log } from '../common/log.js';
import { carryOver, layoutFor, sameLights } from './places.js';
import { openProgram } from './program.js';
import { endOldPattern, openScan } from './scan.js';
import { openSetup } from './setup.js';
import { openShow } from './show.js';

/** The strings of a data folder. Until lights are set up, a simulated one for each one in the layout. */
export function openStrings(store) {
  const simulated = () => (store.read('layout') || livingRoom).strings.map(s => ({ name: '', driver: 'simulated', leds: s.points.length }));
  const width = () => tidyLook(store.read('look'))?.width;
  let configs = store.read('strings'), setUp = configs.length > 0;
  if (!setUp) configs = simulated();
  return {
    /** Whether they are somebody's, and not the simulated ones. */
    setUp: () => setUp,
    all: () => configs,
    own: () => (setUp ? configs : []),
    use(next) { setUp = next.length > 0; configs = setUp ? next : simulated(); },
    /** The supervisor found one at a new address. */
    changed(next) { configs = next; },
    /** What the tree and the page are drawn on. Without lights of our own the simulated ones follow the layout. */
    layout: () => (setUp ? layoutFor(store.read('layout'), configs, width()) : widened(store.read('layout'), width())),
  };
}

/** Loads the effects on a layout, or on the living-room tree if it cannot be used. */
function loadOn(layout, how) {
  return how(layout).catch(e => {
    log('this layout cannot be used:', e.message);
    return how(null);
  });
}
/** The effects of this process stand on the first tree. */
export const loadFirst = layout => loadOn(layout, load);
const onFirst = { use: loadFirst, effects: inUse };
/** Every other tree gets a copy of them, once there is something to measure. */
function onAnother(layout) {
  let copy = null;
  return {
    async use(next) {
      layout = next;
      copy = null;
    },
    effects: () => copy ??= loadOn(layout, openEffects),
  };
}

/** The groups are the home's, but which one takes turns is every tree's own
 * business. For the first tree that is kept with the groups, for others in their tree.json. */
function withOwnTurns(book, store) {
  let { rotate, group } = store.read('tree');
  return {
    ...book,
    rotation: () => ({ on: !!rotate, group: (book.group(group) ?? book.group()).id }),
    setRotation(on, wanted) { rotate = on; group = book.group(wanted)?.id; store.write('tree', { ...store.read('tree'), rotate, group }); },
  };
}

/** Says to the pages when the layout is another one, so they ask for it. */
const hashOf = layout => createHash('sha256').update(JSON.stringify(layout)).digest('hex').slice(0, 8);

/**
 * home = {
 *   first          the first tree, undefined for itself: its data folder is the home's
 *   find, shows, isMeasuring     the catalogue's
 *   book, written  own shows and groups (web/shared/book.js), own effects (own-effects.js)
 *   flashes        measures on all trees
 *   marks(ids)     which of ours flash on this tree
 *   strings()      something about the strings has changed
 *   elsewhere(string), take(strings)     see openSetup
 * }
 */
export function openTree(id, { store, strings, home }) {
  const { first, find, shows, isMeasuring, written } = home, book = first ? withOwnTurns(home.book, store) : home.book;
  const drawing = first ? onAnother(strings.layout()) : onFirst;
  let drawnOn = strings.layout(), players = null, closed = false, look = tidyLook(store.read('look')), drawn = hashOf(drawnOn);

  const show = openShow(store, find, { codeOf: written.code });
  const lights = openLights(store, first?.lights);
  /** Resolves to whether an effect flashes on this tree with these settings. */
  async function flashes(effect, params, seconds, rest) {
    const effects = await drawing.effects();
    const run = openRun({ effect, code: written.code(effect) }, { effects, background: true });
    try {
      return await runFlashes(run, placesOf(effects.layout), params, { seconds, rest });
    } finally { run.close(); }
  }
  const flashing = openFlashing({
    store, shows, isMeasuring, flashes, anywhere: home.flashes, onMarks: home.marks,
    // Own shows are measured by the first tree, for all of them.
    book: first ? { unmeasured() {}, forgetMeasured() { book.forgetMeasured(); first.flashing.forget(); first.flashing.measure(); } } : book,
  });
  flashing.useTree(drawnOn);
  endOldPattern(store, show, find);
  // Before the players start: they begin with what is due now.
  const program = openProgram({ store, show, book, lights, find, isMeasuring });
  const live = openLive({ show, lights, layout: strings.layout, players: () => players, isMeasuring, gently: program.gently });

  /** After a scan or the setup: the players, our own effects and what is known about flashing go by the new tree. */
  function newLayout() {
    const layout = strings.layout();
    if (JSON.stringify(layout) === JSON.stringify(drawnOn)) return;
    drawnOn = layout; drawn = hashOf(layout);
    live.end('setup');
    players?.setLayout(layout);
    drawing.use(layout).then(() => { flashing.useTree(layout); written.again(); });
  }
  /** LEDs on each string: what the lights say, else what the layout has. */
  function ledsNow() {
    const placed = (strings.layout() || livingRoom).strings.map(s => s.points.length);
    return players ? players.state().map((s, i) => s.leds || placed[i] || 100) : placed;
  }
  const scan = openScan(store, { show, find, ledsNow, setLayout: newLayout });

  /** Everything about other strings but the players: files first, all of it at once. */
  function put(next, layout) {
    const old = strings.own(), before = store.read('layout');
    live.end('setup');
    store.write('strings', next);
    if (layout) store.write('layout', layout);
    // Wound anew by mistake? The scan panel can still go back to what was measured.
    if (layout?.guessed && before && !before.guessed) store.write('layout_before', before);
    scan.reordered(old, next);
    strings.use(next);
    home.strings();
    newLayout();
  }
  const setup = openSetup({
    strings: strings.own, layout: () => store.read('layout'), tree: () => players, elsewhere: home.elsewhere, take: home.take,
    async apply(next, layout, free) { put(next, layout); await free; await players.configure(strings.all()); },
  });

  /** Somebody measured where its LEDs are. That stays, also while no string is set up. */
  const measured = () => { const layout = store.read('layout'); return !!layout && !layout.guessed; };

  return {
    id, store, show, lights, program, flashing, live, measured,
    flashes,
    /** Counts what somebody chose: measuring a show takes a moment, and what was
     * chosen in the meantime, on whichever phone, must not be undone by it. */
    choices: 0,
    layout: strings.layout,
    strings: strings.own,
    state: () => ({
      set_up: strings.setUp(), measured: measured(), look, drawn, show: show.get(), shown_s: show.seconds(), live: live.on(), brightness: lights.brightness(), ...program.state(), strings: players ? players.state() : [],
    }),
    scan: scan.answer,
    async setup(...request) { return (await setup)(...request); },
    blink: i => players?.blink(i),
    /** These hang on another tree from now on. Resolves when nobody here plays on them any more. */
    release(taken) {
      const now = strings.own(), left = now.filter(s => !taken.some(t => sameLights(s, t))), layout = store.read('layout');
      if (left.length === now.length) return undefined;
      put(left, layout && carryOver(layout, now, left));
      return players?.configure(strings.all());
    },
    /** How it looks in everybody's picture: what is given is changed. False if that makes no sense. */
    setLook(changes) {
      const said = tidyLook(changes);
      if (!said) return false;
      const next = { ...look, ...said };
      store.write('look', next);
      look = next;
      newLayout();                               // the width moves the places that are only guessed
      return true;
    },
    /** It begins as a copy of a sample ({ look, layout }, see copyOf in web/shared/screen.js), whose LEDs it has until there are real ones. */
    async become(sample) {
      for (const what of ['look', 'layout']) store.write(what, sample[what]);
      look = tidyLook(sample.look);
      strings.use([]);
      newLayout();
      await players?.configure(strings.all());
    },
    /** An own effect came, went or is another one now. What plays is drawn by the
     * new one from now on, or by something else if it is gone. */
    effectChanged(effect) {
      if (show.get().id !== null && !find(show.get().id)) program.another();
      else if (show.playing()?.effect === effect) show.renewed();
    },
    /** The files of our effects have changed. */
    renew() { if (first) drawing.use(drawnOn); },
    /** Starts the players; until then it only knows what to play. */
    async play() {
      players = await keep(strings.all(), {
        label: first ? `tree ${id}, ` : '', layout: strings.layout(), show: show.forPlayers(), light: lights.forPlayers(),
        save(changed) { strings.changed(changed); home.strings(); store.write('strings', changed); },
        mistake: ({ id: effect, version, problem }) => written.failed(effect, version, problem), stuck: ({ id: effect, version }) => written.ban(effect, version),
      });
      if (closed) return players.close();
      show.onChange(() => players.setShow(show.forPlayers()));
      lights.onChange(() => players.setLight(lights.forPlayers()));
    },
    async close() {
      closed = true;
      flashing.close(); live.close(); scan.close(); program.close(); show.close(); lights.close();
      await players?.close();
    },
  };
}
