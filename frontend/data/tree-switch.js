/* Going over from one tree to another. The chooser names the new tree at once, but
 * its connection takes a moment, over a weak Wi-Fi a few seconds. What is tapped
 * in between belongs to the tree that is named: it waits for that connection.
 */
import { lookAt } from './connection.js';

/** `first` is the connection the page starts with; `ending` ends it when another takes its place. */
export function openTreeSwitch(first, ending) {
  let connection = first;
  let going = null;
  return {
    /** Where the page is on its way to: { tree, all }, or null. */
    get going() {
      return going;
    },
    /** Resolves to the connection of the tree that the chooser names; an error if it cannot be reached. */
    there: () => going?.connection ?? Promise.resolve(connection),
    /** Goes to a tree (null is the first), with `all` for what is chosen to go to all of them.
     * Resolves to { connection, layout }, or to null if somebody chose yet another one meanwhile. */
    async go({ tree, all }) {
      const end = new AbortController();
      const journey = (going = { tree, all, connection: lookAt({ tree, all, signal: end.signal }) });
      try {
        const next = await journey.connection;
        const layout = await next.layout();
        if (journey !== going) {
          end.abort();
          return null;
        } // what was tapped for that one still arrives
        ending.abort();
        ending = end;
        connection = next;
        going = null;
        return { connection, layout };
      } catch (e) {
        end.abort();
        if (journey !== going) return null;
        going = null;
        throw e;
      }
    },
  };
}
