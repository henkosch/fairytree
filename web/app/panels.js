/* The larger tools that open beside the tree: setup, scan, timetable, lab.
 * Each is a file in panels/ (docs/architecture.md, Panel) and a line here, in
 * the order of the menu. `needs` is the ability the connection must have. A
 * tool that is still a page of its own has an `href` and the key of its name.
 */
const PANELS = [
  { id: 'lab' },
  { id: 'timetable', needs: 'timetable' },
  { id: 'groups' },
  { id: 'flashing' },
  { id: 'scan', needs: 'scan', href: 'scan.html', title: 'ui.menu_scan' },
];
export const offered = can => PANELS.filter(p => !p.needs || can[p.needs]);

/** Loads a panel's code and its texts: { title, open }. */
export async function load({ id }, need) {
  const [panel] = await Promise.all([import(`./panels/${id}.js`), need(id)]);
  return panel;
}
