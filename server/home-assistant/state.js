/* What the broker is told of a tree: one small object, in the words Home Assistant uses. */
import { nowPlaying } from './now-playing.js';

const asSwitch = on => (on ? 'ON' : 'OFF');
/** Whether all its lights answer. Null: they were not asked yet. */
function doLightsAnswer(strings) {
  if (strings.some(string => string.ok === false)) return false;
  return strings.length && strings.every(string => string.ok) ? true : null;
}

/** `state` is that of the tree (trees/tree.js). Of the names `shows` and `groups` are [{ id, name }], `none` is the
 * word for no group, and `words` are those of now-playing.js. */
export function stateOf(state, names) {
  const { shows, groups, none } = names;
  const { show, brightness, rotate, group, timetable, strings } = state;
  const nameIn = (list, id) => list.find(one => one.id === id)?.name;
  const answer = doLightsAnswer(strings);
  return {
    state: asSwitch(show.id !== null),
    brightness,
    // A pattern that measures the tree has no name, and lights that are off show nothing.
    effect: nameIn(shows, show.id) ?? null,
    show: show.id,
    ...nowPlaying(state, names),
    group: (rotate && nameIn(groups, group)) || none,
    timetable: timetable.slots.length ? asSwitch(timetable.on) : null,
    lights: answer === null ? null : asSwitch(answer),
  };
}
