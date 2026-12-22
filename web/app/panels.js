/* What opens beside the tree. The places are always in sight, in the bar with
 * the four buttons; the tools open from them. Each is a file in panels/
 * (docs/architecture.md, Panel) and a line here. `needs` is the ability the
 * connection must have, `lacks` one it must not have. */
export const PLACES = [
  { id: 'effects', icon: 'cards' },                  // the cards: the page itself
  { id: 'mine', icon: 'brush', texts: ['mine', 'lab', 'code'] },
  { id: 'plan', icon: 'clock', needs: 'timetable', texts: ['timetable'] },
  { id: 'groups', icon: 'star', lacks: 'timetable' },
  { id: 'settings', icon: 'gear', texts: ['preferences', 'setup', 'scan', 'tree', 'flashing'] },
];
/** `of` is the place a tool belongs to: there one gets back from it. Those without one open where one is. */
const TOOLS = [
  { id: 'setup', of: 'settings', needs: 'setup' },
  { id: 'scan', of: 'settings', needs: 'scan' },
  { id: 'tree', of: 'settings' },
  { id: 'flashing', of: 'settings' },
  { id: 'lab', of: 'mine' },
  { id: 'code', of: 'mine', texts: ['code', 'lab'] },
  { id: 'tune', texts: ['tuning'] },
];
const fits = can => ({ needs, lacks }) => (!needs || can[needs]) && !(lacks && can[lacks]);
export const places = can => PLACES.filter(fits(can));
export const tools = can => TOOLS.filter(fits(can));
/** The steps to something: a place, or the place a tool belongs to and the tool. */
export const stepsTo = id => [...(TOOLS.find(p => p.id === id)?.of ? [TOOLS.find(p => p.id === id).of] : []), id];

/** Loads a panel's code and its texts: { title, open }. */
export async function load(id, need) {
  const { texts = [id] } = [...PLACES, ...TOOLS].find(p => p.id === id);
  const [panel] = await Promise.all([id === 'tune' ? import('./tuning.js') : import(`./panels/${id}.js`), ...texts.map(need)]);
  return panel;
}
