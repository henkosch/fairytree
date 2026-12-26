/* What the page asks about light shows: /api/light-shows. They belong to the home, not to one tree. */
import { about, ask, post } from './ask.js';
import { LOST, OPEN } from './page-stream.js';

const of = about(null);
/** The pictures of a new one have to be made first, and a small computer takes its time. */
const MADE_MS = 600000;
/** A song has many megabytes. */
const LOADED_MS = 120000;

/** `change(path, body, patience)` sends something that answers with the state of the tree. */
export const lightShowRequests = ({ change, watchStream }) => ({
  list: async () => (await ask(of('light-shows'), 15000)).body.shows,
  play: id => change('light-shows/play', { id }, MADE_MS),
  stop: () => change('light-shows/stop', {}),
  async song(id) {
    const address = of(`light-shows/song?id=${encodeURIComponent(id)}`);
    const answer = await fetch(address, { signal: AbortSignal.timeout(LOADED_MS) });
    if (!answer.ok) throw new Error(`${address}: ${answer.status}`);
    return answer.arrayBuffer();
  },
  watch: see => watchStream('light_show', message => {
    if (message !== LOST && message !== OPEN) see(JSON.parse(new TextDecoder().decode(message.bytes)));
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
