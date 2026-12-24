/* The one door of the player: whatever the server wants of it goes through here
 * (docs/architecture/player-api.md). Only plain data does, and only copies of it, so that
 * nothing is shared by accident and the player could be on another computer one day.
 *
 *   trees.js           what hangs on each tree, what is on it, and whether that flashes
 *   lights-around.js   lights on the network, on a tree or not
 *   about-drivers.js   which kinds of lights there are
 *   trial.js           trying an effect somebody wrote
 */
import { log } from '../shared/node/log.js';
import { aboutDrivers, checkString, whichAreAvailable } from './about-drivers.js';
import { withLimits } from './driver-limits.js';
import { findDrivers } from './drivers/index.js';
import { openLightsAround } from './lights-around.js';
import { openTrees } from './trees.js';
import { tryOut } from './trial.js';

/** A copy of what goes in, and of what comes out. A function in it is an error at once, and not when the network comes. */
const byCopy = act => (...given) => {
  const answer = act(...structuredClone(given));
  return answer instanceof Promise ? answer.then(structuredClone) : undefined;
};

/** `onEvent(event)` hears what the player has to say. Whatever goes wrong there is no reason to stop playing. */
export function openPlayer({ onEvent }) {
  async function tell(event) {
    try {
      await onEvent(structuredClone(event));
    } catch (e) {
      log(`not heard (${event.type}):`, e.message);
    }
  }
  const drivers = findDrivers(log).then(withLimits);
  const trees = openTrees({ drivers, tell }), around = openLightsAround(drivers);
  /** The supervisor of a tree. There is none once it is closed, and nothing that is still said of it matters. */
  const on = tree => trees.get(tree)?.supervisor;

  const door = {
    // ------------------------------------------------ commands: done at once, without an answer
    openTree: trees.open,
    setLayout: trees.setLayout,
    setShow: trees.setShow,
    setBrightness: (tree, brightness) => on(tree)?.setLight(brightness),
    setFrameRate: (tree, fps) => on(tree)?.setFps(fps),
    setSound: (tree, pieces) => on(tree)?.setSound(pieces),
    showPictures: (tree, pictures) => on(tree)?.showPictures(pictures),
    endPictures: (tree, how) => on(tree)?.endPictures(how),

    // ------------------------------------------------ requests: a promise of the answer
    setStrings: trees.setStrings,
    closeTree: trees.close,
    listDrivers: async () => aboutDrivers(await drivers),
    availableDrivers: async () => whichAreAvailable(await drivers),
    checkString: async string => checkString(await drivers, string),
    searchLights: async ({ address } = {}) => (address === undefined ? around.search() : around.askAt(address)),
    async blink(tree, string) {
      const has = trees.whoHas(string, tree);
      return has ? has.supervisor.blink(has.i) : around.blink(string, () => !!trees.whoHas(string, tree));
    },
    measuredPoints: async tree => on(tree)?.points() ?? [],
    tryEffect: async (code, layouts) => tryOut(code, layouts),
    checkFlashing: async (tree, what) => trees.checkFlashing(tree, what),
  };
  return Object.fromEntries(Object.entries(door).map(([name, act]) => [name, byCopy(act)]));
}
