/* What opens beside the tree. The places are always in sight, in the bar with
 * the four buttons; the tools open in them, the sheets on the picture. Each is a file in panels/
 * (docs/contracts/page.md, Panel) and a line here. `needs` is the ability the
 * connection must have. */
export const PLACES = [
  { id: 'effects', icon: 'cards' }, // the cards: the page itself
  { id: 'mine', icon: 'brush', texts: ['mine', 'lab', 'code'] },
  { id: 'plan', icon: 'clock', needs: 'timetable', texts: ['timetable'] },
  { id: 'settings', icon: 'gear', texts: ['preferences', 'music', 'setup', 'scan', 'look', 'tree', 'flashing', 'programs', 'password'] },
];
/** `of` is the place a tool belongs to: only there it opens. */
const TOOLS = [
  { id: 'groups', of: 'effects' },
  { id: 'music', of: 'effects' },
  { id: 'setup', of: 'settings', needs: 'setup', texts: ['setup', 'tree'] },
  { id: 'scan', of: 'settings', needs: 'scan' },
  { id: 'look', of: 'settings', needs: 'setup', texts: ['look', 'tree'] },
  { id: 'flashing', of: 'settings' },
  { id: 'homeassistant', of: 'settings', needs: 'broker', texts: ['homeassistant', 'setup'] },
  { id: 'programs', of: 'settings', needs: 'setup' },
  { id: 'password', of: 'settings', needs: 'password' },
  { id: 'backup', of: 'settings', needs: 'backup', texts: ['backup', 'setup'] },
  { id: 'light-shows', of: 'mine', needs: 'lightShows', texts: ['light_shows', 'music'] },
  { id: 'lab', of: 'mine', texts: ['lab', 'mine'] },
  { id: 'code', of: 'mine', texts: ['code', 'lab'] },
];
/** What lies on the picture, for it changes the picture; beside the tree everything stays as it is. */
const SHEETS = [
  { id: 'tree', texts: ['tree', 'look', 'setup'] },
  { id: 'tune', texts: ['tuning'] },
];
const fits =
  can =>
  ({ needs }) =>
    !needs || can[needs];
export const places = can => PLACES.filter(fits(can));
export const tools = can => TOOLS.filter(fits(can));
export const placeOf = id => TOOLS.find(p => p.id === id).of;
export const isSheet = id => SHEETS.some(p => p.id === id);
/** The ids of everything that can be opened. */
export const all = can => [...places(can).slice(1), ...tools(can), ...SHEETS].map(p => p.id);

/** The files of texts a panel needs besides those of the page itself (ui/i18n.js): after a reload it may be the first
 * one that opens. */
export const textsOf = id => [...PLACES, ...TOOLS, ...SHEETS].find(p => p.id === id).texts ?? [id];
/** Loads a panel's code and its texts: { title, open }. */
export async function load(id, need) {
  const [panel] = await Promise.all([import(`./${id}/${id}.js`), ...textsOf(id).map(need)]);
  return panel;
}
/** The tiny meter for the button on the picture: { openSoundSign, goToMicrophone } (music/sound-sign.js). */
export const loadSoundSign = () => import('./music/sound-sign.js');
/** The text of a program (panels/code) under another title. What reads programs is large: it is loaded only now. */
export async function retitled(text, title) {
  const [{ titled }, { loadParser }] = await Promise.all([import('./code/source.js'), import('./code/syntax.js')]);
  await loadParser();
  return titled(text, title, document.documentElement.lang);
}
