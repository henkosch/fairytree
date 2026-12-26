/* What comes from the server by itself (server/lib/message-stream.js): the pictures that cover
 * the show on the real tree, what its effect moves to, and what the microphone devices say. Whatever the page wants
 * comes in one answer that goes on and on, for a browser has only six connections to a
 * server, and other tabs need some of them. If the page wants something else, or the answer
 * gets old, it begins another one, and leaves the one before when that is there.
 *
 * Where something on the way keeps the pieces back, the page asks for the newest messages
 * again and again instead, which gives fewer of them. And nothing piles up: if the way is too
 * slow for all of them, they come later and later. Then the page begins anew, with fewer a
 * second.
 */
import { KINDS, openMessages } from '../../shared/messages.js';
import { openJitterBuffer } from '../../shared/jitter-buffer.js';
import { signInAgain } from './sign-in-again.js';

const RATES = [30, 15, 8, 4]; // messages a second, on ever slower ways
const LATE_S = 0.7; // so much later than the quickest one is too late,
const LATE_FOR_S = 1.5; // if it stays so: after a moment without Wi-Fi they catch up
const FASTER_AFTER_S = 60; // so long the way was good, over several answers: perhaps it is so for more of them
const DRIFT = 0.0002; // two clocks never go quite alike
const FIRST_MS = 4000; // the first piece comes at once, or the pieces do not get through
const SILENT_MS = 12000; // the server says something every four seconds
const RENEWED_MS = 40000; // the server ends an answer after a minute, for it cannot know who is still there
const AGAIN_MS = 1000; // before the next try
const TOGETHER_MS = 30; // what is wanted by several parts at a time is asked for once
const ONE_BY_ONE_MS = 90;
const NOTHING_MS = 1000; // between two questions while there is nothing
const PATIENCE_MS = 5000; // for an answer with single messages

const seconds = () => performance.now() / 1000;
/** Whose each kind of message is. */
const TOPICS = {
  [KINDS.picture]: 'pictures', [KINDS.end]: 'pictures', [KINDS.sound]: 'sound', [KINDS.heard]: 'heard',
  [KINDS.lightShow]: 'light_show',
};
/** Of these another one comes at once, as long as there is something in them. */
const IN_A_ROW = [KINDS.sound, KINDS.heard];
/** Told in place of a message: for now nothing can come, whatever there is; and that it can, to whoever comes later than
 * others. */
export const LOST = { isLost: true };
export const OPEN = { isOpen: true };

/** How far behind the messages of an answer are. Returns note(made_s), which says 'good', 'late', or 'slow' if they have
 * been late for a while. */
function openPaceWatch() {
  let quickest = Infinity;
  let at = seconds();
  let lateSince = null;
  return made_s => {
    const now = seconds();
    quickest = Math.min(quickest + DRIFT * (now - at), now - made_s);
    at = now;
    if (now - made_s - quickest < LATE_S) {
      lateSince = null;
      return 'good';
    }
    lateSince ??= now;
    return now - lateSince > LATE_FOR_S ? 'slow' : 'late';
  };
}

/** `of(path)` is the whole address of a request, with the tree in it. Returns watch(topic, see): the topic is 'pictures',
 * 'heard', 'sound' or 'light_show', and see(message) gets its messages (shared/messages.js), pictures evenly and all in order, or LOST or
 * OPEN. That returns what ends it. */
export function openPageStream({ of }) {
  const watchers = new Map(); // topic -> those that see it
  let way = null; // the answer that is read, or the questions one by one: { stop, topics }
  let coming = null; // the next one, until something has come of it
  let isOneByOne = false;
  let comeInPieces = false; // they have, on this page: then they can
  let slowness = 0; // the place in RATES
  let goodSince = seconds(); // the pace was changed, or something was late
  let asked = ''; // the topics that were asked for last
  let timer = 0;
  let changing = 0;

  const wanted = () => [...watchers.keys()].sort().join();
  function tell(topic, message) {
    for (const see of watchers.get(topic) ?? []) see(message);
  }
  function lose() {
    for (const topic of watchers.keys()) tell(topic, LOST);
  }
  /** In a while, unless it is wanted sooner. */
  function later(ms, act = begin) {
    clearTimeout(timer);
    timer = setTimeout(act, ms);
  }

  async function ask(path, signal) {
    const answer = await fetch(of(`stream?what=${wanted()}&${path}`), { signal });
    if (answer.status === 401) return signInAgain();
    if (!answer.ok) throw new Error(`${path}: ${answer.status}`);
    return answer;
  }
  /** Something has come of `mine`: from now on it is the one, and the one before may go. */
  function arrive(mine) {
    if (way === mine) return;
    way?.stop();
    way = mine;
    coming = null;
    later(RENEWED_MS, renew);
  }

  // ---------------------------------------------------------------- as they come
  function listen() {
    const stopping = new AbortController();
    const messagesIn = openMessages();
    const noteDelay = openPaceWatch();
    const steady = openJitterBuffer({ show: message => tell('pictures', message), clock: seconds });
    const mine = {
      stop() {
        clearTimeout(patience);
        steady.close();
        stopping.abort();
      },
    };
    let number = 0;
    let isThrough = false;
    let patience = setTimeout(giveUp, FIRST_MS);
    function giveUp() {
      // If they have come before, it is only a hiccup of the Wi-Fi.
      if (!isThrough && !comeInPieces) isOneByOne = true;
      fail(mine);
    }
    function take(message) {
      const pace = noteDelay(message.made_s);
      if (pace !== 'good') goodSince = seconds();
      if (pace === 'slow') {
        slowness = Math.min(RATES.length - 1, slowness + 1);
        // What has piled up in this one would only be in the way of the next.
        mine.stop();
        way = null;
        return begin();
      }
      if (slowness > 0 && seconds() - goodSince > FASTER_AFTER_S) {
        slowness--;
        goodSince = seconds();
        begin();
      }
      if (TOPICS[message.kind] === 'pictures') steady.take(number++, message.made_s, message);
      else if (message.kind !== KINDS.alive) tell(TOPICS[message.kind], message);
    }
    async function read() {
      const reader = (await ask(`fps=${RATES[slowness]}`, stopping.signal)).body.getReader();
      for (let piece = await reader.read(); !piece.done; piece = await reader.read()) {
        clearTimeout(patience);
        patience = setTimeout(giveUp, SILENT_MS);
        isThrough = comeInPieces = true;
        isOneByOne = false;
        arrive(mine);
        for (const message of messagesIn(piece.value)) if (way === mine) take(message);
      }
    }
    read().catch(() => {}).then(() => !stopping.signal.aborted && fail(mine));
    return mine;
  }
  // ---------------------------------------------------------------- one after the other
  function askAgainAndAgain() {
    const stopping = new AbortController();
    const mine = { stop: () => stopping.abort() };
    async function askOnce() {
      const patience = setTimeout(() => stopping.abort(), PATIENCE_MS);
      const answer = await ask('one', stopping.signal);
      const messages = openMessages()(new Uint8Array(await answer.arrayBuffer()));
      clearTimeout(patience);
      arrive(mine);
      const news = messages.filter(({ kind }) => kind !== KINDS.alive);
      for (const message of news) tell(TOPICS[message.kind], message);
      return news.some(({ kind, bytes }) => kind === KINDS.picture || (IN_A_ROW.includes(kind) && bytes.length > 2));
    }
    async function run() {
      while (!stopping.signal.aborted) {
        const hasMore = await askOnce();
        await new Promise(done => setTimeout(done, hasMore ? ONE_BY_ONE_MS : NOTHING_MS));
      }
    }
    run().catch(() => {
      if (way !== mine && coming !== mine) return;
      // It was not the way that the pieces come: nobody answers at all.
      isOneByOne = false;
      fail(mine);
    });
    return mine;
  }

  // ---------------------------------------------------------------- one or the other
  /** It is over with this one, or it never began. */
  function fail(mine) {
    if (way !== mine && coming !== mine) return;
    mine.stop();
    if (way === mine) way = null;
    if (coming === mine) coming = null;
    if (coming) return;
    if (way && isOneByOne) return later(RENEWED_MS, renew);
    goodSince = seconds();
    if (!way) lose();
    later(isOneByOne ? 0 : AGAIN_MS);
  }
  function begin() {
    if (!watchers.size) return;
    asked = wanted();
    coming?.stop();
    coming = isOneByOne ? askAgainAndAgain() : listen();
  }
  /** Before the server ends the answer. And whoever asks for one after the other sees whether the pieces come by now. */
  function renew() {
    coming?.stop();
    coming = listen();
  }
  function connect() {
    clearTimeout(timer);
    if (watchers.size) return begin();
    coming?.stop();
    way?.stop();
    coming = way = null;
    asked = '';
  }
  /** Another part of the page wants something, or does not any more. */
  function change() {
    clearTimeout(changing);
    changing = setTimeout(() => wanted() !== asked && connect(), TOGETHER_MS);
  }

  return (topic, see) => {
    if (!watchers.has(topic)) watchers.set(topic, new Set());
    else if (way) see(OPEN);
    watchers.get(topic).add(see);
    change();
    return () => {
      const seen = watchers.get(topic);
      if (!seen?.delete(see) || seen.size) return;
      watchers.delete(topic);
      change();
    };
  };
}
