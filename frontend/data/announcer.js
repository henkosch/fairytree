/* Telling those who want to know. A mistake of one listener is written to the
 * console, and never to whoever had the news: to them it would look as if
 * something had not been saved, or as if the server had not answered.
 */

/** The same function, with its mistakes only logged. */
export const guarded =
  listener =>
  (...news) => {
    try {
      listener(...news);
    } catch (e) {
      console.error(e);
    }
  };

/** A list of listeners: `listen(listener)` returns a function that ends it, `tell(...news)` calls them all. */
export function announcer() {
  const listeners = new Set();
  return {
    listen(listener) {
      const safe = guarded(listener);
      listeners.add(safe);
      return () => listeners.delete(safe);
    },
    tell(...news) {
      for (const listener of listeners) listener(...news);
    },
  };
}
