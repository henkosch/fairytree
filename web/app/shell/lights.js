/* The row above the cards: lights on and off, how bright, and what the
 * timetable is doing.
 */
import { el, button, slider } from '../ui/dom.js';
import { refill } from '../ui/refill.js';
import { titleOf, groupName } from '../ui/names.js';

const HELD_MS = 1500; // so long after somebody has moved a slider, what the server says is older

/** `act.lights(changes)` and `act.follow()` say what a tap does; `act.settled()` is called when nobody holds a
 * slider any more, for what was not drawn meanwhile. */
export function createLights(box, { act, t }) {
  let state = null;
  let dragged = -1e9;
  let settling = 0;
  let power = null; // the switch, as it was drawn last
  let drawn = '';
  const percent = v => t('lights.percent', { n: v });

  /** "07:00", or "Saturday 18:00" if that is more than a day away. */
  function when({ start, day, in_s }) {
    if (in_s < 86400) return start;
    // 1 January 2024 was a Monday.
    return `${new Date(2024, 0, day).toLocaleDateString(document.documentElement.lang, { weekday: 'long' })} ${start}`;
  }
  /** The same as an answer to "when does it start?": "at 07:00", "on Saturday at 18:00". */
  const DAYS = [
    'lights.monday',
    'lights.tuesday',
    'lights.wednesday',
    'lights.thursday',
    'lights.friday',
    'lights.saturday',
    'lights.sunday',
  ];
  const starting = ({ start, day, in_s }) => t(in_s < 86400 ? 'lights.at' : DAYS[day - 1], { time: start });
  /** What an entry of the timetable plays. */
  function what(play, groups) {
    if (play === null) return t('lights.dark');
    if (play.show) return titleOf(play.show);
    const group = groups.find(one => one.id === play.group);
    return group ? groupName(group) : t('groups.gone');
  }
  function sentence({ slots, now, next, by_hand: byHand }, groups) {
    if (!byHand)
      return t('lights.by_plan', { what: what(slots.find(slot => slot.id === now).play, groups), when: when(next) });
    // Whoever switches them off should know that they come back by themselves.
    const comesBack = state.show.id === null && slots.find(slot => slot.id === next.id)?.play;
    return comesBack ? t('lights.off_by_hand', { when: starting(next) }) : t('lights.by_hand', { when: when(next) });
  }
  function plan({ timetable, groups }) {
    if (timetable?.no_time) return [el('div', { className: 'plan' }, el('p', {}, t('lights.no_time')))];
    if (!timetable?.now) return [];
    const back = timetable.by_hand ? button(t('lights.back'), act.follow) : null;
    return [el('div', { className: 'plan' }, el('p', {}, sentence(timetable, groups)), back)];
  }
  const isLit = () => state.show.id !== null || !!state.live;
  const press = () => act.lights({ on: !isLit() });
  const draw = () => refill(box, () => [powerButton(), brightness(), ...plan(state)]);
  function powerButton() {
    const on = isLit();
    power = el('button', { type: 'button', className: 'power', onclick: press });
    power.innerHTML = '<svg aria-hidden="true"><use href="#i-power"/></svg>';
    power.append(el('span', {}, t(on ? 'lights.on' : 'lights.off')));
    power.setAttribute('role', 'switch');
    power.setAttribute('aria-checked', on);
    power.setAttribute('aria-label', t('lights.switch'));
    return power;
  }
  function brightness() {
    return slider(t('lights.brightness'), { min: 5, max: 100, step: 5 }, state.brightness, percent, wanted => {
      dragged = performance.now();
      clearTimeout(settling);
      settling = setTimeout(act.settled, HELD_MS + 10);
      act.lights({ brightness: wanted });
    });
  }
  return {
    /** Somebody has just moved the slider: what the server says is older. */
    held: () => performance.now() - dragged < HELD_MS,
    // For the bar of a phone (bar.js): the switch that is above the cards now, what it says and does, and another
    // slider like the one beside it.
    get power() {
      return power;
    },
    isLit,
    press,
    slider: brightness,
    /** The connection's news. */
    show(now) {
      state = now;
      box.hidden = false;
      // Never take the slider out of somebody's hand.
      if (this.held()) return;
      const key = JSON.stringify([
        now.show.id === null && !now.live,
        {
          ...now.timetable,
          next: now.timetable?.next && [
            now.timetable.next.id,
            now.timetable.next.start,
            now.timetable.next.in_s < 86400,
          ],
        },
        now.groups.map(g => g.name),
      ]);
      if (key !== drawn || Number(box.querySelector('input').value) !== now.brightness) {
        drawn = key;
        draw();
      }
    },
    /** Again in another language. */
    write() {
      if (state) draw();
    },
  };
}
