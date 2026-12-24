/* What the scan asks of the server: see docs/contracts/scan.md, Requests. The
 * connection hands this out as `connection.scan`, for the tree it is about.
 */
import { signInAgain } from './sign-in-again.js';

const PIECE = 2e6; // bytes sent at once: what is lost when the phone locks its screen
const PATIENCE_MS = 60e3; // for one piece
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
/** While the screen is locked nothing can be sent: wait until somebody looks again. */
const looking = () =>
  new Promise(resolve => {
    if (!document.hidden) return resolve();
    document.addEventListener('visibilitychange', function back() {
      if (!document.hidden) {
        document.removeEventListener('visibilitychange', back);
        resolve();
      }
    });
  });

/** `of(path)` is the whole address of a request, with the tree in it. */
export function scanRequests(of) {
  /** Asks, and throws an error with the server's word for it: { word, status, answer }. */
  async function ask(what, options = {}) {
    const r = await fetch(of('scan/' + what), options);
    if (r.status === 401) return signInAgain();
    const answer = await r.json().catch(() => ({}));
    if (!r.ok)
      throw Object.assign(new Error(answer.error || r.status), { word: answer.error, status: r.status, answer });
    return answer;
  }
  const send = (what, type, body, options = {}) =>
    ask(what, { ...options, method: 'POST', headers: { 'Content-Type': type }, body });
  const sendJson = (what, body) => send(what, 'application/json', JSON.stringify(body));

  return {
    state: () => ask('state'),
    map: () => ask('map'),
    /** pattern, point, remove, settle, use, by_hand, back: all answer with the state. */
    change: (what, body = {}) => sendJson(what, body),

    /** Sends a video piece by piece. Whatever comes between (a locked screen, weak
     * Wi-Fi, the page closed and opened again), it goes on where it stopped.
     * tell(part, waiting) says how much of it is there, 0 to 1. */
    async send(file, tell) {
      let id = null;
      let have = 0;
      let misses = 0;
      while (id === null || have < file.size) {
        try {
          await looking();
          if (id === null) ({ id, have } = await sendJson('video', { name: file.name, size: file.size }));
          else {
            const signal = AbortSignal.timeout(PATIENCE_MS);
            const piece = file.slice(have, have + PIECE);
            ({ have } = await send(`upload?id=${id}&at=${have}`, 'application/octet-stream', piece, { signal }));
          }
          misses = 0;
          tell(have / file.size, false);
        } catch (e) {
          if (e.status === 409 && ['at', 'busy'].includes(e.word)) {
            have = e.answer.have;
            await pause(300);
            continue;
          }
          if (e.status) throw e; // the server said no
          if (++misses > 40) throw e;
          tell(have / file.size, true);
          await pause(Math.min(5000, 500 * 2 ** misses));
          id = null; // ask how far it got
        }
      }
    },
  };
}
