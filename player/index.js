/* The one door of the player: whatever the server wants of it goes through here
 * (docs/architecture/player-api.md). Only copies of plain data do (plain-copy.js), so that nothing is
 * shared by accident and the player could be on another computer one day.
 *
 *   trees.js                   what hangs on each tree, what is on it, and whether that flashes
 *   supervisor/discovery.js    lights on the network, on a tree or not
 *   supervisor/driver-info.js  which kinds of lights there are
 *   drawing/trial.js           trying an effect somebody wrote
 *   drawing/light-show.js      making the pictures of a light show
 */
import { hideLights, log } from '../shared/node/log.js';
import { checkString, driverInfo, whichAreAvailable } from './supervisor/driver-info.js';
import { withTimeouts } from './drivers/_timeouts.js';
import { OURS, findDrivers } from './drivers/index.js';
import { openDiscovery } from './supervisor/discovery.js';
import { overlapsAmong } from './supervisor/overlaps.js';
import { plainCopy } from './plain-copy.js';
import { openTrees } from './trees.js';
import { tryOut } from './drawing/trial.js';
import { drawLightShow } from './drawing/light-show.js';

/** Only copies go in and come out. A command has no answer. */
const byCopy = act => (...given) => {
  const answer = act(...given.map(one => plainCopy(one)));
  if (answer instanceof Promise) return answer.then(one => plainCopy(one));
};

/** `onEvent(event)` hears what the player has to say. Whatever goes wrong there is no reason to stop playing.
 * `drivers`: the folder with drivers of the owner's own, if there is one. */
export function openPlayer({ onEvent, drivers: folder }) {
  async function tell(event) {
    try {
      await onEvent(plainCopy(event));
    } catch (e) {
      log(`not heard (${event.type}):`, e.message);
    }
  }
  const drivers = findDrivers(log, [OURS, folder]).then(withTimeouts);
  const trees = openTrees({ drivers, folder, tell }), around = openDiscovery(drivers);
  /** The supervisor of a tree. There is none once it is closed, and nothing that is still said of it matters. */
  const on = tree => trees.get(tree)?.supervisor;

  const door = {
    // ------------------------------------------------ commands: done at once, without an answer
    openTree: trees.open,
    setLayout: trees.setLayout,
    setShow: trees.setShow,
    setBrightness: (tree, brightness) => on(tree)?.setLight(brightness),
    setFrameRate: (tree, fps) => on(tree)?.setFps(fps),
    setSound: trees.setSound,
    showPictures: (tree, pictures) => on(tree)?.showPictures(pictures),
    endPictures: (tree, how) => on(tree)?.endPictures(how),

    // ------------------------------------------------ requests: a promise of the answer
    setStrings: trees.setStrings,
    closeTree: trees.close,
    listDrivers: async () => driverInfo(await drivers),
    availableDrivers: async () => whichAreAvailable(await drivers),
    async checkString(string) {
      hideLights([string]);
      return checkString(await drivers, string);
    },
    findOverlaps: async strings => overlapsAmong(strings, await drivers),
    searchLights: async ({ address } = {}) => (address ? around.askAt(address) : around.search()),
    async blink(tree, string) {
      const has = trees.whoHas(string, tree);
      return has ? has.supervisor.blink(has.i) : around.blink(string, () => !!trees.whoHas(string, tree));
    },
    measuredPoints: async tree => on(tree)?.points() ?? [],
    tryEffect: async (code, layouts) => tryOut(code, layouts),
    drawLightShow: async (show, layout) => drawLightShow(show, layout),
    checkFlashing: async (tree, what) => trees.checkFlashing(tree, what),
  };
  return Object.fromEntries(Object.entries(door).map(([name, act]) => [name, byCopy(act)]));
}
