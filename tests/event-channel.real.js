/* The event channel over real connections, and what a home does to them: cut, silent, without Wi-Fi, a server that is
 * started again, a proxy that keeps everything back. Both ends are the real ones, and between them is a relay that does
 * the harm. In every case the page has the newest state in the end and never goes back to an older one, and it is
 * measured for how long it heard nothing. And the server never takes a page for gone that comes back so soon. Everything else about the page's end, on a made-up clock: event-channel.test.js.
 *
 * All of it at once, for it is mostly waiting: about a minute.
 */
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import { json } from 'node:stream/consumers';
import test from 'node:test';
import { openEventChannel as openPage } from '../frontend/data/event-channel.js';
import { eventTopics } from '../frontend/data/event-topics.js';
import { openEventChannel, openTopic } from '../server/lib/event-channel.js';
import { KINDS, jsonBytes, messageOf } from '../shared/event-messages.js';
import { now } from '../shared/node/clock.js';
import { eventually, pause } from './help/wait.js';

const AT = '127.0.0.1';
const NEWS_MS = 250;                     // so often there is something new to say

/** The server's end: a number that grows, and an address at which one hears it. */
async function openServer() {
  let number = 0, server, channel, unlisten;
  const gone = [], said = [];        // who was taken for gone, and when a page said that it is there
  const newest = () => messageOf({ kind: KINDS.lightShow, made_s: now(), bytes: jsonBytes(number) });
  const topic = openTopic({ newest });
  const growing = setInterval(() => {
    number++;
    topic.offer(newest());
  }, NEWS_MS);
  async function start(port = 0) {
    channel = openEventChannel();
    unlisten = channel.presence.listen(who => gone.push(who));
    server = http.createServer(async (req, res) => {
      const { url } = req;
      if (url === '/stream/here') {
        channel.presence.hear((await json(req)).who);
        said.push(now());
        res.end(JSON.stringify({ received_s: now(), sent_s: now() }));
        return;
      }
      const isOne = url.endsWith('&one'), who = new URL(url, 'http://home').searchParams.get('who');
      const answer = channel.watch({ topics: [topic], isOne, who });
      res.writeHead(200, { 'Content-Type': 'application/octet-stream' });
      if (isOne) res.end(answer);
      else answer.begin(res);
    });
    await new Promise(done => server.listen(port, AT, done));
  }
  function stop() {
    unlisten();
    channel.closeAll();
    server.closeAllConnections();
    server.close();
  }
  await start();
  const { port } = server.address();
  return {
    port,
    viewers: () => channel.count(),
    number: () => number,
    gone,
    /** For how long no page has said so. */
    silent_s: () => now() - said.at(-1),
    /** Nothing new from now on. */
    rest: () => clearInterval(growing),
    stop,
    startAgain: () => start(port),
  };
}

/** Between the two: hands every byte on, until somebody does it harm. */
async function openRelay(to) {
  const pairs = new Set();               // { page, server, isDead }
  const relay = { isGone: false, holdsBack: false, tellsNobody: false };
  const listening = net.createServer(page => {
    page.on('error', () => {});
    // The Wi-Fi is gone: nobody answers, and nobody says so.
    if (relay.isGone) return;
    const pair = { page, server: net.connect(to, AT), isDead: false }, kept = [];
    pairs.add(pair);
    const { server } = pair;
    let isWhole = !relay.holdsBack;
    page.on('data', bytes => {
      if (String(bytes).includes('&one')) isWhole = true;
      if (!pair.isDead) server.write(bytes);
    });
    server.on('data', bytes => {
      if (pair.isDead) return;
      if (isWhole) page.write(bytes);
      else kept.push(bytes);
    });
    server.on('error', () => page.destroy());
    server.on('close', () => {
      pairs.delete(pair);
      if (!pair.isDead) page.end(Buffer.concat(kept));
    });
    // Out of the Wi-Fi a phone can end a connection as it likes: the server does not hear of it.
    page.on('close', () => relay.tellsNobody || server.destroy());
  });
  await new Promise(done => listening.listen(0, AT, done));
  return Object.assign(relay, {
    port: listening.address().port,
    cut() {
      for (const { page, server } of pairs) {
        page.resetAndDestroy();
        server.destroy();
      }
    },
    /** Nothing gets through any more, and nobody is told. */
    silence() {
      for (const pair of pairs) pair.isDead = true;
    },
    close() {
      for (const { page, server } of pairs) for (const socket of [page, server]) socket.destroy();
      listening.close();
    },
  });
}

/** What happens on the way, so many seconds in all, and for how long the page may hear nothing then. Those are a good
 * deal more than what was measured, for a busy computer; what it takes by design stands beside them. */
const CASES = [
  { name: 'nothing, and the answer is renewed', lasts_s: 62, silent_s: 2 },
  {
    name: 'it is cut again and again',
    lasts_s: 30,
    silent_s: 3,                         // the next try comes after 1 s
    async harm(relay) {
      for (const after_s of [3, 4, 7, 5, 3]) {
        await pause(1000 * after_s);
        relay.cut();
      }
    },
  },
  {
    name: 'it goes silent, and nobody says so',
    lasts_s: 25,
    silent_s: 16,                        // 12 s without a word are too many, and 1 s until the next try
    async harm(relay) {
      await pause(5000);
      relay.silence();
    },
  },
  {
    name: 'the Wi-Fi is gone for a quarter of a minute',
    lasts_s: 35,
    silent_s: 23,                        // a try that began without it is given up after 4 s
    async harm(relay) {
      await pause(5000);
      relay.isGone = true;
      relay.silence();
      await pause(15000);
      relay.isGone = false;
    },
  },
  {
    name: 'the server is started again, and is away for 5 s',
    lasts_s: 20,
    silent_s: 8,
    async harm(relay, server) {
      await pause(5000);
      server.stop();
      await pause(5000);
      await server.startAgain();
    },
  },
  {
    name: 'a proxy keeps the pieces back, and after a while does not any more',
    lasts_s: 60,
    silent_s: 6,                         // for 4 s it waits for them, and then asks for one after the other
    begin: relay => (relay.holdsBack = true),
    async harm(relay) {
      await pause(20000);
      relay.holdsBack = false;
    },
    /** It has noticed: one answer goes on and on now, and nobody asks any more. */
    after: server => assert.equal(server.viewers(), 1),
  },
];

async function tryIt(t, { name, lasts_s, silent_s, begin = () => {}, harm = () => {}, after = () => {} }) {
  const server = await openServer(), relay = await openRelay(server.port);
  t.after(() => {
    server.rest();
    server.stop();
    relay.close();
  });
  begin(relay);
  const heard = [];
  let heardAt = performance.now(), longest_ms = 0;
  function noteSilence() {
    longest_ms = Math.max(longest_ms, performance.now() - heardAt);
    heardAt = performance.now();
  }
  const { subscribe, sayWho } = openPage({ of: path => `http://${AT}:${relay.port}/${path}` });
  const page = eventTopics(subscribe);
  sayWho();
  const end = page.watchLightShow(number => {
    noteSilence();
    heard.push(number);
  });
  t.after(end);
  await Promise.all([harm(relay, server), pause(1000 * lasts_s)]);
  server.rest();
  await eventually('the newest state is there', () => heard.at(-1) === server.number(), 5000);
  noteSilence();
  console.log(`${name}: ${heard.length} heard of ${server.number()}, nothing for ${(longest_ms / 1000).toFixed(1)} s at most`);
  assert.ok(longest_ms < 1000 * silent_s, `it heard nothing for ${longest_ms} ms`);
  assert.ok(heard.every((number, i) => i === 0 || number >= heard[i - 1]), 'nothing goes back');
  assert.deepEqual(server.gone, [], 'nobody takes it for gone');
  assert.ok(server.silent_s() < 12, `nothing was heard of it for ${server.silent_s()} s`);
  after(server);
  end();
  await eventually('the server knows that nobody listens any more', () => server.viewers() === 0, 5000);
}

async function leaveForGood(t) {
  const server = await openServer(), relay = await openRelay(server.port);
  t.after(() => {
    server.rest();
    server.stop();
    relay.close();
  });
  const { subscribe, sayWho } = openPage({ of: path => `http://${AT}:${relay.port}/${path}` });
  t.after(subscribe('light_show', () => {}));
  sayWho();
  await pause(5000);
  Object.assign(relay, { isGone: true, tellsNobody: true });
  relay.silence();
  const leftAt = performance.now();
  await eventually('it is gone', () => server.gone.length, 40000);
  const after_s = (performance.now() - leftAt) / 1000;
  console.log(`a phone that has left is noticed after ${after_s.toFixed(1)} s`);
  assert.ok(after_s > 25 && after_s < 34, `after ${after_s} s`);
  assert.equal(server.viewers(), 0, 'nothing is sent to it any more');
}

test('whatever happens on the way, the page hears again soon, and what is new', { concurrency: true, timeout: 120000 }, async t => {
  await Promise.all([
    ...CASES.map(one => t.test(one.name, inner => tryIt(inner, one))),
    t.test('a phone leaves the Wi-Fi and nobody says so: the server finds out', leaveForGood),
  ]);
});