/* The event channel: the one way by which something comes from the server to the page by itself.
 * Its other end is server/lib/event-channel.js. Here is only how it comes: what it says is the
 * matter of each topic (event-topics.js), and nobody else on the page knows that it is HTTP.
 *
 * Whatever the page wants comes in one answer that goes on and on, for a browser has only six
 * connections to a server, and other tabs need some of them. If the page wants something
 * else, or the answer gets old, it begins another one, and leaves the one before when that
 * is there.
 *
 * Where something on the way keeps the pieces back, the page asks for the newest messages
 * again and again instead, which gives fewer of them. And nothing piles up: if the way is too
 * slow for all of them, they come later and later. Then the page begins anew, with fewer a
 * second.
 *
 * A page may say who it is. Then the server knows whether it is still there (server/lib/presence.js), and nobody needs a
 * sign of life of their own.
 */
import { TOPICS, openMessages } from '../../shared/event-messages.js';
import { guarded } from './announcer.js';
import { post } from './ask.js';
import { signInAgain } from './sign-in-again.js';

const RATES = [30, 15, 8, 4]; // messages a second, on ever slower ways
const LATE_S = 0.7; // so much later than the quickest one is too late,
const LATE_FOR_S = 1.5; // if it stays so: after a moment without Wi-Fi they catch up
const FASTER_AFTER_S = 60; // so long the way was good, over several answers: perhaps it is so for more of them
const DRIFT = 0.0002; // two clocks never go quite alike
const FIRST_MS = 4000; // the first piece comes at once, or the pieces do not get through
const SILENT_MS = 12000; // the server says something every four seconds
const RENEWED_S = 40; // the server ends an answer after a minute, for it cannot know who is still there
const AGAIN_MS = 1000; // before the next try
const TOGETHER_MS = 30; // what is wanted by several parts at a time is asked for once
const ONE_BY_ONE_MS = 90; // between two questions,
const QUIET_S = 2; // or when nothing has changed for so long,
const QUIET_MS = 1000; // so much
const PATIENCE_MS = 5000; // for an answer with single messages
const HERE_S = 3; // not more often it says that it is still there; something to answer comes every four seconds at least

const seconds = () => performance.now() / 1000;

/** How many messages a second the way can take. `watch()` is for a new answer: it returns note(made_s), told of each
 * message in it, which says whether the next answer has to be 'slower' or may be 'faster', or null. */
function openPace() {
  let slowness = 0; // the place in RATES
  let goodSince = seconds(); // the pace was changed, or something was late
  const startOver = () => (goodSince = seconds());
  function change(by, word) {
    slowness = Math.min(RATES.length - 1, slowness + by);
    startOver();
    return word;
  }
  return {
    fps: () => RATES[slowness],
    startOver,
    watch() {
      let quickest = Infinity;
      let at = seconds();
      let lateSince = null;
      return made_s => {
        const now = seconds();
        quickest = Math.min(quickest + DRIFT * (now - at), now - made_s);
        at = now;
        if (now - made_s - quickest < LATE_S) {
          lateSince = null;
          return slowness > 0 && now - goodSince > FASTER_AFTER_S ? change(-1, 'faster') : null;
        }
        lateSince ??= now;
        startOver();
        return now - lateSince > LATE_FOR_S ? change(1, 'slower') : null;
      };
    },
  };
}

/** `of(path)` is the whole address of a request, with the tree in it.
 *
 * subscribe(topic, hear, follow)   `topic` is a name in TOPICS. hear(message) gets its messages, { kind, made_s, bytes }
 *                   (shared/event-messages.js): first how things are, then what is new, and nothing old after it.
 *                   follow(isOpen) hears whether anything can come at all, whenever that is another answer than before.
 *                   Returns what ends both
 * sayWho(who, note)   from now on the server knows that `who` is here, for as long as somebody subscribes to anything.
 *                   note({ sent_s, received_s, answered_s, got_s }) says every few seconds what time it was there, for
 *                   whoever needs that: the first and the last on the clock of this page. Returns what ends it: then the
 *                   server knows at once */
export function openEventChannel({ of }) {
  const subscribers = new Map(); // topic -> those who want it: { hear, follow, knows }, the last being what follow() was told
  // Each of the two is the AbortController of an answer that is read (listen), or of questions one by one (askAgainAndAgain).
  let way = null; // by which the messages come now
  let coming = null; // the next one, until something has come of it
  let renewAt = 0; // in seconds: then the next one is to be begun
  let isOneByOne = false;
  let comeInPieces = false; // they have, on this page: then they can
  let asked = ''; // what was wanted when it was asked last
  let timer = 0;
  let changing = 0;
  const pace = openPace();
  let me = null; // { who, note, said_s }, if the page says who it is, and when it has last said so

  /** What to ask for: the topics, and who asks. */
  function wanted() {
    if (!subscribers.size) return '';
    const topics = [...subscribers.keys()].sort().join();
    return `what=${topics}${me ? `&who=${encodeURIComponent(me.who)}` : ''}`;
  }
  /** A message without a topic belongs to the channel: all is well. */
  function tell(message) {
    const topic = Object.keys(TOPICS).find(name => TOPICS[name].includes(message.kind));
    for (const { hear } of subscribers.get(topic) ?? []) hear(message);
  }
  /** To those who do not know it yet. */
  function tellWhetherOpen(isOpen, ones = [...subscribers.values()].flatMap(all => [...all])) {
    for (const one of ones.filter(({ knows }) => knows !== isOpen)) {
      one.knows = isOpen;
      one.follow(isOpen);
    }
  }
  async function ask(path, signal) {
    const answer = await fetch(of(`stream?${asked}&${path}`), { signal });
    if (answer.status === 401) return signInAgain();
    if (!answer.ok) throw new Error(`${path}: ${answer.status}`);
    return answer;
  }

  // ---------------------------------------------------------------- as they come
  function listen() {
    const mine = new AbortController();
    const messagesIn = openMessages();
    const notePace = pace.watch();
    let patience = setTimeout(giveUp, FIRST_MS);
    mine.signal.addEventListener('abort', () => clearTimeout(patience));
    function giveUp() {
      // If they have come before, it is only a hiccup of the Wi-Fi.
      if (!comeInPieces) isOneByOne = true;
      fail(mine);
    }
    function take(message) {
      const next = notePace(message.made_s);
      if (next === 'slower') {
        // What has piled up in this one would only be in the way of the next.
        mine.abort();
        way = null;
      }
      if (next) begin();
      if (way === mine) tell(message);
    }
    async function read() {
      const reader = (await ask(`fps=${pace.fps()}`, mine.signal)).body.getReader();
      for (let piece = await reader.read(); !piece.done; piece = await reader.read()) {
        clearTimeout(patience);
        patience = setTimeout(giveUp, SILENT_MS);
        comeInPieces = true;
        isOneByOne = false;
        arrive(mine);
        for (const message of messagesIn(piece.value)) if (way === mine) take(message);
      }
    }
    read().catch(() => {}).then(() => fail(mine));
    return mine;
  }
  // ---------------------------------------------------------------- one after the other
  function askAgainAndAgain() {
    const mine = new AbortController();
    const said = new Map(); // by each kind of message, the last time
    let changedAt = 0;
    async function askOnce() {
      const patience = setTimeout(() => mine.abort(), PATIENCE_MS);
      const answer = await ask('one', mine.signal);
      const messages = openMessages()(new Uint8Array(await answer.arrayBuffer()));
      clearTimeout(patience);
      arrive(mine);
      for (const message of messages) {
        const says = message.bytes.join();
        if (says !== said.get(message.kind)) changedAt = seconds();
        said.set(message.kind, says);
        tell(message);
      }
    }
    async function run() {
      while (!mine.signal.aborted) {
        await askOnce();
        const isQuiet = seconds() - changedAt > QUIET_S;
        await new Promise(done => setTimeout(done, isQuiet ? QUIET_MS : ONE_BY_ONE_MS));
      }
    }
    run().catch(() => {
      // It was not the way that the pieces come: nobody answers at all.
      if (isInUse(mine)) isOneByOne = false;
      fail(mine);
    });
    return mine;
  }

  // ---------------------------------------------------------------- who is here
  /** In answer to what comes, not with a timer: see arrive(). And who hears nothing any more must not seem to be there. */
  async function sayHere() {
    const sent_s = seconds();
    if (!me || sent_s - me.said_s < HERE_S) return;
    const { who, note } = me;
    me.said_s = sent_s;
    try {
      const { body: { received_s, sent_s: answered_s } } = await post(of('stream/here'), { who });
      note({ sent_s, received_s, answered_s, got_s: seconds() });
    } catch (e) {
      /* there will be another one soon */
    }
  }
  /** Also when the page is just being closed. */
  function sayGoodbye() {
    const headers = { 'Content-Type': 'application/json' }, body = JSON.stringify({ who: me.who, over: true });
    fetch(of('stream/here'), { method: 'POST', headers, body, keepalive: true }).catch(() => {});
  }

  // ---------------------------------------------------------------- one or the other
  const isInUse = mine => way === mine || coming === mine;
  function begin(open = isOneByOne ? askAgainAndAgain : listen) {
    clearTimeout(timer);
    coming?.abort();
    asked = wanted();
    coming = open();
  }
  /** Something has come of `mine`, if only that all is well. */
  function arrive(mine) {
    if (coming === mine) {
      way?.abort();
      way = mine;
      coming = null;
      renewAt = seconds() + RENEWED_S;
      tellWhetherOpen(true);
    }
    // Before the server ends the answer; and whoever asks for one after the other sees whether the pieces come by now.
    // Not with a timer: in a page that nobody looks at, a browser may let it wait for a minute.
    if (way === mine && !coming && seconds() > renewAt) begin(listen);
    sayHere();
  }
  /** It is over with this one, or it never began. */
  function fail(mine) {
    if (!isInUse(mine)) return;
    mine.abort();
    if (way === mine) way = null;
    if (coming === mine) coming = null;
    if (coming) return;
    if (way) {
      renewAt = seconds() + (isOneByOne ? RENEWED_S : AGAIN_MS / 1000);
      return;
    }
    pace.startOver();
    tellWhetherOpen(false);
    timer = setTimeout(begin, isOneByOne ? 0 : AGAIN_MS);
  }
  function end() {
    clearTimeout(timer);
    coming?.abort();
    way?.abort();
    coming = way = null;
    asked = '';
  }
  /** Another part of the page wants something, or does not any more. */
  function change() {
    clearTimeout(changing);
    changing = setTimeout(() => {
      if (!subscribers.size) end();
      else if (wanted() !== asked) begin();
    }, TOGETHER_MS);
  }

  return {
    subscribe(topic, hear, follow = () => {}) {
      // A mistake in there does not end the connection for all the others.
      const mine = { hear: guarded(hear), follow: guarded(follow), knows: null };
      if (!subscribers.has(topic)) subscribers.set(topic, new Set());
      else if (way) tellWhetherOpen(true, [mine]);
      subscribers.get(topic).add(mine);
      change();
      return () => {
        const others = subscribers.get(topic);
        if (!others?.delete(mine) || others.size) return;
        subscribers.delete(topic);
        change();
      };
    },
    sayWho(who, note = () => {}) {
      me = { who, note: guarded(note), said_s: -Infinity };
      globalThis.addEventListener?.('pagehide', sayGoodbye);
      change();
      return () => {
        sayGoodbye();
        globalThis.removeEventListener?.('pagehide', sayGoodbye);
        me = null;
        change();
      };
    },
  };
}
