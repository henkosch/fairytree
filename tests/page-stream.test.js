/* What comes to the page by itself comes in one answer, whatever parts of the page want of
 * it (web/app/data/page-stream.js). The server is made up here, and so is the clock; for real:
 * tree-pictures.real.js.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { openPageStream } from '../web/app/data/page-stream.js';
import { KINDS, messageOf } from '../web/shared/messages.js';

const settled = async () => {
  for (let i = 0; i < 20; i++) await null;
};
/** A server whose answers are written by the test. `asked` are the requests: { address, say(...messages), end(), isOver }.
 * `status()` is that of the next one, null for one that never comes: all connections of the browser are taken. */
function server(t) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  let time = 1000;
  t.mock.method(performance, 'now', () => time);
  const now = { asked: [], status: () => 200 };
  t.mock.method(globalThis, 'fetch', (address, { signal }) => {
    const pieces = [];
    let wake = () => {};
    const request = {
      address,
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
    watch: openPageStream({ of: path => path }),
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
const valueOf = message => ({ isLost: 'lost', isOpen: 'open' })[Object.keys(message)[0]] ?? message.bytes[0];
const valuesOf = seen => seen.map(valueOf);

test('pictures and sound come in one answer, and none pushes the other aside', async t => {
  const now = server(t);
  const seen = { pictures: [], sound: [] };
  const ends = ['pictures', 'sound'].map(topic => now.watch(topic, message => seen[topic].push(message)));
  await now.pass(50);
  assert.deepEqual(now.asked.map(({ address }) => address), ['stream?what=pictures,sound&fps=30']);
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
  now.watch('pictures', message => seen.push(message));
  await now.pass(50);
  now.asked[0].say(ALIVE, picture(1));
  await now.pass(20);
  const end = now.watch('sound', () => {});
  await now.pass(50);
  assert.equal(now.asked[1].address, 'stream?what=pictures,sound&fps=30');
  now.asked[0].say(picture(2));
  await now.pass(20);
  assert.equal(now.open().length, 2);
  now.asked[1].say(ALIVE, picture(3));
  await now.pass(20);
  assert.deepEqual([now.open().length, now.asked[0].isOver, valuesOf(seen)], [1, true, [1, 2, 3]]);
  // A second one for the same needs nothing new, and hears that there is a connection.
  const late = [];
  const endOther = now.watch('sound', message => late.push(message));
  await now.pass(50);
  assert.deepEqual([now.asked.length, valuesOf(late)], [2, ['open']]);
  end();
  await now.pass(50);
  assert.equal(now.asked.length, 2);
  endOther();
  await now.pass(50);
  assert.equal(now.asked[2].address, 'stream?what=pictures&fps=30');
});

test('before the server ends an answer the page has the next one, and nobody notices', async t => {
  const now = server(t);
  const seen = [];
  now.watch('sound', message => seen.push(message));
  await now.pass(50);
  for (let i = 0; i < 100; i++) {
    for (const one of now.open()) one.say(ALIVE);
    await now.pass(1000);
  }
  assert.equal(now.asked.length, 3);
  assert.equal(now.open().length, 1);
  assert.deepEqual(valuesOf(seen), []);
});

test('whoever is refused hears that there is no connection, and it is tried again quietly', async t => {
  const now = server(t);
  now.status = () => 429;
  const seen = [];
  now.watch('sound', message => seen.push(message));
  await now.pass(100);
  assert.deepEqual(valuesOf(seen), ['lost']);
  now.status = () => 200;
  await now.pass(1200);
  now.asked.at(-1).say(ALIVE, sound(7));
  await now.pass(20);
  assert.equal(valuesOf(seen).at(-1), 7);
});

test('so does whoever gets no connection at all, for other tabs have them all', async t => {
  const now = server(t);
  now.status = () => null;
  const seen = [];
  now.watch('sound', message => seen.push(message));
  await now.pass(4200);
  assert.deepEqual(valuesOf(seen), ['lost']);
  assert.ok(now.open().length <= 1);
});

/** The server goes on for so long; `delay_s(address)` is how old the messages are that come of that request. */
async function goOn(now, seconds, delay_s = () => 0) {
  for (let i = 0; i < seconds * 2; i++) {
    for (const one of now.open()) one.say({ ...ALIVE, made_s: performance.now() / 1000 - delay_s(one.address) });
    await now.pass(500);
  }
}

test('a hiccup when an answer is renewed does not end the pieces for good', async t => {
  const now = server(t);
  now.watch('sound', () => {});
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
  assert.deepEqual(now.asked.filter(({ address }) => address.includes('one')), []);
  assert.equal(now.open().length, 1);
});

test('whoever asks for one after the other sees now and then whether the pieces come by now', async t => {
  const now = server(t);
  const isSingle = ({ address }) => address.endsWith('&one');
  const real = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', (address, how) => {
    if (!address.endsWith('&one')) return real(address, how);
    now.asked.push({ address, isOver: true });
    const bytes = Buffer.concat([ALIVE, sound(1)].map(one => messageOf({ made_s: 0, ...one })));
    return Promise.resolve({ status: 200, ok: true, arrayBuffer: async () => Uint8Array.from(bytes).buffer });
  });
  const seen = [];
  now.watch('sound', message => seen.push(message));
  await now.pass(6000);
  assert.ok(now.asked.filter(isSingle).length > 1);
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
  now.watch('pictures', () => {});
  await now.pass(50);
  let more = 0;
  await goOn(now, 4, () => (more += 0.4));
  assert.match(now.asked.at(-1).address, /fps=(15|8)$/);
  await goOn(now, 200);
  assert.match(now.asked.at(-1).address, /fps=30$/);
  assert.equal(now.open().length, 1);
});
