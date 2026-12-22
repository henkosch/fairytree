/* The larger tools that open beside the tree: setup, scan, the tree on the screen, timetable, lab, effect editor.
 * Each is a file in panels/ (docs/architecture.md, Panel) and a line here, in
 * the order of the menu: { id: 'setup', needs: 'setup' }. `needs` is the ability
 * the connection must have.
 */
const PANELS = [
  { id: 'setup', needs: 'setup' },
  { id: 'scan', needs: 'scan' },
  { id: 'tree' },
  { id: 'lab' },
  { id: 'code' },
  { id: 'timetable', needs: 'timetable' },
  { id: 'groups' },
  { id: 'flashing' },
];
export const offered = can => PANELS.filter(p => !p.needs || can[p.needs]);

/** Loads a panel's code and its texts: { title, open }. */
export async function load({ id }, need) {
  const [panel] = await Promise.all([import(`./panels/${id}.js`), need(id)]);
  return panel;
}
