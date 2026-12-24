/* What somebody asks of a tree through the broker. It goes the way of every choice on the page
 * (playback/play-on-trees.js, playback/show-selection.js), so the same holds for it: it is "chosen by hand" for the
 * timetable, and nothing flashes that may not.
 */
import { now } from '../../shared/node/clock.js';
import { find } from '../shows/catalogue.js';
import { log } from '../../shared/node/log.js';
import { Refused } from '../lib/http.js';
import { applyGivenNow } from '../../shared/given.js';
import { LONGEST_S, isMomentLength } from '../playback/moment.js';
import { playForAMoment, playOn, switchAll } from '../playback/play-on-trees.js';

/** What can be asked: the end of the topic (topics.js). */
export const ORDER = {
  LIGHT: 'set', GROUP: 'group/set', NEXT: 'next/set', TIMETABLE: 'timetable/set', FOLLOW: 'follow/set',
};
const DIMMEST = 5, BRIGHTEST = 100;
/** A scene that is brought back sends its orders at the same time, and they come in any order. */
const TOGETHER_S = 2;
const isOn = text => text.trim().toUpperCase() === 'ON', isOff = text => text.trim().toUpperCase() === 'OFF';
const wrong = what => new Refused(400, what);

/** What is asked of the light: { on, brightness, effect, seconds }, each only if something is said about it. Home
 * Assistant sends an object, { state: 'ON', brightness: 40, effect: 'Candles', flash: 5 }; ON and OFF alone are fine,
 * too. No `seconds` at all, `flash` 0, are the end of what is there for a moment. */
export function lightOrder(text) {
  if (isOn(text) || isOff(text)) return { on: isOn(text) };
  let asked = null;
  try {
    asked = JSON.parse(text);
  } catch (e) { /* refused below */ }
  if (!asked || typeof asked !== 'object') throw wrong('it is neither ON nor OFF nor an object');
  const order = {};
  applyGivenNow(asked, {
    state(said) {
      order.on = !isOff(String(said));
    },
    brightness(percent) {
      if (Number.isFinite(percent)) order.brightness = Math.min(BRIGHTEST, Math.max(DIMMEST, Math.round(percent)));
    },
    effect(name) {
      if (typeof name === 'string') order.effect = name;
    },
    flash(seconds) {
      // Without the time it would be for good, and that is what nobody wants of a party.
      if (seconds !== 0 && !isMomentLength(seconds)) throw wrong(`flash is a number of seconds, 1 to ${LONGEST_S}, or 0`);
      order.seconds = seconds;
    },
  });
  return order;
}
/** The one that is meant, by its name or by its id. */
const idOf = (list, asked) => (list.find(one => one.name === asked) ?? list.find(one => one.id === asked))?.id;

/** `home`: trees/home.js. `names()`: { shows, groups, none }, as they are now (state.js). `clock`: so tests can bring
 * their own. */
export function openOrders({ home, names, clock = now }) {
  /** Trees for which it is just being found out whether a show flashes. */
  const choosing = new Map();
  /** Tree -> { at, since }: when its lights were last asked to be off, and since when it has been dark. */
  const lastOff = new WeakMap();

  function showCalled(asked) {
    const show = find(idOf(names().shows, asked) ?? asked);
    if (!show) throw wrong('unknown effect');
    return show;
  }
  async function play(tree, asked) {
    const show = showCalled(asked);
    choosing.set(tree, (choosing.get(tree) ?? 0) + 1);
    try {
      await playOn(home, [tree], show, {}, { goOn: false });
    } finally {
      choosing.set(tree, choosing.get(tree) - 1);
    }
  }
  async function light(tree, text) {
    const order = lightOrder(text);
    if (order.on === false) switchOff(tree);
    else if (order.seconds === 0) tree.endMoments();
    else if (order.seconds) await lightForAMoment(tree, order);
    else await lightForGood(tree, order);
  }
  function switchOff(tree) {
    switchAll([tree], false);
    lastOff.set(tree, { at: clock(), since: tree.shownSince() });
  }
  /** Without an effect it is about what is on. */
  async function lightForAMoment(tree, { effect = null, brightness, seconds }) {
    const show = effect === null ? null : showCalled(effect);
    await playForAMoment(home, [tree], { show, brightness, seconds });
  }
  async function lightForGood(tree, { on, brightness, effect = null }) {
    try {
      // First the brightness: so nobody is dazzled by what comes on.
      if (brightness) tree.setBrightness(brightness);
    } finally {
      // Also if that could not be kept: it is no brighter than before then.
      if (effect !== null) await play(tree, effect);
      else if (on && isMeantToStayOn(tree, brightness)) switchAll([tree], true);
    }
  }
  /** Home Assistant says ON whenever it sets the brightness. Only lights that are off, and stay it, are meant. */
  function isMeantToStayOn(tree, brightness) {
    if (tree.shown().id !== null || choosing.get(tree)) return false;
    // It sees them on while a moment covers the dark, and somebody moves the slider.
    return !brightness || !tree.state().moment?.covers;
  }
  /** Whether the lights were asked to be off a moment ago, and nobody has switched them on since. */
  function isJustOff(tree) {
    const { at, since } = lastOff.get(tree) ?? { at: -Infinity };
    return clock() - at < TOGETHER_S && since === tree.shownSince();
  }
  function group(tree, asked) {
    const { groups, none } = names(), { rotate, group: present } = tree.state();
    if (asked === none || !asked) {
      // If none takes turns there is nothing to end, and the timetable goes on.
      if (rotate) tree.rotate(false, present);
      return;
    }
    const id = idOf(groups, asked);
    if (!id) throw wrong('unknown group');
    // In an automation nobody would think of two orders for that. But a scene in which they are off has them off,
    // whichever of its orders comes first.
    tree.rotate(true, id, { lightsOn: !isJustOff(tree) });
    log('rotation on');
  }
  function timetable(tree, text) {
    if (!isOn(text) && !isOff(text)) throw wrong('it is neither ON nor OFF');
    tree.setTimetable({ on: isOn(text) });
  }
  const can = {
    [ORDER.LIGHT]: light,
    [ORDER.GROUP]: group,
    [ORDER.NEXT]: tree => tree.next(),
    [ORDER.TIMETABLE]: timetable,
    [ORDER.FOLLOW]: tree => tree.followTimetable(),
  };
  /** Does what is asked of a tree. An error, Refused if it cannot be done. */
  return async (tree, what, text) => {
    if (!can[what]) throw wrong('unknown topic');
    await can[what](tree, text);
  };
}
