/* The timetable, and below it the groups it plays: one is chosen by the other.
 * While somebody is in an entry or in a group, only that part is there. */
import { el } from '../dom.js';
import * as groups from './groups.js';
import * as timetable from './timetable.js';

export const title = 'timetable.title', oneTree = true;

export function open(box, given) {
  const { page, t } = given, parts = [timetable, groups].map(() => el('div'));
  const heading = el('h2', { className: 'part' }, t(groups.title));
  const alone = part => { for (const one of [...parts, heading]) one.hidden = part !== null && one !== part; };
  box.replaceChildren(parts[0], heading, parts[1]);
  const closing = [timetable, groups].map((panel, k) => panel.open(parts[k], { ...given, page: { ...page,
    inside(up, name, called) { alone(parts[k]); page.inside(() => { alone(null); up(); }, t(title), called); } } }));
  return () => closing.forEach(close => close());
}
