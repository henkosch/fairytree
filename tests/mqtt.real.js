/* The MQTT client (server/home-assistant/mqtt/) against a pretended broker that takes the specification at its word. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { StrictBroker, fits } from './help/strict-broker.js';
import { eventually, pause } from './help/wait.js';
import { DEAF, SHORT, WHY, openClient } from '../server/home-assistant/mqtt/client.js';

const FAST = { answer_s: 0.5, keepAlive_s: 1, first_s: 0.02, longest_s: 0.1, steady_s: 0.1 };
const SOON = 10000;
const WILL = { topic: 'home/status', text: 'offline' };

/** A client of this broker, that notes everything. */
function open(t, { address, port }, { to = {}, about = {}, pace = {} } = {}) {
  const said = [];
  const messages = [];
  let ready = 0;
  const broker = { address, port, tls: false, name: '', ...to };
  const client = openClient(
    async () => broker,
    { id: 'fairytree01', will: WILL, filters: ['home/+/set'], ...about },
    {
      pace: { ...FAST, ...pace },
      onReady() {
        ready++;
      },
      onMessage: message => messages.push(message),
      say: what => said.push(what),
    },
  );
  t.after(() => client.close());
  const connected = () => eventually('it is connected', () => client.state().isConnected, SOON);
  return { client, said, messages, connected, times: () => ready };
}
async function openBroker(t, options) {
  const broker = await new StrictBroker(options).start();
  t.after(() => broker.stop());
  return broker;
}

test('it connects, hears, and says things that are kept, without breaking a rule', async t => {
  const broker = await openBroker(t, { users: { tree: 'titok és kulcs' } });
  const { client, messages, connected } = open(t, broker, { to: { name: 'tree', password: 'titok és kulcs' } });
  await connected();
  assert.deepEqual(broker.connects, [
    { id: 'fairytree01', name: 'tree', password: 'titok és kulcs', keepAlive_s: 1, clean: true },
  ]);
  assert.ok(client.publish('home/1/state', 'árvíztűrő', { retain: true }));
  assert.ok(client.publish('home/1/event', 'once'));
  await eventually('both arrived', () => broker.heard.length === 2, SOON);
  assert.deepEqual([...broker.retained], [['home/1/state', 'árvíztűrő']]);

  broker.publish('home/1/state', 'nobody asked for this');
  broker.publish('home/1/set', 'ON');
  await eventually('it hears', () => messages.length, SOON);
  assert.deepEqual(messages, [{ topic: 'home/1/set', text: 'ON', isRetained: false }]);
  client.publish('home/1/state', '', { retain: true });
  await eventually('it is taken back', () => !broker.retained.size, SOON);
  assert.deepEqual(broker.faults, []);
});

test('messages are read however they are cut, and one that was kept is known from a new one', async t => {
  const broker = await openBroker(t);
  broker.inPieces = true;
  broker.publish('home/old/set', 'ON', { retain: true });
  const { client, messages, connected } = open(t, broker);
  await connected();
  const texts = ['', 'x'.repeat(100), 'y'.repeat(130), 'z'.repeat(17000)];
  for (const text of texts) broker.publish('home/1/set', text);
  await eventually('all are heard', () => messages.length === 5, 30000);
  assert.deepEqual(messages[0], { topic: 'home/old/set', text: 'ON', isRetained: true });
  assert.deepEqual(
    messages.slice(1).map(message => message.text),
    texts,
  );

  broker.inPieces = false;
  broker.publish('home/1/set', 'a film'.repeat(100000));
  broker.publish('home/1/set', 'after it');
  await eventually('it hears what comes after something far too large', () => messages.length === 6, SOON);
  assert.equal(messages[5].text, 'after it');
  assert.ok(client.publish('home/large', 'w'.repeat(200000)));
  await eventually('what we say may be long', () => broker.heard.length === 1, SOON);
  assert.equal(broker.heard[0].text.length, 200000);
  assert.deepEqual(broker.faults, []);
});

test('it stays while nobody says anything, and leaves with a word: then its will is not read', async t => {
  const broker = await openBroker(t);
  const { client, connected, times } = open(t, broker);
  await connected();
  client.publish(WILL.topic, 'online', { retain: true });
  await pause(2600); // more than two and a half times the silence that was promised
  assert.equal(times(), 1);
  assert.ok(client.state().isConnected);
  assert.deepEqual(broker.faults, []);
  await client.close();
  await eventually('it is gone', () => !broker.clients.size, SOON);
  assert.equal(broker.retained.get(WILL.topic), 'online');
  assert.equal(client.publish('home/1/state', 'x'), false, 'nobody hears it any more');
});

test('if the network fails its will is read, and it comes back', async t => {
  const broker = await openBroker(t);
  const { client, said, connected, times } = open(t, broker);
  await connected();
  await eventually('it holds', () => said.length, SOON);
  broker.throwOut();
  await eventually('the will', () => broker.retained.get(WILL.topic) === 'offline', SOON);
  await eventually('it is back', () => times() === 2, SOON);
  await eventually('that is said', () => said.length === 3, SOON);
  assert.deepEqual(said, ['connected', WHY.LOST, 'connected']);
  assert.ok(client.state().isConnected);
  assert.deepEqual(broker.faults, []);
});

test('a broker that says nothing any more is noticed', async t => {
  const broker = await openBroker(t);
  const { said, connected } = open(t, broker);
  await connected();
  await eventually('it holds', () => said.length, SOON);
  broker.isDumb = true;
  await eventually('it is noticed', () => said.length > 1, SOON);
  assert.equal(said[1], WHY.LOST);
  broker.isDumb = false;
  await connected();
});

test('a broker that is away for long is one line, and the pauses grow', async t => {
  const broker = await openBroker(t);
  const { said, connected } = open(t, broker);
  await connected();
  await eventually('it holds', () => said.length, SOON);
  await broker.stop();
  await pause(1000);
  assert.deepEqual(said, ['connected', WHY.LOST, WHY.NO_BROKER]);
  let tries = 0;
  const counter = net.createServer(socket => {
    tries++;
    socket.destroy();
  });
  await new Promise(resolve => counter.listen(broker.port, broker.address, resolve));
  await pause(1000);
  await new Promise(resolve => counter.close(resolve));
  assert.ok(tries >= 1 && tries <= 11, `${tries} tries in a second, and never more than one in 0.1 s`);
  await broker.start();
  await connected();
  await eventually('that is said', () => said.at(-1) === 'connected', SOON);
});

test('a connection that ends at once, again and again, is told once', async t => {
  const broker = await openBroker(t);
  const { said, times } = open(t, broker, { pace: { steady_s: 5 } });
  for (let n = 1; n <= 4; n++) {
    await eventually('it comes again', () => times() === n, SOON);
    broker.throwOut();
  }
  await pause(100);
  assert.deepEqual(said, [SHORT]);
});

test('why there is no connection', async t => {
  async function reasonOf(broker, options) {
    const { client, said } = open(t, broker, options);
    await eventually('it is known why', () => said.length, 15000);
    assert.equal(client.state().isConnected, false);
    await client.close();
    return said[0];
  }
  const locked = await openBroker(t, { users: { tree: 'right' } });
  assert.equal(await reasonOf(locked, { to: { name: 'tree', password: 'wrong' } }), WHY.PASSWORD);
  assert.equal(await reasonOf(locked), WHY.PASSWORD, 'without any');
  assert.equal(await reasonOf(await openBroker(t, { answer: 4 })), WHY.PASSWORD);
  assert.equal(await reasonOf(await openBroker(t, { answer: 3 })), WHY.BUSY);
  assert.equal(await reasonOf(await openBroker(t, { answer: 1 })), WHY.REFUSED);
  assert.equal(await reasonOf(locked, { about: { id: 'no such id!' } }), WHY.REFUSED);
  assert.deepEqual(locked.faults, []);
  // Names that end like this never belong to anybody (RFC 6761).
  const nowhere = { address: 'broker.invalid', port: 1883 };
  assert.equal(await reasonOf(nowhere, { pace: { answer_s: 10 } }), WHY.NO_SUCH_NAME);

  const dumb = await openBroker(t);
  dumb.isDumb = true;
  assert.equal(await reasonOf(dumb), WHY.STRANGE);
  const website = net.createServer(socket => socket.on('error', () => {}).resume().end('HTTP/1.1 400 Bad Request\r\n\r\n'));
  await new Promise(resolve => website.listen(0, '127.0.0.1', resolve));
  const at = { address: '127.0.0.1', port: website.address().port };
  assert.equal(await reasonOf(at), WHY.STRANGE);
  assert.equal(await reasonOf(at, { to: { tls: true } }), WHY.NO_ENCRYPTION);
  await new Promise(resolve => website.close(resolve));
  assert.equal(await reasonOf(at), WHY.NO_BROKER);
});

test('a user who may not read is connected all the same, and that is told', async t => {
  const broker = await openBroker(t, { mayRead: filter => !filter.startsWith('home') });
  const { client, said, connected } = open(t, broker);
  await connected();
  assert.equal(client.state().why, DEAF);
  await eventually('it is said', () => said.length, SOON);
  assert.deepEqual(said, [DEAF]);
});

/** A certificate for localhost that nobody vouches for, or null if this computer cannot make one. */
function makeCertificate() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-broker-'));
  const [key, cert] = ['key.pem', 'cert.pem'].map(name => path.join(folder, name));
  const names = ['-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost'];
  const how = ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-keyout', key, '-out', cert, ...names];
  // Git for Windows would take the name for a path.
  const { status } = spawnSync('openssl', how, { env: { ...process.env, MSYS_NO_PATHCONV: '1' } });
  const made = status === 0 ? { key: fs.readFileSync(key, 'utf8'), cert: fs.readFileSync(cert, 'utf8') } : null;
  fs.rmSync(folder, { recursive: true, force: true });
  return made;
}
const secure = makeCertificate();
test('encrypted only with a broker somebody vouches for', { skip: !secure && 'no openssl here' }, async t => {
  const broker = await openBroker(t, { secure, users: { tree: 'secret' } });
  const to = { tls: true, name: 'tree', password: 'secret', address: 'localhost' };
  const { said } = open(t, broker, { to });
  await eventually('it is known why', () => said.length, SOON);
  assert.deepEqual(said, [WHY.CERTIFICATE]);
  assert.deepEqual(broker.connects, [], 'the password was not told');

  const called = [];
  broker.server.on('secureConnection', ({ servername }) => called.push(servername));
  const trusting = { to: { ...to, authorities: [secure.cert] }, about: { id: 'fairytree02' } };
  const { connected, client } = open(t, broker, trusting);
  await connected();
  assert.deepEqual(called, ['localhost'], 'one of several brokers at an address knows that it is meant');
  client.publish('home/1/state', 'ON', { retain: true });
  await eventually('it arrives', () => broker.retained.get('home/1/state') === 'ON', SOON);
  assert.deepEqual(broker.faults, []);
  const { said: broken } = open(t, broker, { to: { ...to, authorities: ['no certificate'] } });
  await eventually('that is told, too', () => broken.length, SOON);
  assert.deepEqual(broken, [WHY.CERTIFICATE]);
});

test('the pretended broker itself: what fits a filter, and whom it throws out', async t => {
  for (const [filter, topic] of Object.entries({ 'a/+/c': 'a/b/c', 'a/#': 'a/b/c', '+/#': 'a', '+': 'a' })) {
    assert.ok(fits(filter, topic), `${filter} ${topic}`);
  }
  for (const [filter, topic] of Object.entries({ 'a/+': 'a/b/c', '+': 'a/b', '#': '$SYS/x', 'a/b': 'a' })) {
    assert.ok(!fits(filter, topic), `${filter} ${topic}`);
  }
  const broker = await openBroker(t);
  const hello = '101000044d515454040200000004' + Buffer.from('tree').toString('hex');
  const wrong = {
    'publishes before it connects': ['3003000161', '3.1.0-1'],
    'connects twice': [hello + hello, '3.1.0-2'],
    'a reserved flag': [hello.replace('0402', '0403'), '3.1.2-3'],
    'a password without a name': [hello.replace('0402', '0442'), '3.1.2-22'],
    'bytes at the end': [hello.replace('1010', '1012') + '0000', '3.1.4-1'],
    'a topic with a wildcard': [hello + '300300012b', '3.3.2-2'],
    'subscribes with wrong flags': [hello + '8006000100016100', '3.8.1-1'],
    'a filter that cannot be': [hello + '82080001000361232f00', '4.7.1-2'],
    'a text that is no UTF-8': [hello + '30030001ff', '1.5.3-1'],
  };
  for (const [what, [bytes, rule]] of Object.entries(wrong)) {
    broker.faults.length = 0;
    const socket = net.connect(broker.port, broker.address);
    socket.on('error', () => {});
    socket.write(Buffer.from(bytes, 'hex'));
    await eventually(what, () => broker.faults.length, SOON);
    assert.ok(broker.faults[0].includes(`MQTT-${rule}]`), `${what}: ${broker.faults[0]}`);
    socket.destroy();
  }
});
