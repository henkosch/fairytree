/* What the page asks about light shows: /api/light-shows. They belong to the home, not to one tree. */
import { PATIENCE_MS, about, ask, post } from './ask.js';

const of = about(null);
/** The pictures of a new one have to be made first, and a small computer takes its time. */
const MADE_MS = 600000;
/** A song has many megabytes. */
const LOADED_MS = 120000;
/** Pictures that come closer together belong to one movement. */
const TOGETHER_MS = 1000;

async function fileAt(address, signal) {
  const answer = await fetch(address, { signal });
  if (answer.ok) return answer;
  // Something on the way may have lost its patience, or the home is just being opened anew: that passes.
  const passes = answer.status === 409 || answer.status > 500;
  throw Object.assign(new Error(`${address}: ${answer.status}`), { refused: !passes });
}

/** One picture of a show on the lights: still(id, at_s, { begins }). A show that is not on is only put on if it `begins`:
 * then its pictures may have to be made first. It answers without the state, for there may be many of them; `look()` asks
 * for that once, after the first one. */
function stillRequests({ toChosen, look }) {
  let last = -Infinity;
  return async (id, at_s, { begins = false } = {}) => {
    const isFirst = performance.now() - last > TOGETHER_MS;
    await post(toChosen('light-shows/still'), { id, at_s, begins }, begins ? MADE_MS : PATIENCE_MS);
    last = performance.now();
    if (isFirst) look();
  };
}

/** `change(path, body, patience)` sends something that answers with the state of the tree, and `look()` asks for it;
 * `ofTree(path)` is the address of something about it, `toChosen(path)` of something for the chosen ones. `presence` is
 * what the event channel does for a page that plays the music: who, sayWho() and askTheTime(). */
export const lightShowRequests = ({ change, look, ofTree, toChosen, watchLightShow, ...presence }) => ({
  list: async () => (await ask(of('light-shows'), 15000)).body.shows,
  /** Puts it on; one that is on already goes on from there. */
  play: (id, from_s = 0) => change('light-shows/play', { id, from_s }, MADE_MS),
  /** One that is on goes on from there; if somebody has chosen something else meanwhile, that counts. One that plays does
   * so at once, for any other the pictures or the song may still be on their way. */
  jump: (id, from_s, { isPlaying }) => change('light-shows/play', { id, from_s, begins: false }, isPlaying ? PATIENCE_MS : MADE_MS),
  /** It stands still where it is. */
  pause: () => change('light-shows/pause', {}),
  /** It stands still at that second: for whoever moves through it, picture after picture. */
  still: stillRequests({ toChosen, look }),
  /** The picture of the whole show on this tree. For a new one it takes as long as making its pictures. */
  async strip(id, signal) {
    return (await fileAt(ofTree(`light-shows/strip?id=${encodeURIComponent(id)}`), signal)).blob();
  },
  stop: () => change('light-shows/stop', {}),
  async song(id) {
    return (await fileAt(of(`light-shows/song?id=${encodeURIComponent(id)}`), AbortSignal.timeout(LOADED_MS))).arrayBuffer();
  },
  /** see(message, made_s): the moment at which it was said, on the clock of the server. */
  watch: watchLightShow,
  ...presence,
  announce: how => post(of('light-shows/listener'), how),
  set: listeners => post(of('light-shows/listeners'), { listeners }),
  measure: async () => (await post(of('light-shows/measure'), {})).body,
});
