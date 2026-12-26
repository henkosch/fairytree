/* The page's end of the event channel (frontend/data/event-channel.js): one answer for whatever parts of the page want
 * something, and what becomes of it on a bad way. The server is made up here, and so is the clock. With real connections
 * that fail: event-channel.real.js. The other end: event-channel-server.test.js.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { openEventChannel } from '../frontend/data/event-channel.js';
import { eventTopics } from '../frontend/data/event-topics.js';
import { KINDS, jsonBytes, messageOf } from '../shared/event-messages.js';

const settled = async () => {
  for (let i = 0; i < 20; i++) await null;
};
/** What a request asks for: { topics, who, fps, isOne }, null being what it does not say. */
function questionIn(address) {
  const { pathname, searchParams: asked } = new URL(address, 'http://home');
  assert.equal(pathname, '/stream');
  const fps = asked.get('fps');
  return { topics: asked.get('what').split(','), who: asked.get('who'), fps: fps && Number(fps), isOne: asked.has('one') };
}
/** A server whose answers are written by the test. `asked` are the requests, as in questionIn(), and { say(...messages),
 * end(), isOver }.
 * `status()` is that of the next one, null for one that never comes: all connections of the browser are taken. `said` is
 * what the page has said of itself; on the clock of this server it is a hundred seconds later. */
function server(t) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  let time = 1000;
  t.mock.method(performance, 'now', () => time);
  const now = { asked: [], said: [], status: () => 200 };
  const channel = openEventChannel({ of: path => path });
  t.mock.method(globalThis, 'fetch', (address, { signal, body }) => {
    if (address === 'stream/here') {
      now.said.push({ at_s: time / 1000, ...JSON.parse(body) });
      return Promise.resolve(Response.json({ received_s: time / 1000 + 100, sent_s: time / 1000 + 100 }));
    }
    const pieces = [];
    let wake = () => {};
    const request = {
      ...questionIn(address),
      get isOver() {
        return signal.aborted;
      },
      say(...messages) {
        pieces.push(Buffer.concat(messages.map(one => messageOf({ made_s: time / 1000, ...one }))));
        wake();
      },
      end() {
        pieces.push(null);
        wake();
      },
    };
    now.asked.push(request);
    const aborted = new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted'))));
    aborted.catch(() => {});
    const status = now.status();
    if (status === null) return aborted;
    async function read() {
      while (!pieces.length) await Promise.race([aborted, new Promise(done => (wake = done))]);
      const value = pieces.shift();
      return { done: value === null, value };
    }
    return Promise.resolve({ status, ok: status === 200, body: { getReader: () => ({ read }) } });
  });
  return Object.assign(now, {
    ...channel,
    open: () => now.asked.filter(one => !one.isOver),
    async pass(ms) {
      for (let i = 0; i < ms; i += 10) {
        time += 10;
        t.mock.timers.tick(10);
        await settled();
      }
    },
  });
}
const ALIVE = { kind: KINDS.alive };
const picture = value => ({ kind: KINDS.picture, bytes: Uint8Array.of(value) });
const sound = value => ({ kind: KINDS.sound, bytes: Uint8Array.of(value) });
const valuesOf = seen => seen.map(message => message.bytes[0]);

test('pictures and sound come in one answer, and none pushes the other aside', async t => {
  const now = server(t);
  const seen = { pictures: [], sound: [] };
  const ends = ['pictures', 'sound'].map(topic => now.subscribe(topic, message => seen[topic].push(message)));
  await now.pass(50);
  assert.deepEqual(now.asked.map(({ topics, fps }) => [topics, fps]), [[['pictures', 'sound'], 30]]);
  for (let i = 0; i < 10; i++) {
    now.asked[0].say(ALIVE, picture(i), sound(i));
    await now.pass(30);
  }
  assert.deepEqual([valuesOf(seen.pictures), valuesOf(seen.sound)], [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]]);
  for (const end of ends) end();
  await now.pass(50);
  assert.equal(now.open().length, 0);
});

test('who wants something more gets it, and the answer before goes on until the next one is there', async t => {
  const now = server(t);
  const seen = [];
  now.subscribe('pictures', message => seen.push(message));
  await now.pass(50);
  now.asked[0].say(ALIVE, picture(1));
  await now.pass(20);
  const heard = [];
  const end = now.subscribe('sound', () => {}, isOpen => heard.push(isOpen));
  await now.pass(50);
  assert.deepEqual(now.asked[1].topics, ['pictures', 'sound']);
  now.asked[0].say(picture(2));
  await now.pass(20);
  assert.deepEqual([now.open().length, heard], [2, []]);
  now.asked[1].say(ALIVE, picture(3));
  await now.pass(20);
  assert.deepEqual([now.open().length, now.asked[0].isOver, valuesOf(seen)], [1, true, [1, 2, 3]]);
  assert.deepEqual(heard, [true]);
  // A second one for the same needs nothing new, and hears that there is a connection.
  const late = [];
  const endOther = now.subscribe('sound', () => {}, isOpen => late.push(isOpen));
  await now.pass(50);
  assert.deepEqual([now.asked.length, late], [2, [true]]);
  end();
  await now.pass(50);
  assert.equal(now.asked.length, 2);
  endOther();
  await now.pass(50);
  assert.deepEqual(now.asked[2].topics, ['pictures']);
});

test('whoever comes later hears at once how things are, and asks for nothing', async t => {
  const now = server(t);
  const news = [], late = [];
  now.subscribe('light_show', () => {});
  now.subscribe('sound', () => {});
  await now.pass(50);
  now.asked[0].say(ALIVE, { kind: KINDS.lightShow, bytes: Uint8Array.of(1) }, { kind: KINDS.lightShow, bytes: Uint8Array.of(2) });
  await now.pass(3000);
  now.subscribe('light_show', message => late.push(message), isOpen => news.push(isOpen));
  assert.deepEqual([valuesOf(late), news], [[2], [true]]);
  assert.ok(Math.abs(late[0].made_s - performance.now() / 1000) < 0.02, 'as if it was said now: by that some set their clocks');
  now.subscribe('sound', () => assert.fail('nothing was said of it'), isOpen => news.push(isOpen));
  assert.deepEqual(news, [true, true]);
  await now.pass(1000);
  assert.equal(now.asked.length, 1);
});

test('a panel that closes and opens again in the same moment, as for another language, still hears how things are', async t => {
  const now = server(t);
  const seen = [], news = [];
  const open = () => now.subscribe('light_show', message => seen.push(message), isOpen => news.push(isOpen));
  const close = open();
  await now.pass(50);
  now.asked[0].say(ALIVE, { kind: KINDS.lightShow, bytes: Uint8Array.of(1) });
  await now.pass(1000);
  close();
  const closeAgain = open();
  assert.deepEqual([valuesOf(seen), news], [[1, 1], [true, true]]);
  await now.pass(1000);
  assert.equal(now.asked.length, 1);
  // After a while without anybody the page asks anew.
  closeAgain();
  await now.pass(1000);
  open();
  assert.equal(seen.length, 2, 'what was said before is old');
  await now.pass(50);
  now.asked[1].say(ALIVE, { kind: KINDS.lightShow, bytes: Uint8Array.of(3) });
  await now.pass(20);
  assert.deepEqual(valuesOf(seen), [1, 1, 3]);
});

test('without a connection nobody knows how things are, and nobody is told what was before', async t => {
  const now = server(t);
  now.subscribe('light_show', () => {});
  await now.pass(50);
  now.asked[0].say(ALIVE, { kind: KINDS.lightShow, bytes: Uint8Array.of(1) });
  await now.pass(20);
  now.status = () => 429;
  now.asked[0].end();
  await now.pass(50);
  const seen = [], news = [];
  now.subscribe('light_show', message => seen.push(message), isOpen => news.push(isOpen));
  await now.pass(1500);
  assert.deepEqual([seen, news], [[], [false]]);
  // And when there is one again, not before the server has said it anew.
  now.status = () => 200;
  await now.pass(1000);
  now.asked.at(-1).say(ALIVE);
  await now.pass(20);
  now.subscribe('light_show', message => seen.push(message));
  assert.deepEqual([seen, news], [[], [false, true]]);
  now.asked.at(-1).say({ kind: KINDS.lightShow, bytes: Uint8Array.of(2) });
  await now.pass(20);
  assert.deepEqual(valuesOf(seen), [2, 2]);
});

test('before the server ends an answer the page has the next one, and nobody notices', async t => {
  const now = server(t);
  const seen = [];
  now.subscribe('sound', message => seen.push(message), isOpen => seen.push(isOpen));
  await now.pass(50);
  for (let i = 0; i < 100; i++) {
    for (const one of now.open()) one.say(ALIVE);
    await now.pass(1000);
  }
  assert.equal(now.asked.length, 3);
  assert.equal(now.open().length, 1);
  assert.deepEqual(seen, [true]);
});

test('whoever is refused hears that there is no connection, and it is tried again quietly', async t => {
  const now = server(t);
  now.status = () => 429;
  const seen = [];
  now.subscribe('sound', ({ bytes }) => seen.push(bytes[0]), isOpen => seen.push(isOpen));
  await now.pass(5000);
  assert.deepEqual([now.asked.length, seen], [5, [false]]);
  now.status = () => 200;
  await now.pass(1200);
  now.asked.at(-1).say(ALIVE, sound(7));
  await now.pass(20);
  assert.deepEqual(seen, [false, true, 7]);
});

test('so does whoever gets no connection at all, for other tabs have them all', async t => {
  const now = server(t);
  now.status = () => null;
  const seen = [];
  now.subscribe('sound', () => {}, isOpen => seen.push(isOpen));
  await now.pass(4200);
  assert.deepEqual(seen, [false]);
  assert.ok(now.open().length <= 1);
});

const MINUTE_MS = 60000;
test('in a page that nobody looks at timers come once a minute, and still it hears everything', async t => {
  const now = server(t);
  const seen = [];
  now.subscribe('light_show', () => seen.push(performance.now()), isOpen => assert.ok(isOpen));
  await now.pass(50);
  now.asked[0].say(ALIVE);
  await now.pass(950);
  // Never early, but as late as the next full minute.
  const { setTimeout: soon } = globalThis;
  globalThis.setTimeout = (act, ms) => soon(act, MINUTE_MS * Math.ceil((performance.now() + ms) / MINUTE_MS) - performance.now());
  t.after(() => (globalThis.setTimeout = soon));
  const began = new Map();
  for (let s = 0; s < 300; s++) {
    for (const one of now.open()) {
      if (!began.has(one)) began.set(one, s);
      // As the server does it: something at the beginning, then every four seconds, and after a minute the end.
      const age = s - began.get(one);
      if (age >= 56) one.end();
      else if (age % 4 === 0) one.say(ALIVE, { kind: KINDS.lightShow, bytes: Uint8Array.of(s) });
    }
    await now.pass(1000);
  }
  const gaps = seen.slice(1).map((at, i) => at - seen[i]);
  assert.ok(seen.length > 70, `${seen.length}`);
  assert.ok(Math.max(...gaps) <= 5000, `nothing for ${Math.max(...gaps)} ms`);
  assert.ok(now.asked.length <= 9, `${now.asked.length} answers in five minutes`);
});

test('if the next answer fails to begin, the one before goes on, and it is tried again in time', async t => {
  const now = server(t);
  const seen = [];
  now.subscribe('sound', () => {}, isOpen => seen.push(isOpen));
  await now.pass(50);
  await goOn(now, 39);
  now.status = () => 429;
  await goOn(now, 6);
  const tries = now.asked.length - 1;
  assert.ok(tries >= 3 && tries <= 6, `${tries} tries in five seconds`);
  now.status = () => 200;
  await goOn(now, 5);
  assert.deepEqual([now.open().length, now.asked[0].isOver, seen], [1, true, [true]]);
});

test('a mistake of one part of the page is no trouble of the connection, nor of another part', async t => {
  const now = server(t);
  t.mock.method(console, 'error', () => {});
  const seen = [];
  now.subscribe('sound', () => {
    throw new Error('a meter without a place');
  });
  now.subscribe('sound', message => seen.push(message));
  await now.pass(50);
  now.asked[0].say(ALIVE, sound(1));
  await now.pass(20);
  now.asked[0].say(sound(2));
  await now.pass(5000);
  assert.deepEqual([valuesOf(seen), now.asked.length, console.error.mock.callCount()], [[1, 2], 1, 2]);
});

test('each topic says to the page what it has to say, and the devices also when nothing can come', async t => {
  const now = server(t);
  const seen = { pictures: [], heard: [], sound: [], shows: [] };
  const topics = eventTopics(now.subscribe);
  const ends = [
    topics.watchPictures(what => seen.pictures.push(what)),
    topics.watchHeard(what => seen.heard.push(what)),
    topics.watchSound(what => seen.sound.push(what)),
    topics.watchLightShow((what, made_s) => seen.shows.push({ what, made_s })),
  ];
  await now.pass(50);
  const at = performance.now() / 1000;
  now.asked[0].say(ALIVE, picture(9), { kind: KINDS.end, bytes: new Uint8Array(Float32Array.of(0.5, 2).buffer) },
    { kind: KINDS.heard, bytes: jsonBytes([{ at: 1 }]) }, { kind: KINDS.sound, bytes: jsonBytes([{ id: 'one' }]) },
    { kind: KINDS.lightShow, bytes: jsonBytes({ show: null }) });
  await now.pass(50);
  assert.deepEqual(seen, {
    pictures: [{ bytes: Uint8Array.of(9) }, { rest_s: 0.5, fade_s: 2 }],
    heard: [{ pieces: [{ at: 1 }], made_s: at }],
    sound: [[], [{ id: 'one' }]],
    shows: [{ what: { show: null }, made_s: at }],
  });
  now.status = () => 500;
  now.asked[0].end();
  await now.pass(50);
  assert.equal(seen.sound.at(-1), null);
  for (const end of ends) end();
  await now.pass(5000);
  assert.deepEqual([now.asked.length, now.open().length], [1, 0]);
});

/** The server goes on for so long; `delay_s()` is how old the messages are. */
async function goOn(now, seconds, delay_s = () => 0) {
  for (let i = 0; i < seconds * 2; i++) {
    for (const one of now.open()) one.say({ ...ALIVE, made_s: performance.now() / 1000 - delay_s() });
    await now.pass(500);
  }
}

test('a hiccup when an answer is renewed does not end the pieces for good', async t => {
  const now = server(t);
  now.subscribe('sound', () => {});
  await now.pass(50);
  await goOn(now, 39);
  now.status = () => null;
  for (let i = 0; i < 6; i++) {
    now.asked[0].say(ALIVE);
    await now.pass(1000);
  }
  now.status = () => 200;
  now.asked[0].end();
  await goOn(now, 10);
  assert.ok(now.asked.length > 1);
  assert.ok(now.asked.every(({ isOne }) => !isOne));
  assert.equal(now.open().length, 1);
});

test('whoever asks for one after the other sees now and then whether the pieces come by now', async t => {
  const now = server(t);
  const real = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', (address, how) => {
    const question = questionIn(address);
    if (!question.isOne) return real(address, how);
    now.asked.push({ ...question, isOver: true });
    const bytes = Buffer.concat([ALIVE, sound(1)].map(one => messageOf({ made_s: 0, ...one })));
    return Promise.resolve({ status: 200, ok: true, arrayBuffer: async () => Uint8Array.from(bytes).buffer });
  });
  const seen = [];
  now.subscribe('sound', message => seen.push(message));
  await now.pass(6000);
  assert.ok(now.asked.filter(({ isOne }) => isOne).length > 1);
  assert.equal(valuesOf(seen).at(-1), 1);
  await now.pass(36000);
  await goOn(now, 3);
  const { length } = now.asked;
  await goOn(now, 10);
  assert.equal(now.asked.length, length, 'they come in pieces now, and nobody asks any more');
  assert.equal(now.open().length, 1);
});

test('after a slow time there are as many again, although every answer lasts less than a minute', async t => {
  const now = server(t);
  now.subscribe('pictures', () => {});
  await now.pass(50);
  let more = 0;
  await goOn(now, 4, () => (more += 0.4));
  assert.ok([15, 8].includes(now.asked.at(-1).fps));
  await goOn(now, 200);
  assert.equal(now.asked.at(-1).fps, 30);
  assert.equal(now.open().length, 1);
});

test('a page that says who it is answers what comes, without a timer, and hears what time it is there', async t => {
  const now = server(t);
  now.subscribe('pictures', () => {});
  await now.pass(50);
  now.asked[0].say(ALIVE);
  await now.pass(20);
  assert.deepEqual(now.said, [], 'nobody has asked');

  const times = [];
  const leave = now.sayWho(one => times.push(one));
  await now.pass(50);
  assert.deepEqual([now.asked[0].who, now.asked[1].who], [null, now.who]);
  now.asked[1].say(ALIVE);
  await now.pass(20);
  assert.deepEqual([now.said.length, now.said[0].who, now.open().length], [1, now.who, 1]);
  const [{ sent_s, received_s, answered_s, got_s }] = times;
  assert.deepEqual([received_s - sent_s, answered_s - got_s], [100, 100]);
  // Many pictures are no reason to say it more often.
  for (let i = 0; i < 80; i++) {
    now.asked[1].say(picture(i));
    await now.pass(50);
  }
  assert.equal(now.said.length, 2);
  // Who hears nothing says nothing.
  await now.pass(9000);
  assert.equal(now.said.length, 2);

  leave();
  assert.deepEqual([now.said.at(-1).who, now.said.at(-1).over], [now.who, true]);
  await now.pass(50);
  assert.deepEqual([now.asked.length, now.asked[2].who], [3, null]);
  now.asked.at(-1).say(ALIVE);
  await now.pass(20);
  assert.equal(now.said.length, 3);
});

test('it also says so where only single messages get through', async t => {
  const now = server(t);
  now.subscribe('sound', () => {});
  now.sayWho();
  await now.pass(6000);
  assert.deepEqual(now.asked.slice(0, 2).map(({ who, isOne }) => [who, isOne]), [[now.who, false], [now.who, true]]);
});

test('several parts of the page may need it to be known, and only the last one says goodbye', async t => {
  const now = server(t);
  now.subscribe('sound', () => {});
  const heard = [];
  const [endOne, endOther] = ['one', 'other'].map(name => now.sayWho(() => heard.push(name)));
  await now.pass(50);
  now.asked[0].say(ALIVE);
  await now.pass(20);
  assert.deepEqual([heard, now.said.length], [['one', 'other'], 1]);
  endOne();
  endOne();
  await now.pass(3000);
  now.asked[0].say(ALIVE);
  await now.pass(20);
  assert.deepEqual([heard, now.said.map(({ over = false }) => over), now.asked.length], [['one', 'other', 'other'], [false, false], 1]);
  endOther();
  assert.equal(now.said.at(-1).over, true);
});

test('whoever only wants to know what time it is there asks without saying who it is', async t => {
  const now = server(t);
  const { sent_s, received_s, answered_s, got_s } = await now.askTheTime();
  assert.deepEqual([received_s - sent_s, answered_s - got_s], [100, 100]);
  assert.deepEqual(now.said.map(({ who = null }) => who), [null]);
});
