/* WLED and the controllers that take DDP, E1.31 or Art-Net, against pretended
 * ones (help/fake-*.js) that know only the specification. Nobody of the project
 * has the real ones. */
import assert from 'node:assert/strict';
import dgram from 'node:dgram';
import http from 'node:http';
import test from 'node:test';
import { contract } from './help/driver-contract.js';
import { FakeDdp } from './help/fake-ddp.js';
import { FakeArtnet, FakeE131 } from './help/fake-dmx.js';
import { FakeWled } from './help/fake-wled.js';
import { freePorts } from './help/pretended-lights.js';
import { eventually, pause } from './help/wait.js';
import { findDrivers } from '../player/drivers/index.js';

const [mdns, web, ddp, justDdp, sacn, node, reply] = await freePorts(7);
process.env.WLED_PORTS = [mdns, web, ddp].join();
process.env.DDP_PORT = String(justDdp);
process.env.SACN_PORT = String(sacn);
process.env.ARTNET_PORTS = [node, reply].join();
const drivers = await findDrivers();
const driver = id => drivers.find(one => one.id === id);

const AT = '127.0.0.2';
const NOBODY = '127.0.0.4';
/** Pretended lights for one test, with their power on. */
async function on(t, lights) {
  await lights.power();
  t.after(() => lights.power(false));
  return lights;
}
async function opened(t, id, config) {
  const string = await driver(id).open(config);
  t.after(() => string.close());
  return string;
}
/** A picture in which every colour of every LED is another one, as far as a byte reaches. */
const colourful = (leds, from = 1) => Uint8Array.from({ length: leds * 3 }, (_, i) => (from + i * 7 + (i >> 8)) % 256);
/** The same with the colours in another order. */
const inOrder = (rgb, order) => rgb.map((_, i) => rgb[i - (i % 3) + 'RGB'.indexOf(order[i % 3])]);
const arrived = lights => eventually('the picture arrives', () => lights.frames.at(-1)?.rgb, 2000);

// ------------------------------------------------ what every driver must do
const wled = await new FakeWled({ address: '127.0.0.3', ports: [mdns, web, ddp] }).power();
const artnet = await new FakeArtnet({ address: '127.0.0.3', ports: [node, reply], leds: 200, universe: 0 }).power();
test.after(() => Promise.all([wled.power(false), artnet.power(false)]));
contract(driver('wled'), { address: wled.address, leds: 150 });
contract(driver('wled'), { address: NOBODY, leds: 150 }, { there: false });
contract(driver('ddp'), { address: AT, leds: 700 });
contract(driver('e131'), { leds: 400 });
contract(driver('e131'), { address: AT, leds: 400 });
contract(driver('artnet'), { address: artnet.address, leds: 200 });
contract(driver('artnet'), { address: NOBODY, id: 'aa:bb:cc:00:00:09', leds: 200 }, { there: false });

// ------------------------------------------------------- pictures of any length
const LENGTHS = [1, 170, 171, 480, 481, 1000, 2000];
for (const leds of LENGTHS) {
  test(`a string of ${leds} gets its picture, in as many packets as it takes`, async t => {
    const picture = colourful(leds);
    const controllers = {
      wled: new FakeWled({ address: AT, ports: [mdns, web, ddp], leds }),
      ddp: new FakeDdp({ address: AT, port: justDdp, leds }),
      e131: new FakeE131({ address: AT, port: sacn, leds, universe: 1 }),
      artnet: new FakeArtnet({ address: AT, ports: [node, reply], leds, universe: 0 }),
    };
    for (const [id, lights] of Object.entries(controllers)) {
      await on(t, lights);
      const string = await opened(t, id, { address: AT, leds });
      await string.start();
      // More than 15, so that every way of counting goes round, and at a pace a socket can take.
      for (let i = 0; i < 20; i++) {
        string.paint(colourful(leds, i));
        await pause(5);
      }
      string.paint(picture);
      await eventually(`${id}: all have come`, () => lights.frames.length === 21, 3000);
      assert.deepEqual(lights.faults, [], id);
      assert.deepEqual(lights.frames.at(-1).rgb, picture, id);
    }
  });
}

test('the order of the colours can be another one', async t => {
  const leds = 200;
  const picture = colourful(leds);
  const kinds = {
    ddp: new FakeDdp({ address: AT, port: justDdp, leds }),
    e131: new FakeE131({ address: AT, port: sacn, leds, universe: 1 }),
    artnet: new FakeArtnet({ address: AT, ports: [node, reply], leds, universe: 0 }),
  };
  for (const [id, lights] of Object.entries(kinds)) {
    await on(t, lights);
    const string = await opened(t, id, { address: AT, leds, order: 'GBR' });
    string.paint(picture);
    assert.deepEqual(await arrived(lights), inOrder(picture, 'GBR'), id);
  }
});

test('DMX: another first universe, another first channel, and universes without a gap', async t => {
  const leds = 400;
  for (const where of [
    { universe: 7, channel: 1, size: 510 },
    { universe: 300, channel: 1, size: 512 },
    { universe: 2, channel: 4, size: 512 },
  ]) {
    const e131 = await on(t, new FakeE131({ address: AT, port: sacn, leds, ...where }));
    const art = await on(t, new FakeArtnet({ address: AT, ports: [node, reply], leds, ...where }));
    for (const [id, lights] of [
      ['e131', e131],
      ['artnet', art],
    ]) {
      const string = await opened(t, id, { address: AT, leds, ...where });
      string.paint(colourful(leds));
      assert.deepEqual(await arrived(lights), colourful(leds), `${id} ${JSON.stringify(where)}`);
      assert.deepEqual(lights.faults, []);
      await lights.power(false);
      lights.power = () => {};
    }
  }
});

test('with 510 channels the first universe holds whole LEDs only, wherever it begins', async () => {
  const { partsOf } = await import('../player/drivers/lib/universes.js');
  // WLED's handleDMXData counts them alike.
  assert.deepEqual(partsOf({ universe: 1, channel: 10, size: 510, leds: 170 }), [
    { universe: 1, skip: 9, from: 0, to: 501 },
    { universe: 2, skip: 0, from: 501, to: 510 },
  ]);
});

test('settings that cannot work are refused, and say which one it is', async () => {
  const refused = (id, config, key) => assert.rejects(driver(id).open(config), e => e.key === key, `${id} ${key}`);
  await refused('wled', { leds: 10 }, 'address');
  await refused('wled', { address: 'a.name', leds: 10 }, 'address');
  await refused('wled', { address: AT }, 'leds');
  await refused('ddp', { address: AT, leds: 10, first: 0 }, 'first');
  await refused('e131', { leds: 10, universe: 0 }, 'universe');
  await refused('e131', { leds: 171, universe: 63999 }, 'universe');
  await refused('e131', { leds: 10, priority: 201 }, 'priority');
  await refused('artnet', { address: AT, leds: 10, universe: 32768 }, 'universe');
  await refused('artnet', { address: AT, leds: 10, order: 'RGBW' }, 'order');
  await refused('artnet', { address: AT, leds: 10, size: 511 }, 'size');
});

// ------------------------------------------------------------------------ WLED
test('WLED: answers the question who offers its service', async () => {
  const { lookFor } = await import('../player/drivers/lib/mdns.js');
  const found = [];
  await lookFor('_wled._tcp.local', { timeout: 400, port: mdns, found: address => found.push(address) });
  assert.deepEqual(found, [wled.address], 'once, though it was asked twice');
  assert.deepEqual(wled.faults, []);
});

test('WLED: is found in a search, and at an address', async t => {
  await on(t, new FakeWled({ address: AT, ports: [mdns, web, ddp], mac: 'aabbccddee02', leds: 1200, name: 'Tree' }));
  const found = await driver('wled').discover({ timeout: 1500 });
  assert.deepEqual(
    found.sort((a, b) => a.address.localeCompare(b.address)),
    [
      { id: 'aabbccddee02', name: 'Tree (WLED)', address: AT, leds: 1200 },
      { id: 'aabbccddee01', name: 'WLED', address: '127.0.0.3', leds: 150 },
    ],
  );
  assert.deepEqual((await driver('wled').discover({ timeout: 500, address: AT })).length, 1);
  assert.deepEqual(await driver('wled').discover({ timeout: 300, address: NOBODY }), []);
  assert.deepEqual(wled.faults, []);
});

test('WLED: for pictures only its live mode is used, and nothing in it is changed', async t => {
  const lights = await on(t, new FakeWled({ address: AT, ports: [mdns, web, ddp], leds: 10 }));
  lights.realtimeTimeout = 300;
  const before = { on: lights.on, bri: lights.bri };
  const string = await opened(t, 'wled', { address: AT, leds: 10 });
  assert.deepEqual(await string.health(), { ok: true, detail: '', ready: false, on: true });
  string.paint(colourful(10));
  await arrived(lights);
  assert.deepEqual(await string.health(), { ok: true, detail: '', ready: true, on: true });
  // Nothing more comes, as after a crash of this computer: it is itself again.
  await eventually('its own effect', () => !lights.live, 1000);
  string.paint(colourful(10));
  await eventually('live again', () => lights.live, 1000);
  lights.realtimeTimeout = 1e6; // its owner may have set it like this
  string.paint(colourful(10));
  await pause(50);
  await string.stop();
  assert.equal(lights.live, false, 'given back at once');
  assert.deepEqual({ on: lights.on, bri: lights.bri }, before);
  assert.deepEqual(
    lights.requests.filter(request => request.startsWith('POST')),
    ['POST /json/state'],
  );
});

test('WLED: switched off before, it lights up, and is off again afterwards', async t => {
  const lights = await on(t, new FakeWled({ address: AT, ports: [mdns, web, ddp], leds: 10 }));
  lights.change({ on: false });
  const string = await opened(t, 'wled', { address: AT, leds: 10 });
  await string.health();
  string.paint(colourful(10));
  await arrived(lights);
  assert.ok(lights.isLit);
  assert.equal((await string.health()).detail, '');
  await string.stop();
  assert.equal(lights.stripBrightness, 0);
});

test('WLED: switched off with ours, without a glimpse of its own effect, and dark afterwards, too', async t => {
  const lights = await on(t, new FakeWled({ address: AT, ports: [mdns, web, ddp], leds: 10 }));
  const string = await opened(t, 'wled', { address: AT, leds: 10 });
  string.paint(colourful(10));
  await arrived(lights);
  const { bri } = lights;
  await string.switchOff();
  assert.deepEqual([lights.live, lights.on, lights.stripBrightness, lights.bri], [false, false, 0, bri]);
  assert.deepEqual(await string.health(), { ok: true, detail: '', ready: false, on: false });
  await string.start();
  string.paint(colourful(10));
  await eventually('our pictures light it', () => lights.isLit, 1000);
  assert.equal((await string.health()).detail, '', 'nobody has switched it off in its app');
  await string.stop();
  // Off and on again so quickly that nobody has asked in between.
  lights.change({ on: true });
  string.paint(colourful(10));
  await eventually('live', () => lights.live, 1000);
  assert.equal((await string.health()).on, true);
  await string.switchOff();
  string.paint(colourful(10));
  await eventually('live again', () => lights.live, 1000);
  assert.equal((await string.health({ wasOff: true })).detail, '');
  assert.equal((await string.health()).detail, '', 'and it stays so');
  await string.stop();
  assert.equal(lights.stripBrightness, 0);
  assert.deepEqual(lights.faults, []);
});

test('WLED: what its owner does in the app stays, and is told', async t => {
  const lights = await on(t, new FakeWled({ address: AT, ports: [mdns, web, ddp], leds: 10 }));
  const string = await opened(t, 'wled', { address: AT, leds: 10 });
  const playing = setInterval(() => string.paint(colourful(10)), 30);
  t.after(() => clearInterval(playing));
  const says = async detail => {
    await eventually('live', () => lights.live, 1000);
    assert.deepEqual(await string.health(), { ok: true, detail, ready: true, on: true });
  };
  await says('');
  lights.change({ on: false });
  await says('switched off');
  assert.equal(lights.isLit, false);
  lights.change({ on: true, bri: 10 });
  await says('turned down');
  lights.change({ bri: 200, lor: 1 });
  await says('taken over');
  assert.equal(lights.isLit, false);
  lights.change({ lor: 0 });
  await says('');
  assert.ok(lights.isLit);
});

test('something else at the address of a WLED is no WLED', async t => {
  const other = new FakeWled({ address: AT, ports: [mdns, web, ddp], leds: 10 });
  other.info = () => ({ hello: 'printer' });
  await on(t, other);
  assert.deepEqual(await driver('wled').discover({ timeout: 300, address: AT }), []);
  const string = await opened(t, 'wled', { address: AT, leds: 10 });
  assert.deepEqual(await string.health(), { ok: false, detail: 'no answer' });
});

test('answers to a search that are none, or have no end, do no harm', async t => {
  const { lookFor } = await import('../player/drivers/lib/mdns.js');
  const joker = dgram.createSocket('udp4');
  await new Promise(done => joker.bind(0, AT, done));
  t.after(() => joker.close());
  const ring = Buffer.alloc(40);
  ring.writeUInt16BE(1, 6);
  ring.writeUInt16BE(0xc00c, 12);
  joker.on('message', (_, from) => {
    for (const bytes of ['', 'x', ring, Buffer.alloc(200, 0xff), Buffer.alloc(12)]) joker.send(bytes, from.port, from.address);
  });
  const found = [];
  await lookFor('_wled._tcp.local', { timeout: 200, port: joker.address().port, found: a => found.push(a) });
  assert.deepEqual(found, []);
});

/** Somebody who answers the question for WLED with these addresses. Resolves to the port to ask at. */
async function namingAddresses(t, addresses) {
  const joker = dgram.createSocket('udp4');
  await new Promise(done => joker.bind(0, AT, done));
  t.after(() => joker.close());
  const record = (type, data) => Buffer.concat([Buffer.from([0xc0, 12, 0, type, 0, 1, 0, 0, 0, 10, 0, data.length]), data]);
  const records = [record(12, Buffer.from([0xc0, 12])), ...addresses.map(address => record(1, Buffer.from(address.split('.').map(Number))))];
  joker.on('message', (question, from) => {
    const answer = Buffer.concat([question, ...records]);
    answer.writeUInt16BE(records.length, 6);
    joker.send(answer, from.port, from.address);
  });
  return joker.address().port;
}
/** Tests only know this computer; here it is no home, as for everybody else. */
function thisComputerIsNoHome(t) {
  delete process.env.TREE_LOOPBACK;
  t.after(() => {
    process.env.TREE_LOOPBACK = '1';
  });
}
test('WLED: an answer may name any address, but only some at home are asked', async t => {
  const { lookFor } = await import('../player/drivers/lib/mdns.js');
  const many = Array.from({ length: 150 }, (_, i) => `10.0.0.${i + 1}`);
  const port = await namingAddresses(t, ['192.0.2.1', '127.0.0.5', '0.0.0.0', ...many]);
  thisComputerIsNoHome(t);
  const found = [];
  await lookFor('_wled._tcp.local', { timeout: 200, port, found: address => found.push(address) });
  assert.deepEqual(found, many.slice(0, 100));
});
test('WLED: those that answered a search are asked a few at a time', async t => {
  const many = Array.from({ length: 30 }, (_, i) => `127.0.1.${i + 1}`), port = await namingAddresses(t, many);
  let now = 0, most = 0;
  const servers = many.map(() => http.createServer((_, response) => {
    most = Math.max(most, ++now);
    setTimeout(() => {
      now--;
      response.end(JSON.stringify({ mac: 'aabbccddee09', leds: { count: 9 } }));
    }, 20);
  }));
  const usual = process.env.WLED_PORTS;
  process.env.WLED_PORTS = [port, web, ddp].join();
  t.after(() => {
    process.env.WLED_PORTS = usual;
    servers.forEach(server => server.close());
  });
  await Promise.all(servers.map((server, i) => new Promise(done => server.listen(web, many[i], done))));
  const found = await driver('wled').discover({ timeout: 1500 });
  assert.deepEqual(new Set(found.map(({ address }) => address)), new Set([...many, wled.address]));
  assert.ok(most <= 10, `${most} at once`);
});
test('Art-Net: a call is only answered from home', async t => {
  assert.equal((await driver('artnet').discover({ timeout: 300 })).length, 1);
  thisComputerIsNoHome(t);
  assert.deepEqual(await driver('artnet').discover({ timeout: 300 }), []);
});

// ------------------------------------------------- those that never answer
test('several strings one after the other on one DDP controller', async t => {
  const lights = await on(t, new FakeDdp({ address: AT, port: justDdp, leds: 100 }));
  const [first, second] = [
    await opened(t, 'ddp', { address: AT, leds: 60 }),
    await opened(t, 'ddp', { address: AT, leds: 40, first: 61 }),
  ];
  first.paint(colourful(60));
  second.paint(colourful(40, 9));
  await eventually('both', () => lights.frames.length === 2, 1000);
  assert.deepEqual(lights.frames.at(-1).rgb, Uint8Array.of(...colourful(60), ...colourful(40, 9)));
  // Two counts side by side would look like packets that come too late: some controllers leave those out.
  assert.equal(lights.sequence, 0, 'nobody counts');
});

test('a controller that would keep the last picture gets a dark one at the end', async t => {
  const leds = 200;
  const kinds = {
    ddp: new FakeDdp({ address: AT, port: justDdp, leds }),
    e131: new FakeE131({ address: AT, port: sacn, leds, universe: 1 }),
    artnet: new FakeArtnet({ address: AT, ports: [node, reply], leds, universe: 0 }),
  };
  for (const [id, lights] of Object.entries(kinds)) {
    await on(t, lights);
    const string = await opened(t, id, { address: AT, leds });
    string.paint(colourful(leds));
    await string.stop();
    string.close();
    string.close = () => {};
    // More than once, for one may get lost.
    const isDark = ({ rgb }) => rgb.every(v => v === 0);
    await eventually(id, () => lights.frames.length >= 4 && lights.frames.slice(1).every(isDark), 1000);
    assert.deepEqual(lights.faults, []);
  }
  assert.equal(kinds.e131.ends, 3 * 2, 'three times in each universe');
});

test('E1.31: always the same sender, and another one for each string', async t => {
  const lights = await on(t, new FakeE131({ address: AT, port: sacn, leds: 10, universe: 1 }));
  for (let i = 0; i < 2; i++) {
    lights.sequences = {};
    const string = await opened(t, 'e131', { address: AT, leds: 10, priority: 150 });
    string.paint(colourful(10));
    await arrived(lights);
  }
  await pause(50);
  assert.equal(lights.senders.size, 1);
  assert.equal(lights.priority, 150);
  lights.lastUniverse = 5;
  lights.sequences = {};
  const other = await opened(t, 'e131', { address: AT, leds: 10, universe: 5 });
  other.paint(colourful(10));
  await eventually('the other', () => lights.senders.size === 2, 1000);
});

test('E1.31: without an address it goes to the group of each universe', async t => {
  const everybody = process.env.TREE_EVERYBODY;
  const string = await opened(t, 'e131', { leds: 200, universe: 258 });
  const sent = [];
  // Nothing gets out: a real group would be the home network.
  t.mock.method(dgram.Socket.prototype, 'send', (packet, port, address) => sent.push([port, address]));
  delete process.env.TREE_EVERYBODY;
  t.after(() => {
    process.env.TREE_EVERYBODY = everybody;
  });
  string.paint(colourful(200));
  assert.deepEqual(sent, [
    [sacn, '239.255.1.2'],
    [sacn, '239.255.1.3'],
  ]);
});

test('lights that never answer say so, and take what they take', async () => {
  for (const id of ['ddp', 'e131']) {
    const string = await driver(id).open({ address: AT, leds: 300 });
    assert.deepEqual(await string.health(), { ok: true, detail: '', unsure: true });
    string.close();
    assert.equal(driver(id).silent, true);
  }
  const { occupies } = driver('e131');
  assert.deepEqual(occupies({ address: AT, leds: 300 }), [`${AT} 1`, `${AT} 2`]);
});

// --------------------------------------------------------------------- Art-Net
test('Art-Net: nodes are found, with the first of their universes', async t => {
  const long = new FakeArtnet({
    address: AT,
    ports: [node, reply],
    leds: 1000,
    universe: 0x123,
    name: 'Roof',
    mac: [0, 0, 0, 0, 0, 0],
  });
  await on(t, long);
  const found = await driver('artnet').discover({ timeout: 500 });
  assert.deepEqual(
    found.sort((a, b) => a.address.localeCompare(b.address)),
    [
      { id: null, name: 'Roof', address: AT, leds: null, universe: 0x123 },
      { id: 'aa:bb:cc:00:00:01', name: 'A node', address: '127.0.0.3', leds: null, universe: 0 },
    ],
  );
  assert.deepEqual((await driver('artnet').discover({ timeout: 500, address: AT })).map(one => one.name), ['Roof']);
  await pause(50); // the first of its replies was enough; the others belong to this test, too
  assert.deepEqual(long.faults, []);
});

test('Art-Net: a node that takes its time is well, a silent one is unsure, one that was there is gone', async t => {
  const lights = await on(t, new FakeArtnet({ address: AT, ports: [node, reply], leds: 10, universe: 0, answers: false }));
  const string = await opened(t, 'artnet', { address: AT, leds: 10 });
  assert.deepEqual(await string.health({ timeout: 50 }), { ok: true, detail: '', unsure: true });
  lights.answers = true;
  lights.delay = 100; // up to a second is allowed
  await string.health({ timeout: 50 });
  await pause(200);
  assert.deepEqual(await string.health({ timeout: 50 }), { ok: true, detail: '' });
  await pause(200);
  lights.answers = false;
  await string.health({ timeout: 50 });
  assert.deepEqual(await string.health({ timeout: 50 }), { ok: false, detail: 'no answer' });
});

test('Art-Net: another program on this computer that listens there does not stop the picture', async t => {
  // A driver of its own, which has not opened the port yet.
  const { default: another } = await import('../player/drivers/artnet.js?another');
  const [taken] = await freePorts(1);
  const other = dgram.createSocket('udp4');
  await new Promise(done => other.bind(taken, done));
  const ports = process.env.ARTNET_PORTS;
  process.env.ARTNET_PORTS = [node, taken].join();
  t.after(() => {
    process.env.ARTNET_PORTS = ports;
    other.close();
  });
  const string = await another.open({ address: AT, leds: 10 });
  t.after(() => string.close());
  assert.deepEqual(await string.health(), { ok: true, detail: '', unsure: true });
  await assert.rejects(another.discover({ timeout: 100 }), e => e.code !== 'EADDRINUSE' && /another program/.test(e.message));
});
