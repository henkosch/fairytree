/* Something from the server that several parts of the page watch at a time: one connection
 * for all of them, open as long as there is one.
 */

/** `open(tellAll)` opens it and returns what closes it. Returns watch(see), which returns what ends that. */
export function openShared(open) {
  const watchers = new Set();
  let close = null;
  const tellAll = what => {
    for (const see of watchers) see(what);
  };
  return see => {
    watchers.add(see);
    close ??= open(tellAll);
    return () => {
      watchers.delete(see);
      if (watchers.size) return;
      close?.();
      close = null;
    };
  };
}
