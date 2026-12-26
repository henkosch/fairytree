/* What this browser remembers. A browser may refuse to store anything (a
 * private window does); then it lasts until the page is closed.
 */
const isObject = v => typeof v === 'object' && v !== null && !Array.isArray(v);
const json = JSON.stringify;
/** What was stored, if it is of the kind it should be, else the usual value: it may be damaged. */
function fits(value, usual) {
  if (Array.isArray(usual)) return Array.isArray(value) ? value.filter(isObject) : usual;
  if (isObject(usual)) return isObject(value) ? value : usual;
  // What is null as long as nobody has chosen may be anything afterwards.
  if (usual === null) return value ?? null;
  return typeof value === typeof usual ? value : usual;
}

/** What becomes of a value that was changed here and in another tab, since both
 * knew it as `base`: goes by the entries of a list or an object, `levels` deep.
 * Below that the later change wins. */
function merged(base, ours, theirs, levels) {
  if (json(ours) === json(base)) return theirs;
  if (json(theirs) === json(base) || !levels) return ours;
  const list = Array.isArray(ours) && Array.isArray(theirs);
  if (!list && !(isObject(ours) && isObject(theirs))) return ours;
  const keyOf = entry => (isObject(entry) ? (entry.id ?? entry.key) : entry);
  const entriesOf = value => (list ? value.map(entry => [keyOf(entry), entry]) : Object.entries(value));
  const byKey = value => new Map(value ? entriesOf(value) : []);
  const [was, here, there] = [base, ours, theirs].map(byKey);
  const out = new Map();
  for (const [key, v] of here) {
    if (there.has(key)) out.set(key, merged(was.get(key), v, there.get(key), levels - 1));
    else if (!was.has(key) || json(v) !== json(was.get(key))) out.set(key, v); // otherwise it was removed there
  }
  for (const [key, v] of there) if (!here.has(key) && !was.has(key)) out.set(key, v);
  return list ? [...out.values()] : Object.fromEntries(out);
}

/** `byEntry` names what is a collection, and how many levels of it are merged
 * with what another tab stored in the meantime. set() says whether it was stored. */
export function remembered(name, usual, byEntry = {}) {
  const stored = () => {
    try {
      const v = JSON.parse(localStorage.getItem(name));
      return isObject(v) ? v : null;
    } catch (e) {
      return null;
    }
  };
  const first = stored();
  const values = Object.fromEntries(Object.entries(usual).map(([key, d]) => [key, fits(first?.[key], d)]));
  /** Each collection as it was stored when we last saw it. */
  const known = Object.fromEntries(Object.keys(byEntry).map(key => [key, json(values[key])]));
  return {
    get: key => values[key],
    set(changes) {
      const now = stored();
      for (const [key, v] of Object.entries(changes))
        values[key] =
          now && byEntry[key] ? merged(JSON.parse(known[key]), v, fits(now[key], usual[key]), byEntry[key]) : v;
      const toStore = Object.fromEntries(Object.keys(changes).map(key => [key, values[key]]));
      try {
        localStorage.setItem(name, json({ ...now, ...toStore }));
      } catch (e) {
        return false;
      }
      for (const key of Object.keys(toStore)) if (byEntry[key]) known[key] = json(toStore[key]);
      return true;
    },
  };
}
/** The page's own memory: language, filter, changes nobody saved. */
export const memory = remembered(
  'magic-fairy-tree',
  {
    language: null,
    mood: '',
    onlyFavourites: false,
    group: 'favourites',
    onlyHere: false,
    tuned: {},
    drafts: [],
    worked: {},
    music: {}, // which microphone of this device listens to it, and how sensitive the ear is
    lightShows: {}, // the name of this device among those that play the music, how late it is, and how loud
    look: {}, // how light the room is (view.lightRoom)
    setupLater: false,
    lookedAround: false,
    pictureAway: false,
    screen: null, // the tree that the picture shows (tree-choice.js)
    samples: [],
    tree: null,
    all: false,
  },
  { tuned: 1, drafts: 1, worked: 1, samples: 1 },
);
