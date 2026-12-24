/* Another light program plays on the real tree: the whole server, two pretended
 * strings of different kinds, and a sender that keeps to the specification.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { openSender } from './help/ddp-sender.js';
import { FakeTwinkly } from './help/fake-twinkly.js';
import { freePorts } from './help/fake-govee.js';
import { made } from './help/made-up-tree.js';
import { DATA, kept, start, stop } from './help/run-server.js';
import { eventually, pause } from './help/wait.js';
import { now, until as clockUntil } from '../shared/node/clock.js';

// Two kinds of lights, so together they need more than one packet.
const LEDS = [200, 400];
const [port, secondPort] = await freePorts();
const lamp = made(1);
const twinklyPorts = process.env.TWINKLY_PORTS.split(',').map(Number);
const star = new FakeTwinkly({ mac: 'XX:XX:XX:00:00:06', address: '127.0.0.6', ports: twinklyPorts, leds: LEDS[1] });
let home;
let program;
before(async () => {
  await Promise.all([lamp.power(), star.power()]);
  fs.mkdirSync(DATA, { recursive: true });
  const strings = [
    // As they are told, without the correction for these LEDs, so every colour can be compared.
    { driver: 'govee', address: lamp.address, id: lamp.id, leds: LEDS[0], raw: true },
    { driver: 'twinkly', address: star.address, id: star.mac, leds: LEDS[1], raw: true },
  ];
  fs.writeFileSync(path.join(DATA, 'strings.json'), JSON.stringify(strings));
  home = await start();
  await home.playing();
  await eventually('the pictures arrive', () => star.pictures.length > 5);
  program = await openSender(port);
});
after(async () => {
  program.close();
  await Promise.all([lamp.power(false), star.power(false)]);
});
/** What both strings show now, as one list: string after string. */
const shown = () => [...lamp.frames.at(-1).rgb, ...star.pictures.at(-1).bytes];
const COUNT = 3 * (LEDS[0] + LEDS[1]);
const grey = v => new Uint8Array(COUNT).fill(v);
const isGrey = v => shown().every(value => value === v);
const received = async () => (await home.state()).received;
const isShown = async () => (await received()).shown;
/** Sends a picture again and again until it is on the lights: on the way there it blends in. */
async function until(what, picture, isThere) {
  await eventually(what, async () => {
    await program.picture(picture);
    await pause(30);
    return isThere();
  });
}

test('it is off until somebody switches it on, and that is kept', { timeout: 120000 }, async () => {
  assert.deepEqual(
    [(await received()).on, (await received()).port, (await received()).leds],
    [false, 4048, LEDS[0] + LEDS[1]],
  );
  for (const wrong of [{ on: 'yes' }, { port: 80 }, { port: '4048' }, { port: 70000 }]) {
    assert.equal((await home.post('received', wrong)).status, 400);
  }
  await home.post('received', { port });
  await program.picture(grey(9));
  await pause(300);
  assert.equal((await received()).from, null);
  await home.post('received', { on: true });
  assert.deepEqual(kept('settings').receive, { on: true, port });
});

test('every LED shows its colour, string after string', { timeout: 120000 }, async () => {
  const picture = Uint8Array.from({ length: COUNT }, (_, i) => (i * 7 + (i >> 8)) % 256);
  await until('it is there', picture, () => Buffer.from(shown()).equals(Buffer.from(picture)));
  assert.deepEqual(shown(), [...picture]);
  // The next one at once and as it is, no mixture.
  const next = picture.map(v => 255 - v);
  lamp.frames.length = star.pictures.length = 0;
  await program.picture(next);
  await eventually('both have the next', () => lamp.frames.length > 1 && star.pictures.length > 1);
  for (const { rgb } of lamp.frames) assert.ok([picture, next].some(one => Buffer.from(rgb).equals(one.subarray(0, 600))));
  assert.deepEqual(shown(), [...next]);
  assert.deepEqual([...lamp.faults, ...star.faults], []);
  const { from, sent } = await received();
  assert.deepEqual([from, sent], ['127.0.0.1', { first: 0, leds: 600 }]);
});

test('from the packet to the lights it takes less than 50 ms', { timeout: 120000 }, async () => {
  await until('it plays', grey(10), () => isGrey(10));
  for (const fps of [30, 60]) {
    const began = [];
    lamp.frames.length = star.pictures.length = 0;
    const from = now();
    for (let n = 0; n < 4 * fps; n++) {
      await clockUntil(from + n / fps);
      began[n] = performance.now();
      program.picture(grey(n));
    }
    await pause(200);
    for (const [name, pictures] of [
      ['Govee', lamp.frames.map(({ at, rgb }) => ({ at, value: rgb[0] }))],
      ['Twinkly', star.pictures.map(({ at, bytes }) => ({ at, value: bytes[0] }))],
    ]) {
      // When each of them was seen for the first time.
      const seen = new Map();
      for (const { at, value } of pictures) if (!seen.has(value)) seen.set(value, at);
      const took = [...seen].filter(([n, at]) => began[n] <= at).map(([n, at]) => at - began[n]);
      took.sort((a, b) => a - b);
      const part = share => took[Math.floor(share * (took.length - 1))].toFixed(1);
      console.log(`${fps}/s, ${name}: ${took.length} pictures, half within ${part(0.5)} ms, 95% within ${part(0.95)} ms`);
      assert.ok(part(0.5) < 50, `${name}: ${part(0.5)} ms`);
    }
  }
});

test('the brightness holds for them, too', { timeout: 120000 }, async () => {
  // Raw strings get everything as it is, so they are no raw ones any more.
  const strings = kept('strings').map(({ raw, ...string }) => string);
  const { revision } = await home.get('setup');
  await home.post('setup', { revision, strings });
  await until('it plays again', grey(200), () => star.pictures.at(-1)?.bytes[0] === 200);
  await home.post('lights', { brightness: 30 });
  await until('it is darker', grey(200), () => star.pictures.at(-1).bytes[0] < 90);
  assert.ok(star.pictures.at(-1).bytes[0] > 20);
  await home.post('lights', { brightness: 100 });
  await until('bright', grey(200), () => star.pictures.at(-1).bytes[0] === 200);
});

test('a chosen show is seen, and the pictures come back when somebody wants that', { timeout: 120000 }, async () => {
  await home.post('show', { id: 'candles' });
  await until('the show', grey(200), async () => !(await isShown()));
  assert.equal((await received()).why, 'chosen');
  await pause(1600);
  await until('all of it', grey(200), () => new Set(star.pictures.at(-1).bytes).size > 10);
  await home.post('received', { resume: true });
  await until('the pictures', grey(200), () => star.pictures.at(-1).bytes.every(v => v === 200));
  await home.post('lights', { on: false });
  await until('dark', grey(200), () => star.pictures.at(-1).bytes.every(v => v === 0));
  assert.equal((await received()).why, 'lights');
  await home.post('lights', { on: true });
  await until('and again', grey(200), () => star.pictures.at(-1).bytes.every(v => v === 200));
});

test('garbage and a flood do no harm', { timeout: 120000 }, async () => {
  for (let i = 0; i < 500; i++) await program.send(Buffer.from(Array.from({ length: i % 40 }, () => (i * 97) % 256)));
  await until('the pictures go on', grey(120), () => star.pictures.at(-1).bytes.every(v => v === 120));
  for (let i = 0; i < 20000; i++) program.send(Buffer.alloc(1450, 0x41));
  await eventually('it is noticed', async () => (await received()).trouble === 'flood', 5000);
  assert.ok((await home.state()).strings.every(string => string.ok));
  await until('after a moment they are back', grey(90), () => star.pictures.at(-1).bytes.every(v => v === 90));
  assert.equal((await received()).trouble, null);
});

test('when they stop, the show comes back softly, and after a restart it listens again', { timeout: 120000 }, async () => {
  await home.post('show', { id: 'candles' });
  await home.post('received', { resume: true });
  await until('they play', grey(250), () => star.pictures.at(-1).bytes.every(v => v === 250));
  star.pictures.length = 0;
  await eventually('they are gone', async () => (await received()).from === null, 8000);
  await pause(2000);
  const values = star.pictures.map(({ bytes }) => bytes.at(-1));
  const jumps = values.map((v, i) => (i ? Math.abs(v - values[i - 1]) : 0));
  assert.ok(Math.max(...jumps) < 60, `softly: ${values.join(' ')}`);
  assert.ok(values.at(-1) < 250);

  await stop(home.server);
  home = await start();
  await home.playing();
  await until('they play again', grey(250), () => star.pictures.at(-1).bytes.every(v => v === 250));
});

test('each tree has a port of its own, and a port that is taken is told', { timeout: 120000 }, async () => {
  const { saved } = await home.post('tree', { name: 'Two' });
  const second = async () => (await home.state(saved)).received;
  assert.deepEqual([(await second()).on, (await second()).port], [false, 4049]);
  await home.post('received', { on: true, port }, saved);
  await eventually('it is taken', async () => (await second()).trouble === 'port taken');
  await home.post('received', { port: secondPort }, saved);
  await eventually('that one is free', async () => (await second()).trouble === null);
  const other = await openSender(secondPort);
  await other.picture(grey(3));
  await eventually('it hears', async () => (await second()).from === '127.0.0.1');
  other.close();
  assert.equal(kept(`trees/${saved}/tree`).receive.port, secondPort);
});
