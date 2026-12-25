import assert from 'node:assert/strict';
import dgram from 'node:dgram';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import { contract } from './help/driver-contract.js';
import { FakeGovee, freePorts } from './help/fake-govee.js';
import { FakeTwinkly } from './help/fake-twinkly.js';
import { eventually } from './help/wait.js';
import { findDrivers } from '../player/drivers/index.js';

// Before the driver loads: never the real ports, never the real network.
const ports = await freePorts();
process.env.GOVEE_PORTS = ports.join();
process.env.GOVEE_EVERYBODY = '127.0.0.2,127.0.0.3';
const twinklyPorts = await freePorts();
process.env.TWINKLY_PORTS = twinklyPorts.join();
process.env.TWINKLY_EVERYBODY = '127.0.0.6,127.0.0.7';
const drivers = await findDrivers();
const driver = id => drivers.find(d => d.id === id);
const template = (await import('../player/drivers/_template.js')).default;

// ------------------------------------------------ every driver, the same test
const lamp = await new FakeGovee({ id: 'XX:XX:XX:XX:XX:XX:00:01', address: '127.0.0.2', ports }).power();
const govee = { address: lamp.address, leds: 200 };
const star = await new FakeTwinkly({ mac: 'XX:XX:XX:00:00:06', address: '127.0.0.6', ports: twinklyPorts }).power();
const twinkly = { address: star.address, leds: star.leds };
const echo = dgram.createSocket('udp4');
echo.on('message', (raw, from) => {
  if (String(raw) === 'hello') echo.send('yes', from.port, from.address);
});
await new Promise(r => echo.bind(0, '127.0.0.1', r));
after(() => {
  lamp.power(false);
  star.power(false);
  echo.close();
});

contract(driver('simulated'), { leds: 50 });
contract(driver('govee'), govee);
contract(driver('govee'), { ...govee, leds: 300 });
contract(driver('govee'), { ...govee, address: '127.0.0.3' }, { there: false });
contract(driver('twinkly'), twinkly);
contract(driver('twinkly'), { ...twinkly, address: '127.0.0.7' }, { there: false });
contract(template, { address: '127.0.0.1', port: echo.address().port, leds: 1000 });
contract(template, { address: '127.0.0.1', port: ports[0], leds: 10 }, { there: false });

test('drivers are found by themselves, and a broken one does not stop the others', async () => {
  // There may be more: whoever writes one puts it beside these.
  for (const id of ['govee', 'simulated']) assert.ok(driver(id), id);
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-drivers-'));
  const said = [];
  fs.writeFileSync(path.join(folder, 'package.json'), '{"type":"module"}');
  fs.writeFileSync(path.join(folder, 'broken.js'), 'export default {');
  fs.writeFileSync(path.join(folder, 'mine.js'), 'export default { id: "mine", open() {} }');
  assert.deepEqual(
    (await findDrivers(m => said.push(m), [folder, path.join(folder, 'nowhere')])).map(d => d.id),
    ['mine'],
  );
  assert.match(said[0], /broken\.js/);
  assert.match(said[1], /nowhere/);
  fs.rmSync(folder, { recursive: true });
});

test('the template lists every setting it uses, or the setup would drop it', () => {
  assert.deepEqual(
    template.settings.map(s => s.key),
    ['address', 'leds', 'port'],
  );
});

// -------------------------------------------------------------- Govee's own
test('Govee: the packets, byte by byte', async t => {
  const sent = [];
  const string = await driver('govee').open({ address: '127.0.0.2', leds: 2 });
  t.after(() => string.close());
  t.mock.method(dgram.Socket.prototype, 'send', (text, port, address) => {
    sent.push({ ...JSON.parse(text).msg, port, address });
  });
  await string.start();
  for (let i = 0; i < 4; i++) string.paint(Uint8Array.of(1, 2, 3, 4, 5, 6));
  const on = 'bb0001b1010a';
  const frame =
    'bb0008b00002010203040506' + (0xbb ^ 8 ^ 0xb0 ^ 2 ^ 1 ^ 2 ^ 3 ^ 4 ^ 5 ^ 6).toString(16).padStart(2, '0');
  // Nobody has said yet whether it is switched on. "DreamView on" goes with the first frame, and never again: while it is
  // on that throws the string out of it.
  const packets = () => sent.map(({ cmd, data }) => (cmd === 'razer' ? Buffer.from(data.pt, 'base64').toString('hex') : [cmd, data]));
  assert.deepEqual(packets(), [['turn', { value: 1 }], on, frame, frame, frame, frame]);
  assert.ok(sent.every(m => m.port === ports[2] && m.address === '127.0.0.2'));
  sent.length = 0;
  const other = await driver('govee').open({ address: '127.0.0.2', leds: 2 });
  t.after(() => other.close());
  sent.length = 0;
  await other.stop();
  assert.deepEqual(packets(), Array(3).fill('bb0001b1000b'), 'it shows its own colour then');
  sent.length = 0;
  await string.switchOff();
  assert.deepEqual(packets(), Array(3).fill(['turn', { value: 0 }]));
  sent.length = 0;
  await string.setOwnColour([8, 3, 1]);
  const faint = ['colorwc', { color: { r: 8, g: 3, b: 1 }, colorTemInKelvin: 0 }];
  assert.deepEqual(packets(), Array(3).fill(faint), 'said more than once, for one may get lost');
});

/** What is in the packets of a string with so many LEDs when it is given this frame: [how many colours, their bytes]. */
async function sentTo(t, leds, frame) {
  const sent = [], string = await driver('govee').open({ address: '127.0.0.2', leds });
  t.after(() => string.close());
  const { mock } = t.mock.method(dgram.Socket.prototype, 'send', text => sent.push(JSON.parse(text).msg));
  string.paint(frame);
  mock.restore();
  const packet = Buffer.from(sent.at(-1).data.pt, 'base64');
  assert.equal(packet.readUInt16BE(1), packet.length - 5, 'the length it says');
  return [packet[5], [...packet.subarray(6, -1)]];
}
test('Govee: on a string of more than 255 LEDs neighbours share a colour', async t => {
  const frame = leds => Uint8Array.from({ length: 3 * leds }, (_, i) => i % 251);
  const [most, own] = await sentTo(t, 255, frame(255));
  assert.deepEqual([most, own], [255, [...frame(255)]], 'up to 255 each has its own');

  const [colours, shared] = await sentTo(t, 300, Uint8Array.of(100, 0, 7, 50, 1, 7, ...new Uint8Array(3 * 298)));
  assert.equal(colours, 150);
  assert.deepEqual(shared.slice(0, 6), [75, 1, 7, 0, 0, 0], 'the average of the two');
  assert.equal(shared.length, 450);

  const [ofOdd, odd] = await sentTo(t, 301, new Uint8Array(903).fill(9));
  assert.deepEqual([ofOdd, odd.length, odd.at(-1)], [151, 453, 9], 'the last one is alone');
  assert.equal((await sentTo(t, 511, new Uint8Array(1533)))[0], 171, 'then three share one');
});
test('Govee: a dim light keeps its colour also if its neighbour is dark', async t => {
  const string = await driver('govee').open({ address: '127.0.0.2', leds: 300 });
  t.after(() => string.close());
  const frame = Uint8Array.of(6, 6, 6, ...new Uint8Array(897)), corrected = string.correct(frame);
  assert.deepEqual([...corrected.subarray(0, 9)], [5, 3, 7, 5, 3, 7, 0, 0, 0], 'halved first, then lifted');
  const [, sent] = await sentTo(t, 300, corrected);
  assert.deepEqual(sent.slice(0, 6), [5, 3, 7, 0, 0, 0], 'and sent like that');

  const longer = await driver('govee').open({ address: '127.0.0.2', leds: 600 });
  t.after(() => longer.close());
  const faintest = longer.correct(Uint8Array.of(1, 1, 1, ...new Uint8Array(1797)), true);
  assert.deepEqual([...faintest.subarray(0, 3)], [3, 1, 5], 'one of three, as faint as can be, is still seen');
});

test('Govee: the colour correction measured on the real tree', async () => {
  const string = await driver('govee').open({ address: '127.0.0.2', leds: 200 });
  // As it was before there were drivers, to compare with.
  const DEAD_ZONE = [2, 0, 4];
  const lit = new Uint8Array(600);
  const lift = (v, c) => (v <= 0 ? 0 : Math.round(DEAD_ZONE[c] + (v * (255 - DEAD_ZONE[c])) / 255));
  const steady = (v, j) => {
    if (v <= 0) lit[j] = 0;
    else if (v >= 2) lit[j] = 1;
    return lit[j] ? v : 0;
  };
  let seed = 1;
  for (let k = 0; k < 100; k++) {
    // Mostly dim values, where it matters.
    const frame = Uint8Array.from({ length: 600 }, () => {
      seed = (seed * 16807) % 2147483647;
      return seed % 3 ? seed % 4 : seed % 256;
    });
    assert.deepEqual(
      string.correct(frame),
      frame.map((v, j) => lift(steady(v, j), j % 3)),
    );
  }
  // Dimmed: the lowest step is a light, too.
  assert.deepEqual([...string.correct(new Uint8Array(600).fill(1), true).subarray(0, 3)], [3, 1, 5]);
  string.close();
});

test('Govee: finds the strings, and one at a given address', async () => {
  const second = await new FakeGovee({
    id: 'XX:XX:XX:XX:XX:XX:00:02',
    address: '127.0.0.3',
    sku: 'H0000',
    ports,
  }).power();
  const found = await driver('govee').discover({ timeout: 300 });
  assert.deepEqual(
    found.sort((a, b) => a.address.localeCompare(b.address)),
    [
      { id: lamp.id, name: 'Govee H80C4', address: '127.0.0.2', leds: 200 },
      { id: second.id, name: 'Govee H0000', address: '127.0.0.3', leds: null },
    ],
  );
  assert.deepEqual(
    (await driver('govee').discover({ timeout: 300, address: '127.0.0.3' })).map(f => f.id),
    [second.id],
  );
  await second.power(false);
  assert.deepEqual(await driver('govee').discover({ timeout: 100, address: '127.0.0.3' }), []);
});

test('Govee: a call is only answered from home', async t => {
  t.after(() => {
    process.env.TREE_LOOPBACK = '1';
  });
  delete process.env.TREE_LOOPBACK;
  assert.deepEqual(await driver('govee').discover({ timeout: 300 }), []);
});

test('Govee: notices a string that lost the picture or was switched off', async () => {
  const string = await driver('govee').open(govee);
  lamp.streaming = 0;
  lamp.on = 0;
  assert.deepEqual(await string.health(), { ok: true, detail: '', ready: false, on: false });
  await string.start();
  const isShowing = () => {
    string.paint(new Uint8Array(600));
    return lamp.on && lamp.streaming;
  };
  await eventually('switched on and showing', isShowing, 1000);
  assert.deepEqual(await string.health(), { ok: true, detail: '', ready: true, on: true });
  assert.deepEqual(lamp.faults, []);
  string.close();
});

test('Govee: settings that cannot work are refused', async () => {
  await assert.rejects(driver('govee').open({ leds: 200 }), /address/);
  await assert.rejects(driver('govee').open({ address: '192.0.2.1' }), /LEDs/);
  await assert.rejects(driver('govee').open({ address: '192.0.2.1', leds: 0 }), /LEDs/);
});
