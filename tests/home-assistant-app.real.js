/* As an app of Home Assistant the program is told by it where the broker is, and lets nobody in from elsewhere. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { DATA, start } from './help/run-server.js';
import { StrictBroker } from './help/strict-broker.js';
import { StrictHomeAssistant } from './help/strict-home-assistant.js';
import { eventually } from './help/wait.js';

const TOKEN = 'made-up-token';
const SECRET = 'made up by Home Assistant';
const SOON = 20000;
let broker;
let ha;
let tree;
let hasBroker = false;
/** The part of Home Assistant that its apps ask. */
const supervisor = http.createServer((request, answer) => {
  const isAllowed = request.headers.authorization === `Bearer ${TOKEN}` && request.url === '/services/mqtt';
  if (!isAllowed || !hasBroker) return answer.writeHead(isAllowed ? 400 : 401).end('{"result":"error"}');
  const data = { host: broker.address, port: String(broker.port), ssl: false, username: 'addons', password: SECRET };
  return answer.end(JSON.stringify({ result: 'ok', data }));
});

before(async () => {
  broker = await new StrictBroker({ users: { addons: SECRET } }).start();
  ha = new StrictHomeAssistant(broker);
  await new Promise(done => supervisor.listen(0, '127.0.0.1', done));
  process.env.TREE_SUPERVISOR = `http://127.0.0.1:${supervisor.address().port}`;
  process.env.SUPERVISOR_TOKEN = TOKEN;
  // Not 'only': then the server does not say its port, and start() waits for that.
  process.env.TREE_HOME_ASSISTANT = 'open';
  tree = await start();
});
after(async () => {
  supervisor.close();
  await broker.stop();
});

test('nothing is said before somebody connects it, and no address is needed then', async () => {
  const now = await tree.get('mqtt');
  assert.deepEqual([now.on, now.automatic, now.can_be_automatic, now.address], [false, true, true, '']);
  assert.equal(broker.connects.length, 0);
  assert.equal((await tree.post('mqtt', { on: true, automatic: true, language: 'hu' })).status, 200);
});

test('as long as Home Assistant has no broker the page says so, and then it goes on by itself', async () => {
  const why = async () => (await tree.get('mqtt')).why === 'nowhere';
  await eventually('it says that there is none', why, SOON);
  hasBroker = true;
  await eventually('the tree is there', () => ha.device()?.name === 'Karácsonyfa', SOON);
  assert.deepEqual([broker.connects[0].name, broker.connects[0].password], ['addons', SECRET]);
  assert.deepEqual([ha.problems, broker.faults], [[], []]);
});

test('the password that Home Assistant gave is neither kept nor told', async () => {
  const files = fs.readdirSync(DATA).filter(name => /\.json/.test(name));
  for (const name of files) assert.ok(!fs.readFileSync(path.join(DATA, name), 'utf8').includes(SECRET), name);
  assert.ok(!JSON.stringify(await tree.get('mqtt')).includes(SECRET));
  assert.ok(!tree.said().includes(SECRET) && !tree.said().includes(TOKEN));
});

test('another broker can be used instead, and the way back is open', async () => {
  const other = { on: true, automatic: false, address: broker.address, port: broker.port, name: 'addons' };
  const answer = await tree.post('mqtt', { ...other, password: SECRET });
  assert.deepEqual([answer.status, answer.automatic], [200, false]);
  const isConnected = async () => (await tree.get('mqtt')).connected;
  await eventually('it is connected', isConnected, SOON);
  assert.equal((await tree.post('mqtt', { automatic: true })).automatic, true);
  await eventually('it is connected again', isConnected, SOON);
});
