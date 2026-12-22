/* What this browser remembers. A browser may refuse to store anything (a
 * private window does); then it lasts until the page is closed.
 */
export function remembered(name, defaults) {
  let values = { ...defaults };
  try { values = { ...values, ...JSON.parse(localStorage.getItem(name) || '{}') }; } catch (e) { /* refused or damaged */ }
  return {
    get: key => values[key],
    set(changes) {
      Object.assign(values, changes);
      try { localStorage.setItem(name, JSON.stringify(values)); } catch (e) { /* refused */ }
    },
  };
}
/** The page's own memory: language, filter, tuned effects. */
export const memory = remembered('magic-fairy-tree', { language: null, mood: '', onlyFavourites: false, group: 'favourites', onlyHere: false, tuned: {}, drafts: [], look: {}, setupLater: false });
