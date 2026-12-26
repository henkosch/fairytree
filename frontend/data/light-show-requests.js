/* What the page asks about light shows: /api/light-shows. They belong to the home, not to one tree. */
import { about, ask, post } from './ask.js';
import { LOST, OPEN } from './page-stream.js';

const of = about(null);
/** The pictures of a new one have to be made first, and a small computer takes its time. */
const MADE_MS = 600000;
/** A song has many megabytes. */
const LOADED_MS = 120000;

async function fileAt(address, signal) {
  const answer = await fetch(address, { signal });
  if (answer.ok) return answer;
  // Something on the way may have lost its patience, or the home is just being opened anew: that passes.
  const passes = answer.status === 409 || answer.status > 500;
  throw Object.assign(new Error(`${address}: ${answer.status}`), { refused: !passes });
}

/** `change(path, body, patience)` sends something that answers with the state of the tree; `ofTree(path)` is the address of
 * something about it. */
export const lightShowRequests = ({ change, ofTree, watchStream }) => ({
  list: async () => (await ask(of('light-shows'), 15000)).body.shows,
  /** One that is on already goes on from there: see `jump`. */
  play: (id, from_s = 0) => change('light-shows/play', { id, from_s }, MADE_MS),
  /** The same for one that plays: that is done at once. */
  jump: (id, from_s) => change('light-shows/play', { id, from_s }),
  /** It stands still where it is, or at that second. */
  pause: (at_s = null) => change('light-shows/pause', at_s === null ? {} : { at_s }),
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
