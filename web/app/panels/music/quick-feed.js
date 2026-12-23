/* Sends pictures that follow music to the real tree, each as soon as it is made (docs/contracts/code.md, "Pictures
 * that follow music"). The effect editor's way (panels/code/feed.js) sends them ahead of
 * their time instead, which nobody can do who does not know what will be heard next.
 *
 * A picture that is late is worth nothing. So only few are on their way at a time, and
 * of those that have to wait meanwhile only the newest is kept.
 */
/** One alone would have to come back first, and by way of the internet that takes as long as several pictures last. A
 * browser has six ways to a server: the page needs one for itself, and one is kept free for a beat. */
const ON_THE_WAY = 4;
const GONE_MS = 3000; // without an answer

/** `requests` is connection.live. `ended(why)` hears that it is over, unless stop() was called: the server's word
 * (server/live.js), or `gone`. Resolves to { leds, send, stop } when the tree is ours: how many LEDs each string has, and
 * send(bytes, made_s, isBeat) for r, g, b of every LED, the moment they were made on a clock of one's own, and whether a
 * beat is seen in them for the first time. An error has that word as `word`. */
export async function openQuickFeed({ requests, ended }) {
  const { token, leds } = await requests.begin({ quick: true });
  requests.changed();
  let next = 0; // the number of the next picture
  let onTheWay = 0;
  let waiting = null; // the newest that found no way: { bytes, made_s }
  let heard = performance.now(); // when the server last answered
  let isOver = false;

  function finish(why) {
    if (isOver) return;
    isOver = true;
    requests.changed();
    ended(why);
  }
  async function sendOne({ bytes, made_s }) {
    onTheWay++;
    try {
      await requests.pictures(token, next++, bytes, made_s);
      heard = performance.now();
    } catch (e) {
      if (e.status) finish(e.word);
      else if (performance.now() - heard > GONE_MS) finish('gone');
    }
    onTheWay--;
    if (!waiting || isOver || onTheWay >= ON_THE_WAY) return;
    const newest = waiting;
    waiting = null;
    sendOne(newest);
  }
  return {
    leds,
    send(bytes, made_s, isBeat) {
      if (isOver) return;
      if (onTheWay < ON_THE_WAY + (isBeat ? 1 : 0)) sendOne({ bytes, made_s });
      else waiting = { bytes, made_s };
    },
    stop() {
      if (isOver) return;
      isOver = true;
      requests.stop(token);
    },
  };
}
