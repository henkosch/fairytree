/* What the page asks about light shows: /api/light-shows. They belong to the home, not to one tree. */
import { about, ask, post } from './ask.js';
import { LOST, OPEN } from './page-stream.js';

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

/** One picture of a show on the lights: still(id, at_s). It answers without the state, for there may be many of them;
 * `look()` asks for that once, after the first one. */
function stillRequests({ toChosen, look }) {
  let last = -Infinity;
  return async (id, at_s) => {
    const isFirst = performance.now() - last > TOGETHER_MS;
    await post(toChosen('light-shows/still'), { id, at_s }, MADE_MS);
    last = performance.now();
    if (isFirst) look();
  };
}

/** `change(path, body, patience)` sends something that answers with the state of the tree, and `look()` asks for it;
 * `ofTree(path)` is the address of something about it, `toChosen(path)` of something for the chosen ones. */
export const lightShowRequests = ({ change, look, ofTree, toChosen, watchStream }) => ({
  list: async () => (await ask(of('light-shows'), 15000)).body.shows,
  /** One that is on already goes on from there: see `jump`. */
  play: (id, from_s = 0) => change('light-shows/play', { id, from_s }, MADE_MS),
  /** The same for one that plays: that is done at once. */
  jump: (id, from_s) => change('light-shows/play', { id, from_s }),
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
  watch: see => watchStream('light_show', message => {
    if (message !== LOST && message !== OPEN) see(JSON.parse(new TextDecoder().decode(message.bytes)), message.made_s);
  }),
  announce: async how => (await post(of('light-shows/listener'), how)).body,
  /** Also when the page goes away. */
  leave(id) {
    const headers = { 'Content-Type': 'application/json' }, body = JSON.stringify({ id, over: true });
    fetch(of('light-shows/listener'), { method: 'POST', headers, body, keepalive: true }).catch(() => {});
  },
  set: listeners => post(of('light-shows/listeners'), { listeners }),
  measure: async () => (await post(of('light-shows/measure'), {})).body,
});
