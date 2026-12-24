/* The line under the name of what plays while a group takes turns: which one, how
 * long until the next, and a way to end it.
 */
import { byId } from '../ui/dom.js';
import { t } from '../ui/i18n.js';
import { groupName } from '../ui/names.js';
import { minutes } from './playback-history.js';

const JUMP_MS = 1500; // the server says whole seconds: for less than that the clock does not jump

/** Writes on a button, which would be read out anew each time. */
export function label(button, text) {
  if (button.title === text) return;
  button.title = text;
  button.setAttribute('aria-label', text);
}

/** `isTurning()` says whether another one comes by itself. */
export function openRotationLine({ isTurning, openGroup, stop }) {
  let until = 0; // when the next one comes, by performance.now()
  function timeLeft() {
    const seconds = (until - performance.now()) / 1000;
    return seconds < 1 ? t('playing.soon') : t('playing.left', { time: minutes(seconds) });
  }
  function count() {
    const text = isTurning() ? timeLeft() : '';
    if (byId('turnsLeft').textContent !== text) byId('turnsLeft').textContent = text;
  }
  setInterval(() => {
    if (!byId('turning').hidden && !document.hidden) count();
  }, 1000);
  byId('turnsGroup').onclick = openGroup;
  byId('turnsOff').onclick = stop;
  return {
    /** `group` is the one that takes turns on the screen, or null. Returns whether the line went away under
     * somebody's keyboard. */
    draw(group, state) {
      const hadFocus = byId('turning').contains(document.activeElement);
      byId('turning').hidden = !group;
      if (!group) return hadFocus;
      const next = performance.now() + 1000 * state.next_s;
      if (Math.abs(next - until) > JUMP_MS) until = next;
      const name = groupName(group);
      const text = state.by_timetable ? t('playing.by_timetable', { group: name }) : name;
      if (byId('turnsGroup').textContent !== text) byId('turnsGroup').textContent = text;
      label(byId('turnsGroup'), t('playing.show_group', { group: name }));
      label(byId('turnsOff'), t(state.by_timetable ? 'playing.stay' : 'playing.stop'));
      count();
      return false;
    },
  };
}
