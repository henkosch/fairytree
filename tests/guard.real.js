/* What strangers, broken programs and bad luck can send. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import test, { before } from 'node:test';
import { DATA, start } from './help/run-server.js';
import { eventually } from './help/wait.js';
import {
  PAGE_FOLDERS, isEncrypted, isFromHomeAssistant, isPublic, mayConnect, refusal, SANDBOX_POLICY,
} from '../server/api/guard.js';
import { sendFile } from '../server/lib/http.js';
import { openWebServer } from '../server/api/web-server.js';
import { openStore } from '../server/storage/store.js';

const JSON_TYPE = { 'content-type': 'application/json' };
const settings = value => {
  fs.mkdirSync(DATA, { recursive: true });
  fs.writeFileSync(path.join(DATA, 'settings.json'), JSON.stringify(value));
};
let tree;
before(async () => {
  tree = await start('--no-players');
});
const alive = async () =>
  assert.equal((await tree.state()).version, JSON.parse(fs.readFileSync('package.json', 'utf8')).version);
/** Bytes as they are, for what no HTTP library would send. */
const bytes = text =>
  new Promise(resolve => {
    const s = net.connect(tree.port, '127.0.0.1', () => s.write(text));
    let answer = '';
    s.on('data', d => {
      answer += d;
    });
    s.on('close', () => resolve(answer));
    s.on('error', () => resolve(answer));
    setTimeout(() => s.destroy(), 400);
  });

test('Home Assistant asks for its own people, under any name; nobody else is taken for it', t => {
  t.after(() => delete process.env.TREE_HOME_ASSISTANT);
  const from = (remoteAddress, headers = {}) => ({ method: 'GET', socket: { remoteAddress }, headers });
  const itsPage = { host: 'home.example', origin: 'https://home.example' };
  const refused = address => refusal(from(address, itsPage), 0)?.[0] ?? null;
  assert.equal(isFromHomeAssistant(from('172.30.32.2')), false, 'only where it is an app');
  assert.equal(refused('172.30.32.2'), 403);
  for (const how of ['only', 'open']) {
    process.env.TREE_HOME_ASSISTANT = how;
    assert.equal(isFromHomeAssistant(from('172.30.32.2')), true);
    assert.equal(isFromHomeAssistant(from('172.30.33.7')), false, 'another app');
    assert.equal(refused('172.30.32.2'), null);
    assert.equal(refused('192.0.2.7'), 403);
    assert.equal(mayConnect({ remoteAddress: '172.30.32.2' }), true);
    assert.equal(mayConnect({ remoteAddress: '127.0.0.1' }), true);
    assert.equal(mayConnect({ remoteAddress: '192.0.2.7' }), how === 'open');
  }
});

test('as an app of Home Assistant it tells others on this computer only that it is well', async t => {
  const store = openStore(fs.mkdtempSync(path.join(os.tmpdir(), 'tree-app-')));
  t.after(() => fs.rmSync(store.pathOf('.'), { recursive: true, force: true }));
  const api = async app => {
    for (const address of ['/state', '/log']) app.get(address, () => ({ secret: true }));
    app.post('/show', () => ({ secret: true }));
  };
  const server = openWebServer({ store, api, root: '.' });
  await server.listen({ port: 0, host: '127.0.0.1' });
  t.after(() => server.close());
  t.after(() => delete process.env.TREE_HOME_ASSISTANT);
  const ask = async (address, how) => {
    const answer = await fetch(`http://127.0.0.1:${server.server.address().port}${address}`, how);
    return [answer.status, await answer.text()];
  };
  const post = { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' };
  const everything = [['/'], ['/api/state'], ['/api/log'], ['/api/show', post], ['/api/health', post], ['/sign-in'], ['/frontend/main.js']];
  for (const how of [undefined, 'open', 'only']) {
    if (how) process.env.TREE_HOME_ASSISTANT = how;
    assert.deepEqual(await ask('/api/health'), [200, '{"ok":true}'], how);
    for (const [address, what] of everything) {
      const [status, text] = await ask(address, what);
      assert.equal(status === 403, how === 'only', `${how} ${address}`);
      if (how === 'only') assert.ok(!text.includes('secret'));
    }
  }
  for (const name of ['settings.json', 'settings.json.bak']) fs.writeFileSync(store.pathOf(name), '{"passw');
  assert.deepEqual(await ask('/api/health'), [503, '{"ok":false}'], 'nobody comes in any more');
  assert.equal((await ask('/api/state'))[0], 403);
});

test('names that can only mean this computer are fine, others are not', () => {
  const ask = (host, names) => refusal({ method: 'GET', headers: { host } }, 0, names);
  for (const host of [
    'localhost:8765',
    '192.0.2.7',
    '192.0.2.7:8765',
    '[2001:db8::1]:8765',
    'raspberrypi',
    'Tree:8765',
    'tree.local',
    'TREE.local.:8765',
    'pi.lan',
    'x.home.arpa',
    os.hostname(),
  ])
    assert.equal(ask(host), null, host);
  for (const host of [
    'evil.example',
    'evil.example:8765',
    '192.0.2.7.evil.example',
    'local.evil.example',
    'xlocal.com',
    'tree.local.evil.example',
  ])
    assert.equal(ask(host)[0], 403, host);
  for (const host of [undefined, '', 'a b', 'x@y', 'a/b', '[::1', 'a:b:c'])
    assert.equal(ask(host)[0], 400, String(host));
  assert.equal(ask('Tree.Example.com', ['tree.example.com']), null);
  assert.equal(ask('evil.example', 'not a list')[0], 403);
  process.env.TREE_NAMES = 'a.example, tree.example.org';
  assert.equal(ask('tree.example.org:443'), null);
  assert.equal(ask('b.example')[0], 403);
  delete process.env.TREE_NAMES;
});

test('a page that asks under a name of the owner', () => {
  const ask = (origin, names, host = 'localhost:8765') => refusal({ method: 'POST', headers: { host, origin } }, 0, names)?.[0] ?? null;
  // Just the name: opened as usual, or at the very port that is asked.
  const name = ['tree.example.com'];
  assert.equal(ask('https://tree.example.com', name), null);
  assert.equal(ask('http://tree.example.com', name), null);
  assert.equal(ask('http://tree.example.com:8765', name, 'tree.example.com:8765'), null);
  assert.equal(ask('https://tree.example.com:3000', name), 403, 'another program of the same computer');
  assert.equal(ask('https://tree.example.com:3000', name, 'tree.example.com'), 403);
  // The whole of it: that and nothing else.
  const whole = ['https://Tree.example.com:8443/'];
  assert.equal(ask('https://tree.example.com:8443', whole), null);
  assert.equal(ask('https://tree.example.com:8443', whole, 'tree.example.com'), null);
  for (const origin of ['http://tree.example.com:8443', 'https://tree.example.com', 'https://x.tree.example.com:8443'])
    assert.equal(ask(origin, whole, new URL(origin).host), 403, origin);
  assert.equal(ask('https://tree.example.com', [...whole, ...name]), null, 'both ways');
  // At home no name has to be said, but the port counts.
  assert.equal(ask('http://pi.lan:8765', [], 'pi.lan:8765'), null);
  assert.equal(ask('http://pi.lan:3000', [], 'pi.lan:8765'), 403);
  assert.equal(ask('https://', ['https://']), 403);
});

test('before signing in one gets the program, and nothing else', () => {
  // These three, and of all else in the program's folder nothing.
  const folders = fs.readdirSync('.', { withFileTypes: true }).filter(entry => entry.isDirectory());
  assert.deepEqual(folders.map(({ name }) => name).filter(name => isPublic(`/${name}/x.js`)), PAGE_FOLDERS);
  for (const file of [
    '/',
    '/index.html',
    // The start page is not public: the sign-in page stands in its place.
    '/frontend/index.html',
    '/shared/node/log.js',
    '/sign-in',
    '/frontend',
    '/package.json',
    '/data/settings.json',
    '/api/state',
    '/api/scan/state',
    '/own-clips/p-1.mp4',
    '/own-effects/1/snow.js',
    '/new-folder/film.mp4',
    '/x/frontend/main.js',
    '//frontend/main.js',
    '/Frontend/main.js',
    '/settings.json',
    'frontend/main.js',
    '',
  ]) {
    assert.equal(isPublic(file), false, file);
  }
});

test('another website can neither ask nor change anything', async () => {
  const show = JSON.stringify({ id: 'aurora' });
  const shown = (await tree.state()).show.id;
  // Its name points at our address (DNS rebinding).
  assert.equal((await tree.raw('GET', '/api/state', { host: 'evil.example' })).status, 403);
  // Or it sends a form or a request from its own pages.
  for (const origin of [
    'http://evil.example',
    'http://localhost:1',
    'https://localhost.evil.example',
    'null',
    'file://',
  ]) {
    assert.equal((await tree.raw('POST', '/api/show', { origin, ...JSON_TYPE }, show)).status, 403, origin);
  }
  for (const type of ['text/plain', 'application/x-www-form-urlencoded', undefined])
    assert.equal((await tree.raw('POST', '/api/show', type ? { 'content-type': type } : {}, show)).status, 415);
  assert.equal((await tree.state()).show.id, shown);
  // Our own page may.
  assert.equal(
    (
      await tree.raw(
        'POST',
        '/api/show',
        { host: 'tree.local:8765', origin: 'http://tree.local:8765', ...JSON_TYPE },
        show,
      )
    ).status,
    200,
  );
  assert.equal((await tree.state()).show.id, 'aurora');
});

test('behind a reverse proxy, under a name of its own', async () => {
  const from = { origin: 'https://tree.example.com', ...JSON_TYPE };
  const show = JSON.stringify({ id: 'sea' });
  assert.match(
    (await tree.raw('POST', '/api/show', { host: 'tree.example.com', ...from }, show)).body,
    /settings\.json/,
  );
  settings({ names: ['tree.example.com'] });
  assert.equal((await tree.raw('POST', '/api/show', { host: 'tree.example.com', ...from }, show)).status, 200);
  assert.equal(
    (await tree.raw('POST', '/api/show', { host: 'localhost:8765', ...from }, show)).status,
    200,
    'a proxy that asks under our own name',
  );
  assert.equal(
    (
      await tree.raw(
        'POST',
        '/api/show',
        { host: 'tree.example.com', ...JSON_TYPE, origin: 'https://evil.example' },
        show,
      )
    ).status,
    403,
  );
});

test("no path leads out of the page's folder, or ends the server", async () => {
  for (const file of [
    '/%00',
    '/index.html%00',
    '/..%2fserver.js',
    '/..%5cserver.js',
    '/%2e%2e/server.js',
    '/../server.js',
    '/....//server.js',
    '/index.html::$DATA',
    '/index.html:x',
    '/.gitignore',
    // One file, one address: this one has rules of its own.
    '/frontend/sandbox/FRAME.html',
    '/Frontend/sandbox/frame.html',
    '/frontend/sandbox/frame.html.',
    '/INDEX.html',
    '/frontend/../package.json',
    '/frontend/../../package.json',
    '/package.json',
    '/server.js',
    '/server/main.js',
    '/data/settings.json',
    '/shared/node/log.js',
    '/shared/node./log.js',
    '/shared/../shared/node/log.js',
    '/shared/Node/log.js',
    '/frontend/index.html',
    '/con',
    '/nul',
    '/aux.js',
    '/C:/Windows/win.ini',
    '//evil.example/x',
    '/own-clips/..%2fsettings.json',
    '/own-clips/../settings.json',
    '/own-clips/',
    '/effects',
    '/effects/',
    '/%',
    '/%ff',
    '/' + 'a'.repeat(5000),
  ]) {
    const { status, body } = await tree.raw('GET', file);
    assert.ok(status >= 400 && status < 500, `${file}: ${status}`);
    assert.ok(body.length < 200, file);
  }
  await alive();
});

test('malformed and oversized requests are refused', async () => {
  for (const body of ['{', '5', '[]', '"x"', 'null', '\0'])
    assert.equal((await tree.raw('POST', '/api/show', JSON_TYPE, body)).status, 400, body);
  assert.equal(
    (
      await tree
        .raw('POST', '/api/show', JSON_TYPE, JSON.stringify({ id: 'sea', x: 'x'.repeat(200000) }))
        .catch(() => ({ status: 413 }))
    ).status,
    413,
  );
  assert.equal(
    (await tree.raw('POST', '/api/clip?id=candles', { 'content-length': '60000000' }).catch(() => ({ status: 413 })))
      .status,
    413,
  );
  assert.equal(
    (await tree.raw('POST', '/api/show', { 'transfer-encoding': 'chunked', ...JSON_TYPE }, '{}')).status,
    411,
  );
  for (const method of ['PUT', 'DELETE', 'OPTIONS', 'TRACE'])
    assert.equal((await tree.raw(method, '/api/state')).status, 405);
  assert.equal((await tree.raw('POST', '/index.html')).status, 405);
  assert.match(await bytes('GET / HTTP/1.1\r\n\r\n'), /^HTTP\/1\.1 400/);
  assert.match(await bytes('\x16\x03\x01 what is this\r\n\r\n'), /^HTTP\/1\.1 400/);
  assert.match(await bytes('GET //%00 HTTP/1.1\r\nHost: x\r\n\r\n'), /^HTTP\/1\.1 4/);
  assert.match(await bytes('GET http://[ HTTP/1.1\r\nHost: x\r\n\r\n'), /^HTTP\/1\.1 4/);
  await bytes(
    'POST /api/show HTTP/1.1\r\nHost: x\r\nContent-Type: application/json\r\nContent-Length: 50\r\n\r\n{"id"',
  ); // and hangs up
  await bytes('POST /api/clip?id=candles HTTP/1.1\r\nHost: x\r\nContent-Length: 50000\r\n\r\nabc');
  await alive();
});

test('something large that is refused is not read to its end', async () => {
  const ask = head =>
    new Promise(resolve => {
      const s = net.connect(tree.port, '127.0.0.1', () => s.write(`${head}\r\nHost: x\r\n\r\nabc`));
      const began = performance.now();
      let answer = '';
      s.on('data', d => {
        answer += d;
      });
      s.on('error', () => {});
      s.on('close', () => resolve({ status: Number(answer.split(' ')[1]), ms: performance.now() - began }));
    });
  for (const [what, length, status] of [
    ['scan/upload?id=x&at=0', 16000001, 413],
    ['clip?id=nothing', 40000000, 400],
    ['show', 90000, 415],
    ['unknown', 90000, 404],
  ]) {
    const { status: got, ms } = await ask(`POST /api/${what} HTTP/1.1\r\nContent-Length: ${length}`);
    assert.equal(got, status, what);
    assert.ok(ms < 2000, 'the connection is closed at once');
  }
});

test("encrypted is what came through the owner's proxy over https", () => {
  const names = ['tree.example.com'];
  const https = { 'x-forwarded-proto': 'https' };
  for (const headers of [
    { host: 'tree.example.com' },
    { host: 'localhost:8765', 'x-forwarded-host': 'tree.example.com' },
    { host: 'localhost', origin: 'https://tree.example.com' },
  ]) {
    assert.equal(isEncrypted({ headers: { ...headers, ...https } }, names), true);
    assert.equal(isEncrypted({ headers }, names), false);
    assert.equal(isEncrypted({ headers: { ...headers, 'x-forwarded-proto': 'http' } }, names), false);
  }
  assert.equal(isEncrypted({ headers: { host: 'raspberrypi:8765', ...https } }, names), false);
  assert.equal(isEncrypted({ headers: { host: 'tree.example.com', ...https } }, ['https://tree.example.com']), true);
});

test('every answer carries the rules for the browser', async () => {
  for (const file of ['/', '/api/state', '/effects/index.js', '/nothing.js']) {
    const { headers } = await tree.raw('GET', file);
    assert.match(headers['content-security-policy'], /default-src 'self'/);
    assert.doesNotMatch(headers['content-security-policy'], /unsafe/);
    assert.equal(headers['x-content-type-options'], 'nosniff');
  }
});

test('the closed box of the effect editor gets rules of its own', async () => {
  const frame = await fetch(tree.url + 'frontend/sandbox/frame.html');
  const besideIt = await fetch(tree.url + 'frontend/sandbox/box.js');
  assert.equal(frame.headers.get('content-security-policy'), SANDBOX_POLICY);
  assert.match(besideIt.headers.get('content-security-policy'), /default-src 'self'/);
});

test('files that cannot be saved end the request, not the server', async () => {
  fs.rmSync(path.join(DATA, 'favourites.json'), { force: true });
  fs.mkdirSync(path.join(DATA, 'favourites.json.tmp'));
  const { status, error } = await tree.post('favourite', { id: 'sea', on: true });
  assert.deepEqual([status, error], [507, 'not saved']);
  fs.rmdirSync(path.join(DATA, 'favourites.json.tmp'));
  assert.equal((await tree.post('favourite', { id: 'sea', on: true })).status, 200);
});

test('a download left halfway leaves no file open', async () => {
  const file = path.join(DATA, 'large.mp4');
  fs.writeFileSync(file, Buffer.alloc(20e6));
  const server = http.createServer((req, res) => sendFile(req, res, file));
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  // The lowest free number goes to the next file that is opened.
  const lowest = () => {
    const fd = fs.openSync(file);
    fs.closeSync(fd);
    return fd;
  };
  const { port } = server.address();
  const free = lowest();
  for (let k = 0; k < 5; k++)
    await new Promise(done => {
      const r = http.get({ port, host: '127.0.0.1', headers: k % 2 ? { range: 'bytes=100-' } : {} }, answer =>
        answer.once('data', () => {
          r.destroy();
          done();
        }),
      );
      r.on('error', () => {});
    });
  await eventually('all closed', () => lowest() === free, 3000);
  const part = await fetch(`http://127.0.0.1:${port}/`, { headers: { range: 'bytes=-10' } });
  assert.equal(part.status, 206);
  assert.equal(part.headers.get('content-range'), 'bytes 19999990-19999999/20000000');
  assert.equal((await part.arrayBuffer()).byteLength, 10);
  assert.equal((await fetch(`http://127.0.0.1:${port}/`, { headers: { range: 'bytes=20000000-' } })).status, 416);
  server.close();
});

const ffmpeg = spawnSync('ffmpeg', ['-version']).status === 0;
test('clips of own shows go into the data folder', { skip: !ffmpeg && 'no ffmpeg' }, async () => {
  const film = path.join(DATA, 'film.webm');
  spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=90x120:rate=30:duration=3', film]);
  const send = id =>
    fetch(`${tree.url}api/clip?id=${encodeURIComponent(id)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'video/webm' },
      body: fs.readFileSync(film),
    });
  const { saved } = await tree.post('profile', { name: 'x', effect: 'candles', params: {} });
  for (const id of ['p-other', '../evil', '']) assert.equal((await send(id)).status, 400, id);
  assert.equal((await send(saved)).status, 200);
  assert.deepEqual(fs.readdirSync(path.join(DATA, 'clips')).sort(), [saved + '.jpg', saved + '.mp4']);
  const clip = await fetch(tree.url + 'own-clips/' + saved + '.mp4', { headers: { range: 'bytes=0-99' } });
  assert.equal(clip.status, 206);
  assert.equal(clip.headers.get('content-type'), 'video/mp4');
  await clip.arrayBuffer();
});
