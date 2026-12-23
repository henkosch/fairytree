/* What the scan asks of the server: see docs/contracts/scan.md, Requests. The
 * connection hands this out as `connection.scan`, for the tree it is about.
 */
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
  async function ask(what, body, options = {}) {
    const json = body !== undefined && !(body instanceof Blob);
    const r = await fetch(
      of('scan/' + what),
      body === undefined
        ? options
        : {
            ...options,
            method: 'POST',
            body: json ? JSON.stringify(body) : body,
            headers: { 'Content-Type': json ? 'application/json' : 'application/octet-stream' },
          },
    );
    // A password was set: the server has a sign-in page in our place.
    if (r.status === 401) {
      location.reload();
      return new Promise(() => {});
    }
    const answer = await r.json().catch(() => ({}));
    if (!r.ok)
      throw Object.assign(new Error(answer.error || r.status), { word: answer.error, status: r.status, answer });
    return answer;
  }

  return {
    state: () => ask('state'),
    map: () => ask('map'),
    /** pattern, point, remove, settle, use, by_hand, back: all answer with the state. */
    change: (what, body = {}) => ask(what, body),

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
          if (id === null) ({ id, have } = await ask('video', { name: file.name, size: file.size }));
          else
            ({ have } = await ask(`upload?id=${id}&at=${have}`, file.slice(have, have + PIECE), {
              signal: AbortSignal.timeout(PATIENCE_MS),
            }));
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
