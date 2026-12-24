/* What somebody asks of a tree through the broker. It goes the way of every choice on the page (play-on.js,
 * choosing.js), so the same holds for it: it is "chosen by hand" for the timetable, and nothing flashes that may not.
 */
import { now } from '../../shared/node/clock.js';
import { find } from '../../player/effects.js';
import { log } from '../../shared/node/log.js';
import { Refused } from '../http.js';
import { LONGEST_S, isMomentLength } from '../moment.js';
import { playForAMoment, playOn, switchAll } from '../play-on.js';

/** What can be asked: the end of the topic (topics.js). */
export const ORDER = {
  LIGHT: 'set', GROUP: 'group/set', NEXT: 'next/set', TIMETABLE: 'timetable/set', FOLLOW: 'follow/set',
  MUSIC: 'music/set', MUSIC_EFFECT: 'music_effect/set',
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
  const { state, brightness, effect, flash } = asked, order = {};
  if (state !== undefined) order.on = !isOff(String(state));
  if (Number.isFinite(brightness)) {
    order.brightness = Math.min(BRIGHTEST, Math.max(DIMMEST, Math.round(brightness)));
  }
  if (typeof effect === 'string') order.effect = effect;
  if (flash !== undefined) {
    // Without the time it would be for good, and that is what nobody wants of a party.
    if (flash !== 0 && !isMomentLength(flash)) throw wrong(`flash is a number of seconds, 1 to ${LONGEST_S}, or 0`);
    order.seconds = flash;
  }
  return order;
}
/** The one that is meant, by its name or by its id. */
const idOf = (list, asked) => (list.find(one => one.name === asked) ?? list.find(one => one.id === asked))?.id;

/** `home`: home.js. `names()`: { shows, groups, music, none }, as they are now (state.js). `clock`: so tests can bring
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
    const { on, brightness, effect, seconds } = lightOrder(text);
    if (seconds === 0 && on !== false) {
      tree.endMoments();
      return;
    }
    if (seconds !== undefined && on !== false) {
      const show = effect === undefined ? undefined : showCalled(effect);
      await playForAMoment(home, [tree], { show, brightness, seconds });
      return;
    }
    // First the brightness: so nobody is dazzled by what comes on.
    if (brightness !== undefined && on !== false) tree.setBrightness(brightness);
    if (on === false) {
      switchAll([tree], false);
      lastOff.set(tree, { at: clock(), since: tree.shownSince() });
    } else if (effect !== undefined) await play(tree, effect);
    else if (on && isMeantToStayOn(tree, brightness)) switchAll([tree], true);
  }
  /** Home Assistant says ON whenever it sets the brightness. Only lights that are off, and stay it, are meant. */
  function isMeantToStayOn(tree, brightness) {
    if (tree.shown().id !== null || choosing.get(tree)) return false;
    // It sees them on while a moment covers the dark, and somebody moves the slider.
    return brightness === undefined || !tree.state().moment?.covers;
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
  /** Whether it follows a microphone device in the home. */
  function music(tree, text) {
    if (!isOn(text) && !isOff(text)) throw wrong('it is neither ON nor OFF');
    tree.setMusic({ on: isOn(text) });
  }
  function musicEffect(tree, asked) {
    const id = idOf(names().music, asked);
    if (!id) throw wrong('unknown effect for music');
    tree.setMusic({ effect: id });
  }
  const can = {
    [ORDER.LIGHT]: light,
    [ORDER.GROUP]: group,
    [ORDER.NEXT]: tree => tree.next(),
    [ORDER.TIMETABLE]: timetable,
    [ORDER.FOLLOW]: tree => tree.followTimetable(),
    [ORDER.MUSIC]: music,
    [ORDER.MUSIC_EFFECT]: musicEffect,
  };
  /** Does what is asked of a tree. An error, Refused if it cannot be done. */
  return async (tree, what, text) => {
    if (!can[what]) throw wrong('unknown topic');
    await can[what](tree, text);
  };
}
