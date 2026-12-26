/* What the web server does with every request, before and after its route: who may ask, what may be in it, and what is
 * said if it may not. Nothing listens at a port here; what comes in pieces or never ends is in guard.real.js. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import test from 'node:test';
import { findTrees, holdToOneHome } from '../server/api/api.js';
import { ORDER, openOrders } from '../server/home-assistant/orders.js';
import { Refused, withBytes } from '../server/lib/http.js';
import { openWebServer } from '../server/api/web-server.js';
import * as schemas from '../server/api/schemas/index.js';
import { NotSaved } from '../server/storage/store.js';
import { eventually, pause } from './help/wait.js';
import { openWeb } from './help/web.js';

const JSON_TYPE = { 'content-type': 'application/json' };
/** Asks, and resolves to [status, answer]: the word for what is wrong, or all that was said. */
const asking = web => async (method, url, payload, headers = JSON_TYPE) => {
  const { statusCode, body } = await web.inject({ method, url, headers: { host: 'localhost', ...headers }, payload });
  const said = body.startsWith('{') ? JSON.parse(body) : body;
  return [statusCode, said.error ?? said];
};
const inApi = Object.keys(schemas.requests).map(name => name.split(' ')).filter(([, url]) => url.startsWith('/api/'));
const OF_ANOTHER_TREE = { '/api/stream': '?what=pictures&tree=99' };
/** Its body is JSON, or it has none. */
const takesJson = (method, url) => method === 'POST' && !schemas.requests[`POST ${url}`].body?.content;

test('no route is open to other websites, under other names, or without signing in', async t => {
  const { web, store } = await openWeb(t), ask = asking(web);
  for (const [method, url] of inApi) {
    if (url === '/api/health') continue;
    const evil = { ...JSON_TYPE, origin: 'http://evil.example' };
    assert.deepEqual(await ask(method, url, undefined, evil), [403, 'asked from another website'], url);
    assert.equal((await ask(method, url, undefined, { ...JSON_TYPE, host: 'evil.example' }))[0], 403, url);
  }
  store.write('settings', { password: { salt: 'x', hash: 'x', key: 'x' } });
  // Fastify reads %61 as an a; whoever has not signed in gets no farther by that.
  for (const [method, url] of [...inApi, ['GET', '/%61pi/state'], ['GET', '/api/%73tate'], ['GET', '/x/../api/state']]) {
    if (url !== '/api/health') assert.deepEqual(await ask(method, url), [401, 'sign in first'], url);
  }
  assert.equal((await ask('GET', '/frontend/main.js'))[0], 200);
  assert.match((await ask('GET', '/'))[1], /type="password"/);
});

test('every route: another method, another kind of body, none, and what is no object', async t => {
  const { web } = await openWeb(t), ask = asking(web);
  for (const [method, url] of inApi) {
    for (const other of ['PUT', 'DELETE', 'PATCH', 'OPTIONS', 'HEAD', 'TRACE']) assert.equal((await ask(other, url))[0], 405, url);
    if (url === '/api/health') continue;
    const type = { 'content-type': takesJson(method, url) ? 'application/json' : 'application/octet-stream' };
    const elsewhere = `${url}${OF_ANOTHER_TREE[url] ?? '?tree=99'}`;
    assert.deepEqual(await ask(method, elsewhere, undefined, type), [404, 'unknown tree'], url);
    if (!takesJson(method, url)) continue;
    if (!schemas.requests[`GET ${url}`]) assert.deepEqual(await ask('GET', url), [404, 'unknown'], url);
    for (const other of ['text/plain', 'application/x-www-form-urlencoded', 'text/json', '']) {
      assert.deepEqual(await ask('POST', url, '{}', { 'content-type': other }), [415, 'send JSON'], `${url} ${other}`);
    }
    for (const body of ['{', '[]', '5', 'null', '"x"', '\0']) {
      assert.deepEqual(await ask('POST', url, body), [400, 'the body must be a JSON object'], `${url} ${body}`);
    }
    assert.equal((await ask('POST', url, undefined, {}))[0], (await ask('POST', url, '{}'))[0], `${url}: none is {}`);
  }
});

/** What does not fit, and the word for it: the page has texts for many of these. */
const REFUSED = [
  ['show', {}, 'unknown effect'], ['show', { id: 5 }, 'unknown effect'], ['show', { id: 'nothing' }, 'unknown effect'],
  ['show', { id: 'candles', params: [1] }, 'params'], ['profile', { name: 'x', effect: 'candles', params: 5 }, 'a profile needs a name and a known effect'],
  ['show', { id: 'scan', params: { point: { x: 1 } } }, 'params'], ['show', { id: 'candles', go_on: 1 }, 'go_on'],
  ['moment', {}, 'seconds is 1 to 3600, or 0'], ['moment', { seconds: 1.5 }, 'seconds is 1 to 3600, or 0'],
  ['moment', { seconds: 5, id: null }, 'unknown effect'], ['moment', { seconds: 5, brightness: 3 }, 'brightness is 5 to 100'],
  ['lights', { brightness: '50' }, 'brightness is 5 to 100'], ['lights', { fps: 12 }, 'fps is one of 10, 15, 20, 25, 30'],
  ['lights', { on: 1 }, 'on'], ['rotate', { on: true, group: 5 }, 'unknown group'], ['rotate', {}, 'on'],
  ['timetable', { slot: { days: [8], start: '08:00' } }, 'these times make no sense'],
  ['timetable', { on: 'yes' }, 'these times make no sense'], ['received', { port: 80 }, 'port'],
  ['favourite', { id: 'candles' }, 'unknown effect or group'], ['group', { name: 5 }, 'a group needs a name and known shows'],
  ['profile', { name: 'x' }, 'a profile needs a name and a known effect'], ['remove', {}, 'nothing to remove'],
  ['recipe', { name: 'x', layers: [] }, 'not a good recipe'], ['recipe', { name: 'x', layers: [{ block: 'x' }] }, 'not a good recipe'],
  ['look', {}, 'look'], ['look', { fir: 'palm' }, 'look'], ['tree', { id: 'x' }, 'unknown tree'], ['tree', { sample: 5 }, 'sample'],
  ['tree/remove', { id: 1 }, 'unknown tree'], ['password', { password: 'short' }, 'at least 8 characters, or null for none'],
  ['password', {}, 'at least 8 characters, or null for none'], ['mqtt', { port: 0 }, 'port'], ['mqtt', { language: 'x' }, 'language'],
  ['sound', { over: true }, 'listener'], ['sound', { listener: 'a b', over: true }, 'listener'], ['sound', { listener: 'x' }, 'pieces'],
  ['sound', { listener: 'x', made_s: 1, pieces: [] }, 'pieces'], ['microphone', { sensitivity: 5 }, 'sensitivity is -1 to 1'],
  ['microphone', { device: 'x' }, 'device'], ['scan/video', { name: 'x', size: 0 }, 'no_video'], ['scan/by_hand', { strings: 5 }, 'marks'], ['scan/settle', {}, 'clockwise'],
  ['settings-backup/check', {}, 'not ours'],
];

test('what does not fit its schema is refused with the word the page knows', async t => {
  const { web, store } = await openWeb(t), ask = asking(web);
  const before = JSON.stringify([store.read('settings'), store.read('favourites')]);
  for (const [what, body, word] of REFUSED) {
    assert.deepEqual(await ask('POST', `/api/${what}`, body), [400, word], `${what} ${JSON.stringify(body)}`);
  }
  for (const [query, word] of [['', 'what is one or more of pictures, heard, sound, light_show'], ['what=pictures&fps=0', 'fps is 1 to 30'], ['what=pictures&fps=', 'fps is 1 to 30']]) {
    assert.deepEqual(await ask('GET', `/api/stream?${query}`), [400, word]);
  }
  assert.equal(JSON.stringify([store.read('settings'), store.read('favourites')]), before);
});

test('what is not known is left out, and numbers are kept in their range', async t => {
  const { web } = await openWeb(t), ask = asking(web);
  const [, { show }] = await ask('POST', '/api/show', { id: 'candles', params: { count: 1e9, seed: 'x', strange: 'x' }, more: { x: 1 } });
  assert.deepEqual([show.id, Object.keys(show.params), show.params.count < 1000], ['candles', ['count'], true]);
  const [, { look }] = await ask('POST', '/api/look', { height: 99, width: 0, strange: 1 });
  assert.deepEqual(look, { height: 1.7, width: 0.2 });
  const poison = '{"id":"sea","__proto__":{"polluted":1},"constructor":{"prototype":{"polluted":1}},"params":{"__proto__":{"polluted":1}}}';
  assert.equal((await ask('POST', '/api/show', poison))[1].show.id, 'sea');
  assert.equal({}.polluted, undefined);
  const page = { tree: 'slim', id: null, name: '', own: null, fir: null, baubles: true, table: null };
  assert.equal((await ask('POST', '/api/tree', { name: 'Balcony', sample: page }))[0], 200, 'as the page sends it');
});

test('a video may call itself whatever it likes; pictures need the token of whoever sends them', async t => {
  const { web } = await openWeb(t), ask = asking(web);
  for (const type of ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/webm;codecs="vp9, opus"', 'video', '']) {
    assert.deepEqual(await ask('POST', '/api/clip?id=nothing', 'x', { 'content-type': type }), [400, 'unknown effect'], type);
    assert.deepEqual(await ask('POST', '/api/scan/upload?id=x&at=0', 'x', { 'content-type': type }), [404, 'unknown'], type);
  }
  const bytes = { 'content-type': 'application/octet-stream' };
  assert.deepEqual(await ask('POST', '/api/live/pictures?from=0', 'x', bytes), [400, 'Live-Token']);
  assert.deepEqual(await ask('POST', '/api/live/pictures?from=0', 'x', { ...bytes, 'live-token': 'x' }), [410, 'over']);
});

test('how large a body may be is said by its route', async t => {
  const { web } = await openWeb(t), ask = asking(web);
  const sizes = { show: 0.1e6, unknown: 0.1e6, 'live/pictures': 0.45e6, 'scan/upload': 16e6, clip: 50e6, 'settings-backup/check': 10e6 };
  for (const [what, most] of Object.entries(sizes)) {
    const sent = more => ask('POST', `/api/${what}`, '{}', { ...JSON_TYPE, 'content-length': String(most + more) });
    assert.deepEqual(await sent(1), [413, 'too large'], what);
  }
  assert.deepEqual(await ask('POST', '/api/show', '{}', { ...JSON_TYPE, 'transfer-encoding': 'chunked' }), [411, 'the length is missing']);
});

/** A web server with these routes as its API, really listening. Returns its address. */
async function listening(t, { home, api }) {
  const web = openWebServer({ store: { read: () => ({}) }, home, api, root: import.meta.dirname });
  await web.listen({ port: 0, host: '127.0.0.1' });
  t.after(() => web.close());
  return web.server.address().port;
}

test('settings are restored while a request is under way: it is told so, and one whose body comes later finds the new home', async t => {
  let home = { number: 1, own: {} };
  const outer = { treeOf: id => (id === '1' ? home : undefined), trees: () => [home] };
  Object.defineProperty(outer, 'own', { get: () => home.own });
  const waiting = [], untilTold = () => new Promise(done => waiting.push(done));
  async function api(app) {
    findTrees(app, outer);
    app.post('/apart', untilTold);
    app.register(async inside => {
      holdToOneHome(inside, outer);
      inside.post('/slow', untilTold);
      inside.register(withBytes(bytes => bytes.post('/bytes', ({ raw }) => raw.toArray().then(untilTold))));
      // What it wanted to keep belongs to other files now: whatever comes of that, it was too late.
      inside.post('/unsaved', () => untilTold().then(() => {
        throw new NotSaved('look.json', new Error('all settings are other ones since'));
      }));
      inside.post('/which', async ({ tree }) => ({ number: tree.number }));
    });
  }
  const port = await listening(t, { home: outer, api });
  const open = what => {
    const headers = { 'content-length': 2, 'content-type': 'application/json' };
    const request = http.request({ port, method: 'POST', path: `/api/${what}`, headers });
    const answer = new Promise(done =>
      request.on('response', response => {
        let text = '';
        response.on('data', data => (text += data)).on('end', () => done([response.statusCode, JSON.parse(text)]));
      }),
    );
    request.write('{');
    return { answer, finish: () => request.end('}') };
  };
  const late = open('which');
  const others = ['slow', 'bytes', 'unsaved', 'apart'].map(open);
  for (const { finish } of others) finish();
  await eventually('four are under way', () => waiting.length === 4);
  await pause(50);
  home = { number: 2, own: {} };
  late.finish();
  for (const done of waiting) done({ ok: true });
  assert.deepEqual(await late.answer, [200, { number: 2 }]);
  const answers = await Promise.all(others.map(({ answer }) => answer));
  const tooLate = [409, { error: 'changed meanwhile' }];
  assert.deepEqual(answers, [tooLate, tooLate, tooLate, [200, { ok: true }]]);
});

test('on a full disk the lights go off all the same, and nothing flashes any more; the error is told afterwards', async t => {
  const { web, home, store } = await openWeb(t), ask = asking(web), tree = home.treeOf('1');
  const order = openOrders({ home, names: () => ({ shows: [], groups: [], none: '' }) });
  await ask('POST', '/api/lights', '{"brightness":60,"flashing":true}');
  home.saveNow();                        // or the next brightness would be taken for the end of a slider
  // Nothing can be written over a folder, just as on a full disk.
  fs.mkdirSync(store.pathOf('settings.json.tmp'));
  const now = () => [tree.shown().id !== null, tree.state().brightness, home.mayFlash()];
  for (const brightness of [30, 90]) {
    tree.switchLights(true);
    const all = JSON.stringify({ brightness, flashing: false, fps: 10, on: false });
    assert.deepEqual(await ask('POST', '/api/lights', all), [507, 'not saved']);
    assert.deepEqual(now(), [false, 30, false], `${brightness} %: only what is darker or calmer holds`);
  }
  // The same by the broker: an effect that is asked for comes, though its brightness could not be kept.
  await assert.rejects(order(tree, ORDER.LIGHT, '{"state":"ON","brightness":20,"effect":"sea"}'), NotSaved);
  assert.deepEqual([tree.shown().id, tree.state().brightness], ['sea', 20]);
  await order(tree, ORDER.LIGHT, 'OFF');
  await assert.rejects(order(tree, ORDER.LIGHT, '{"state":"ON","brightness":80}'), NotSaved);
  assert.deepEqual(now(), [true, 20, false]);
  fs.rmdirSync(store.pathOf('settings.json.tmp'));
});

test('settings are restored in the middle of a request: the rest of it does nothing to the home there is now', async t => {
  const { web, home, store } = await openWeb(t), ask = asking(web);
  await ask('POST', '/api/tree', '{"name":"Porch"}');
  const restored = { settings: { fps: 20 }, trees: [{ id: '1' }, { id: '2', name: 'Restored' }] };
  const restore = () => home.reopen(
    () => store.writeAll(Object.entries(restored).map(([name, value]) => store.asChange(name, value))),
    () => assert.fail('it can be opened'),
  );
  /** From now on settings are restored while this is waited for. */
  const during = (whose, what) => {
    const act = whose[what];
    whose[what] = async (...given) => {
      await act(...given);
      await restore();
    };
  };
  const tooLate = [409, 'changed meanwhile'];
  during(home, 'allowFlashing');
  assert.deepEqual(await ask('POST', '/api/lights', '{"flashing":false,"fps":10,"on":false}'), tooLate);
  assert.deepEqual([home.fps(), store.read('settings')], [20, restored.settings]);
  during(home.treeOf('2'), 'become');
  const sample = { trunk: 'fir', look: {} };
  assert.deepEqual(await ask('POST', '/api/tree', JSON.stringify({ id: '2', name: 'Late', sample })), tooLate);
  assert.deepEqual(home.listed().map(({ name }) => name ?? ''), ['', 'Restored']);
});

test('a route returns what is sent, or throws why not', async t => {
  async function api(app) {
    findTrees(app, { treeOf: () => ({}), trees: () => [] });
    app.post('/object', async ({ body }) => ({ body }));
    app.post('/nothing', async () => null);
    app.post('/text', async () => 'plain');
    app.post('/bytes', async () => new Uint8Array([111, 107]));
    app.post('/no', async () => {
      throw new Refused(409, 'busy', { why: 'because' });
    });
    app.post('/full', async () => {
      throw new NotSaved('settings', new Error('secret detail'));
    });
    app.post('/bug', async () => {
      throw Object.assign(new Error('secret detail'), { statusCode: 402 });
    });
  }
  const port = await listening(t, { home: {}, api });
  const ask = async (address, body) => {
    const headers = body ? JSON_TYPE : {};
    const answer = await fetch(`http://127.0.0.1:${port}/api${address}`, { method: 'POST', body, headers });
    assert.equal(answer.headers.get('cache-control'), 'no-store');
    return [answer.status, answer.headers.get('content-type').split(';')[0], await answer.text()];
  };
  const json = 'application/json';
  assert.deepEqual(await ask('/object', '{"a":1}'), [200, json, '{"body":{"a":1}}']);
  assert.deepEqual(await ask('/object'), [200, json, '{"body":{}}']);
  assert.deepEqual(await ask('/nothing'), [200, json, 'null']);
  assert.deepEqual(await ask('/text'), [200, 'text/plain', 'plain']);
  assert.deepEqual(await ask('/bytes'), [200, 'application/octet-stream', 'ok']);
  assert.deepEqual(await ask('/no'), [409, json, '{"error":"busy","why":"because"}']);
  assert.deepEqual(await ask('/full'), [507, json, '{"error":"not saved"}']);
  assert.deepEqual(await ask('/bug'), [500, json, '{"error":"failed"}']);
});
