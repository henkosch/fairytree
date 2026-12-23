/* What covers the show on the real tree just now, picture by picture, from the server
 * (server/picture-stream.js), or in the same way what the microphone devices say
 * (server/sound-meter.js). Usually it is one answer that never ends. Where something
 * on the way keeps the pieces back, the page asks for the newest picture again and again
 * instead, which gives fewer of them.
 *
 * Nothing piles up: if the way is too slow for all of them, they come later and later.
 * Then the page begins anew, with fewer pictures a second.
 */
import { KINDS, openMessages } from '../../shared/picture-messages.js';
import { openSteady } from '../../shared/steady.js';
import { signInAgain } from './live-requests.js';

const RATES = [30, 15, 8, 4]; // pictures a second, on ever slower ways
const LATE_S = 0.7; // so much later than the quickest one is too late,
const LATE_FOR_S = 1.5; // if it stays so: after a moment without Wi-Fi they catch up
const FASTER_AFTER_S = 60; // so long the way was good: perhaps it is so for more of them
const DRIFT = 0.0002; // two clocks never go quite alike
const FIRST_MS = 4000; // the first piece comes at once, or the pieces do not get through
const SILENT_MS = 12000; // the server says something every four seconds
const AGAIN_MS = 1000; // before the next try
const ONE_BY_ONE_MS = 90;
const NOTHING_MS = 1000; // between two questions while nothing covers the show
const PATIENCE_MS = 5000; // for an answer with one picture

const seconds = () => performance.now() / 1000;

/** How far behind the pictures are. Returns note(made_s), which says 'slow' or 'fast' when the pace should change. */
function openPaceWatch(isSlower) {
  const since = seconds();
  let quickest = Infinity;
  let at = since;
  let lateSince = null;
  return made_s => {
    const now = seconds();
    quickest = Math.min(quickest + DRIFT * (now - at), now - made_s);
    at = now;
    if (now - made_s - quickest < LATE_S) lateSince = null;
    else lateSince ??= now;
    if (lateSince !== null && now - lateSince > LATE_FOR_S) return 'slow';
    return isSlower && now - since > FASTER_AFTER_S ? 'fast' : '';
  };
}

/** `of(path)` is the whole address of a request, with the tree in it, and `what` is 'pictures' or 'sound'. `see(message)`
 * gets each picture or sound, { bytes }, and the end, { rest_s, fade_s }, evenly and in order. Returns what ends it. */
export function openPictureStream({ of, see, what = 'pictures' }) {
  const closing = new AbortController();
  const { signal } = closing;
  let isOneByOne = false;
  let slowness = 0; // the place in RATES
  let number = 0;
  let steady = null;

  /** Something that can be stopped by itself, and is when all of it is. */
  function openStop() {
    const stopping = new AbortController();
    if (signal.aborted) stopping.abort();
    signal.addEventListener('abort', () => stopping.abort(), { signal: stopping.signal });
    return stopping;
  }
  const pause = ms => new Promise(done => setTimeout(done, ms));
  async function ask(path, stop) {
    const answer = await fetch(of(path), { signal: stop });
    if (answer.status === 401) return signInAgain();
    if (!answer.ok) throw new Error(`${path}: ${answer.status}`);
    return answer;
  }
  function beginAnew() {
    steady?.close();
    steady = openSteady({ show: see, clock: seconds });
  }
  const take = message => steady.take(number++, message.made_s, message);

  /** As they come, until something is wrong. */
  async function listen() {
    const stopping = openStop();
    let isThrough = false; // something has come
    let patience = setTimeout(giveUp, FIRST_MS);
    function giveUp() {
      if (!isThrough) isOneByOne = true;
      stopping.abort();
    }
    function hearFrom() {
      isThrough = true;
      clearTimeout(patience);
      patience = setTimeout(giveUp, SILENT_MS);
    }
    const watchPace = openPaceWatch(slowness > 0);
    const messagesIn = openMessages();
    beginAnew();
    try {
      const reader = (await ask(`${what}?fps=${RATES[slowness]}`, stopping.signal)).body.getReader();
      for (let piece = await reader.read(); !piece.done; piece = await reader.read()) {
        hearFrom();
        for (const message of messagesIn(piece.value)) {
          const pace = watchPace(message.made_s);
          if (pace) {
            slowness = Math.min(RATES.length - 1, Math.max(0, slowness + (pace === 'slow' ? 1 : -1)));
            return 0;
          }
          if (message.kind !== KINDS.alive) take(message);
        }
      }
      return AGAIN_MS;
    } finally {
      clearTimeout(patience);
      stopping.abort();
    }
  }
  /** One question, one picture. */
  async function askForOne() {
    const stopping = openStop();
    const patience = setTimeout(() => stopping.abort(), PATIENCE_MS);
    const answer = await ask(`${what}?one`, stopping.signal).finally(() => clearTimeout(patience));
    const [message] = openMessages()(new Uint8Array(await answer.arrayBuffer()));
    stopping.abort();
    if (message.kind !== KINDS.nothing) {
      see(message);
      return ONE_BY_ONE_MS;
    }
    see({ kind: KINDS.end, rest_s: 0, fade_s: 1.5 });
    return NOTHING_MS;
  }
  async function run() {
    while (!signal.aborted) {
      let wait_ms = AGAIN_MS;
      const wasOneByOne = isOneByOne;
      try {
        wait_ms = await (isOneByOne ? askForOne() : listen());
      } catch (e) {
        // Nobody answers one by one either: it was not the way that the pieces come.
        if (isOneByOne && wasOneByOne) isOneByOne = false;
      }
      if (!signal.aborted) await pause(wait_ms);
    }
  }
  run();
  return () => {
    closing.abort();
    steady?.close();
  };
}
