import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import test, { before } from 'node:test';
import { DATA, start } from './help/run-server.js';
import { pause } from './help/wait.js';
import { setPassword } from '../server/password.js';
import { openSignIn } from '../server/sign-in.js';

const PASSWORD = 'három manó & 7 tündér';
const FORM = { 'content-type': 'application/x-www-form-urlencoded' };
const JSON_TYPE = { 'content-type': 'application/json' };
let tree;
before(async () => {
  tree = await start('--no-players');
});
const form = password => new URLSearchParams({ password }).toString();
const cookieOf = answer => answer.headers['set-cookie'][0].split(';')[0];
const signIn = password => tree.raw('POST', '/sign-in', FORM, form(password));
const tool = (args, input) =>
  new Promise(resolve => {
    const p = spawn(process.execPath, [path.join('tools', 'password.js'), '--data', DATA, ...args]);
    p.stdin.end(input);
    p.on('exit', resolve);
  });
let cookie;

test('without a password everything is open', async () => {
  assert.equal((await tree.state()).password, false);
  assert.equal((await tree.raw('GET', '/sign-in')).headers.location, './');
});

test('a password set by request counts at once, for everybody but who set it', async () => {
  for (const password of ['short', 5, undefined, ''])
    assert.equal((await tree.post('password', { password })).status, 400);
  const set = await tree.raw('POST', '/api/password', JSON_TYPE, JSON.stringify({ password: PASSWORD }));
  assert.equal(set.status, 200);
  assert.match(set.headers['set-cookie'][0], /HttpOnly; SameSite=Lax/);
  cookie = cookieOf(set);
  assert.ok(!fs.readFileSync(path.join(DATA, 'settings.json'), 'utf8').includes('manó'));

  assert.equal((await tree.raw('GET', '/api/state', { cookie: 'other=1; ' + cookie })).status, 200);
  for (const address of ['/api/state', '/api/log', '/api/layout', '/api/scan/views', '/own-clips/x.mp4'])
    assert.equal((await tree.raw('GET', address)).status, 401, address);
  for (const what of ['show', 'password', 'sign-out', 'scan/forget'])
    assert.equal((await tree.raw('POST', '/api/' + what, JSON_TYPE, '{"password":null}')).status, 401, what);
  assert.equal((await tree.raw('GET', '/effects/index.js')).status, 200, 'the program itself is no secret');
});

test("instead of the page comes the sign-in page, in the browser's language", async () => {
  const page = await tree.raw('GET', '/', { 'accept-language': 'hu-HU,hu;q=0.9,en;q=0.8' });
  assert.equal(page.status, 401);
  assert.match(page.body, /lang="hu"[^]*Jelszó[^]*Belépés/);
  assert.match((await tree.raw('GET', '/', { 'accept-language': 'de-AT,de;q=0.9' })).body, /lang="de"[^]*Passwort[^]*Anmelden/);
  assert.match((await tree.raw('GET', '/index.html', { 'accept-language': 'fi' })).body, /Sign in/);
  // What was chosen on the page counts more; what we do not speak does not.
  assert.match((await tree.raw('GET', '/', { 'accept-language': 'en', cookie: 'x=1; language=hu' })).body, /Belépés/);
  assert.match((await tree.raw('GET', '/', { 'accept-language': 'hu', cookie: 'language=../en' })).body, /Belépés/);
  assert.match((await tree.raw('GET', '/', { 'accept-language': 'hu', cookie: 'language=xx' })).body, /Belépés/);
  assert.doesNotMatch(page.body, /<script|style=|undefined/);
  assert.equal((await tree.raw('GET', '/frontend/css/sign-in.css')).status, 200);
});

test('signing in, and cookies that are not ours', async () => {
  const right = await signIn(PASSWORD);
  assert.equal(right.status, 303);
  assert.equal(right.headers.location, './');
  assert.equal((await tree.raw('GET', '/', { cookie: cookieOf(right) })).status, 200);
  assert.doesNotMatch(right.headers['set-cookie'][0], /Secure/, 'at home there is only http');
  const [until, signature] = cookieOf(right).slice(5).split('.');
  for (const forged of [
    '',
    'tree=',
    'tree=.',
    `tree=${until}.`,
    `tree=${Number(until) + 1}.${signature}`,
    `tree=${until}.${signature.slice(1)}`,
    `tree=1.${signature}`,
    `tree=Infinity.${signature}`,
  ]) {
    assert.equal((await tree.raw('GET', '/api/state', { cookie: forged })).status, 401, forged);
  }
  assert.equal(
    (await tree.raw('POST', '/sign-in', { ...FORM, origin: 'http://evil.example' }, form(PASSWORD))).status,
    403,
  );
  assert.match((await tree.raw('POST', '/api/sign-out', { cookie })).headers['set-cookie'][0], /^tree=;.*Max-Age=0/);
});

test('behind a proxy with https the cookie is only for https', async () => {
  const file = path.join(DATA, 'settings.json');
  const was = fs.readFileSync(file, 'utf8');
  fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(was), names: ['tree.example.com'] }));
  const proxy = { host: 'tree.example.com', origin: 'https://tree.example.com', 'x-forwarded-proto': 'https' };
  const signed = await tree.raw('POST', '/sign-in', { ...FORM, ...proxy }, form(PASSWORD));
  assert.match(signed.headers['set-cookie'][0], /; Secure$/);
  assert.match(
    (await tree.raw('POST', '/api/sign-out', { ...proxy, cookie: cookieOf(signed) })).headers['set-cookie'][0],
    /Max-Age=0; Secure$/,
  );
  fs.writeFileSync(file, was);
});

test('guessing gets slower and slower, even many at once', async () => {
  const wrong = await signIn('wrong');
  assert.equal(wrong.status, 401);
  assert.match(wrong.body, /not the password/);
  const many = await Promise.all(Array.from({ length: 20 }, (_, i) => signIn('guess ' + i)));
  assert.ok(many.filter(a => a.status === 401).length <= 2, 'three tries are free, and one at a time');
  for (let i = 0; i < 3; i++) await signIn('wrong');
  const page = await signIn(PASSWORD);
  assert.equal(page.status, 429, 'now even the right one has to wait');
  const wait = Number(/Wait (\d+) s/.exec(page.body)[1]);
  assert.ok(wait >= 1 && wait <= 2);
  assert.equal((await tree.raw('GET', '/api/state', { cookie })).status, 200, 'who is signed in notices nothing');
  await pause(wait * 1000 + 100);
  assert.equal((await signIn(PASSWORD)).status, 303);
});

test('a new password from the command line signs everybody out; without one all is open again', async () => {
  assert.equal(await tool([], 'short\n'), 1);
  assert.equal((await tree.raw('GET', '/api/state', { cookie })).status, 200);
  assert.equal(await tool([], 'another password\n'), 0);
  assert.equal((await tree.raw('GET', '/api/state', { cookie })).status, 401);
  assert.equal((await signIn('another password')).status, 303);
  assert.equal(await tool(['--remove']), 0);
  assert.equal((await tree.state()).password, false);
});

test('while a password is hashed others may save their settings, and the last word about it counts', async () => {
  let settings = { fps: 30 };
  const store = {
    read: () => ({ ...settings }),
    write(name, next) {
      settings = next;
    },
  };
  const first = setPassword(store, PASSWORD);
  settings = { fps: 10 };
  await first;
  assert.equal(settings.fps, 10);
  assert.ok(settings.password);
  const second = setPassword(store, 'another password');
  await setPassword(store, null);
  await second;
  assert.deepEqual(settings, { fps: 10 });
});

test('many who guess at once make the owner wait a little, but do not keep them out', async () => {
  const store = {
    password: null,
    read: () => ({}),
    write(name, { password }) {
      this.password = password;
    },
  };
  await setPassword(store, PASSWORD);
  const signInTo = openSignIn();
  const ask = async (address, password) => {
    const req = Object.assign(Readable.from([Buffer.from(form(password))]), {
      headers: {},
      socket: { remoteAddress: address },
    });
    const res = {
      req,
      headersSent: false,
      setHeader() {},
      writeHead(status) {
        this.status = status;
      },
      end() {},
    };
    await signInTo(req, res, store.password);
    return res.status;
  };
  const guesses = Array.from({ length: 30 }, (_, i) => ask('192.0.2.' + i, 'guess'));
  const again = ask('192.0.2.1', 'guess');
  assert.equal(await ask('198.51.100.1', PASSWORD), 303);
  assert.equal(await again, 429, 'one at a time from each');
  assert.ok((await Promise.all(guesses)).every(s => s === 401));
});

test('settings beyond repair keep the door closed, and say how to open it', async () => {
  const file = path.join(DATA, 'settings.json');
  const damage = () => {
    fs.writeFileSync(file, '{');
    fs.writeFileSync(file + '.bak', '{');
  };
  damage();
  assert.equal((await tree.raw('GET', '/api/state')).status, 503);
  const page = await tree.raw('GET', '/', { 'accept-language': 'hu' });
  assert.equal(page.status, 503);
  assert.match(page.body, /Megsérült[^]*password\.js --remove/);
  assert.equal((await tree.raw('GET', '/frontend/css/sign-in.css')).status, 200);
  assert.match(tree.said(), /settings\.json is damaged/);
  assert.equal(await tool([], 'a new password\n'), 0);
  assert.equal((await tree.raw('GET', '/api/state')).status, 401);
  damage();
  assert.equal(await tool(['--remove']), 0);
  assert.equal((await tree.raw('GET', '/api/state')).status, 200);
});
