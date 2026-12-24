/* The timetable, and below it the way to the groups that it can play: they are
 * put together at the effects. */
import { el, icon } from '../../ui/dom.js';
import * as timetable from '../timetable/timetable.js';

export const title = 'timetable.title';
export const oneTree = true;

export function open(box, given) {
  const { page, t } = given;
  const entries = el('div');
  const toGroups = el(
    'button',
    { type: 'button', className: 'item choice to-groups', onclick: () => page.going.open('groups') },
    icon('star'),
    el('b', {}, t('groups.title')),
    el('span', {}, t('groups.for_timetable')),
  );
  box.replaceChildren(entries, toGroups);
  /** While somebody is in an entry only that is there. */
  function inside(up, name, called) {
    toGroups.hidden = true;
    const upAgain = () => {
      toGroups.hidden = false;
      up();
    };
    page.going.inside(upAgain, name, called);
  }
  return timetable.open(entries, { ...given, page: { ...page, going: { ...page.going, inside } } });
}
