/* Where everything about a home is said and asked at the broker (docs/contracts/mqtt.md). A topic is a path; every
 * home and every tree has a folder of its own there. */

/** Where Home Assistant looks for new devices, and says that it has started. That is how it comes; somebody who has
 * changed it there cannot be helped here. */
const HOME_ASSISTANT = 'homeassistant';
export const STARTED = { topic: `${HOME_ASSISTANT}/status`, text: 'online' };
const OURS = 'magic-fairy-tree';
/** Whether this program is there: the last word is our will. */
export const HERE = 'online', GONE = 'offline';

/** `home`: its own name at the broker (settings.js). */
export function topicsOf(home) {
  const base = `${OURS}/${home}`;
  return {
    base,
    status: `${base}/status`,
    /** What can be asked of a tree is `<base>/<tree>/<what>`; `what` is `set`, or something with `/set` after it. */
    orders: [`${base}/+/set`, `${base}/+/+/set`],
    orderIn(topic) {
      const [, tree, what] = topic.startsWith(base + '/') ? /^\/([^/]+)\/(.+)$/.exec(topic.slice(base.length)) ?? [] : [];
      return tree ? { tree, what } : null;
    },
    ofTree: tree => ({
      state: `${base}/${tree}/state`,
      picture: `${base}/${tree}/picture`,
      set: what => `${base}/${tree}/${what}`,
      /** Its device in Home Assistant, and where that is described. */
      device: `${OURS}-${home}-${tree}`,
      config: `${HOME_ASSISTANT}/device/${OURS}-${home}-${tree}/config`,
    }),
  };
}
