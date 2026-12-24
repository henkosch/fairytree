/* How long a driver may take. What the drivers that come with the program do ends by
 * itself, but one that somebody wrote may wait for an answer that never comes, and
 * then nobody would ask those lights again, nor play on them. So whoever opens
 * drivers here gets an error instead: a player ends with it and is started again, and
 * the supervisor asks again later. The log says which driver it was, and in what.
 * Letting go of lights always works, whatever the driver says: somebody else may be
 * waiting for them.
 */
import { log } from '../../../shared/node/log.js';

const STEP_MS = 1000;
/** In seconds. A player that waits so long has not played well, see supervisor/string-process.js. */
const FOR_PLAYING = 15;
/** Logging in to Twinkly takes six answers of a second at most, and a small Raspberry Pi needs up to 20 s to say what
 * it has. */
const FOR_ASKING = 30;
const OF_A_DRIVER = { open: FOR_PLAYING, discover: FOR_ASKING, available: FOR_ASKING };
const OF_A_STRING = {
  start: FOR_PLAYING, stop: FOR_PLAYING, setOwnColour: FOR_PLAYING, switchOff: FOR_PLAYING,
  health: FOR_ASKING, points: FOR_ASKING,
};

/** The answer, or an error if it takes longer. Steps are counted, not the time that passed: while the computer
 * slept nothing could answer. `late(answer)` gets one that comes after all. */
function inTime(asked, seconds, what, late = () => {}) {
  return new Promise((resolve, reject) => {
    let left = seconds, isOver = false;
    const steps = setInterval(() => {
      left--;
      if (left > 0) return;
      over();
      reject(new Error(`the driver ${what} did not come to an end in ${seconds} s`));
    }, STEP_MS);
    function over() {
      isOver = true;
      clearInterval(steps);
    }
    Promise.resolve(asked).then(answer => {
      if (isOver) late(answer);
      over();
      resolve(answer);
    }, e => {
      over();
      reject(e);
    });
  });
}
/** The functions of `owner` that `limits` names, each with its limit. */
function limited(owner, limits, id, late) {
  const names = Object.keys(limits).filter(name => typeof owner[name] === 'function');
  return Object.fromEntries(names.map(name => {
    const act = owner[name].bind(owner);
    return [name, async (...given) => inTime(act(...given), limits[name], `"${id}": ${name}()`, late?.[name])];
  }));
}
function closeSafely(string, close, id) {
  try {
    close.call(string);
  } catch (e) {
    log(`the driver "${id}": close() failed:`, e?.message);
  }
}
/** The same drivers, but none of them keeps anybody waiting for ever. */
export const withTimeouts = drivers => drivers.map(driver => {
  const { id } = driver, ours = limited(driver, OF_A_DRIVER, id, { open: string => string && closeSafely(string, string.close, id) });
  const { open } = ours;
  ours.open = async config => {
    const string = await open(config), { close } = string;
    return Object.assign(string, limited(string, OF_A_STRING, id), { close: () => closeSafely(string, close, id) });
  };
  // Not by assigning: a frozen driver would not even let the new object have an open() of its own.
  return Object.create(driver, Object.getOwnPropertyDescriptors(ours));
});
