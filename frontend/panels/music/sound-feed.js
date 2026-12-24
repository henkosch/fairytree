/* Sends what the microphone of this page hears to the real tree: values, some thirty times a
 * second, and at once when there is a beat. What is late is worth little. So only few
 * requests are on their way at a time, and what has to wait goes with the next one.
 */
/** One alone would have to come back first, and by way of the internet that takes as long as several of them last. A
 * browser has six ways to a server: the page needs one for itself, and one is kept free for a beat. */
const ON_THE_WAY = 4;
const EVERY_S = 1 / 30;
const EARLY_S = 0.0055; // sound comes in pieces of a hundredth of a second: half of one too early is on time
const MOST = 30; // pieces at a time
const GONE_S = 3; // without an answer

const seconds = () => performance.now() / 1000;

/** `send(body)` is page.sound.send, and `tell(by)` hears who the tree follows (server/inputs/tree-sound.js), 'gone' if
 * it does not answer. Returns { add(pieces), stop() }. */
export function openSoundFeed({ send, tell }) {
  const listener = crypto.randomUUID();
  let waiting = [];
  let onTheWay = 0;
  let sentAt = -Infinity;
  let beat = null; // the number of the last one that was sent
  let answeredAt = seconds();
  let isOver = false;

  async function sendThem() {
    const pieces = waiting.slice(-MOST);
    waiting = [];
    sentAt = seconds();
    onTheWay++;
    try {
      const { by } = await send({ listener, made_s: seconds(), pieces });
      answeredAt = seconds();
      if (!isOver) tell(by);
    } catch (e) {
      if (!isOver && seconds() - answeredAt > GONE_S) tell('gone');
    }
    onTheWay--;
  }
  return {
    add(pieces) {
      waiting.push(...pieces);
      const latest = pieces.at(-1).beat?.number ?? null;
      const isBeat = latest !== beat;
      const isDue = isBeat || seconds() - sentAt >= EVERY_S - EARLY_S;
      if (!isDue || onTheWay >= ON_THE_WAY + (isBeat ? 1 : 0)) return;
      beat = latest;
      sendThem();
    },
    /** The tree need not wait until nothing has come for a while. */
    stop() {
      isOver = true;
      send({ listener, over: true }).catch(() => {});
    },
  };
}
