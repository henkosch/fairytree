/* What is on at which time of the week. */
import { Refused, need } from '../../lib/http.js';
import { meanwhile } from '../../playback/timetable.js';
import { given } from '../../../shared/given.js';

export async function timetable(app, { home, state }) {
  /** Those of another tree; null if there is no such tree. */
  const slotsOf = id => home.treeOf(id)?.slots() ?? null;
  app.post('/timetable', async ({ body: { on, slots, slot, remove, was, follow, copy }, tree }) => {
    const other = was ? meanwhile(tree.slots(), was, slot) : null;
    if (other) throw new Refused(409, 'changed meanwhile', other);
    const changes = given({ on, slots: copy ? slotsOf(copy) : slots, slot, remove });
    if (Object.keys(changes).length) need(tree.setTimetable(changes), 400, 'these times make no sense');
    if (follow) tree.followTimetable();
    return state(tree);
  });
}
