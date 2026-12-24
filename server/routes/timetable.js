/* What is on at which time of the week. */
import { Refused, need } from '../http.js';
import { meanwhile } from '../timetable.js';

export async function timetable(app, { home, state }) {
  app.post('/timetable', async ({ body: { on, slots, slot, remove, was, follow, copy }, tree }) => {
    const other = was ? meanwhile(tree.slots(), was, slot) : null;
    if (other) throw new Refused(409, 'changed meanwhile', other);
    const wanted = { on, slots: copy === undefined ? slots : home.treeOf(copy)?.slots() ?? null, slot, remove };
    const isChange = Object.values(wanted).some(change => change !== undefined);
    if (isChange) need(tree.setTimetable(wanted), 400, 'these times make no sense');
    if (follow) tree.followTimetable();
    return state(tree);
  });
}
