/* The timetable, and below it the groups it plays: one is chosen by the other.
 * While somebody is in an entry or in a group, only that part is there. */
import { el } from '../../ui/dom.js';
import * as groups from '../groups/groups.js';
import * as timetable from '../timetable/timetable.js';

export const title = 'timetable.title';
export const oneTree = true;

export function open(box, given) {
  const { page, t } = given;
  const parts = [timetable, groups].map(() => el('div'));
  const heading = el('h2', { className: 'part' }, t(groups.title));
  /** Shows only this one of them; null: all. */
  function alone(part) {
    for (const one of [...parts, heading]) one.hidden = part !== null && one !== part;
  }
  box.replaceChildren(parts[0], heading, parts[1]);
  /** What one of the two gets for the page: when it goes one step in, the other one makes room. */
  function pageFor(part) {
    function inside(up, name, called) {
      alone(part);
      page.going.inside(
        () => {
          alone(null);
          up();
        },
        t(title),
        called,
      );
    }
    return { ...page, going: { ...page.going, inside } };
  }
  const closing = [timetable, groups].map((panel, k) => panel.open(parts[k], { ...given, page: pageFor(parts[k]) }));
  return () => closing.forEach(close => close());
}
