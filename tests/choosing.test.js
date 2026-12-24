/* What somebody chooses on a tree: whoever chooses last wins, and what a browser is trying makes way. */
import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { openChoosing } from '../server/choosing.js';
import { Refused, outsideHome, respond, takesBytes, wholeBody } from '../server/http.js';
import { openRequests } from '../server/requests.js';
import { find } from '../effects/engine/catalogue/catalogue.js';
import { eventually, pause } from './help/wait.js';

/** A tree that writes down what its parts are asked. */
function made({ shown = { id: 'disco', params: {} }, wouldFlash = async () => true, isHeldBack = true } = {}) {
  const asked = [];
  const note =
    name =>
    (...what) => {
      asked.push([name, ...what]);
      return true;
    };
  const program = Object.fromEntries(
    ['pick', 'switchOn', 'switchOff', 'setRotation', 'next', 'setTimetable', 'follow', 'setBrightness', 'replace'].map(
      name => [name, note(name)],
    ),
  );
  const { setRotation } = program;
  program.setRotation = (on, group, isKept) => {
    isKept?.();
    return setRotation(on, group);
  };
  const tree = { shown };
  const live = { end: note('end'), calm: note('calm') };
  const received = {
    makeWay: () => {
      tree.madeWay = true;
    },
  };
  const show = { get: () => tree.shown, isHeldBack: () => isHeldBack, renewed: note('renewed') };
  const music = { makeWay() {} };
  const moments = { latest: () => 0, isCovering: () => false, makeWay() {}, end() {}, dimmed() {} };
  const choosing = openChoosing({ show, program, live, received, music, moments, find, wouldFlash });
  return Object.assign(tree, { asked, choosing, names: () => asked.map(([name]) => name) });
}

test('whatever somebody chooses ends an older choice, and what a browser is trying', () => {
  const ways = {
    'a show': tree => tree.chooseShow().put('sea', {}),
    'lights on': tree => tree.switchLights(true),
    'lights off': tree => tree.switchLights(false),
    turns: tree => tree.rotate(true, 'favourites'),
    next: tree => tree.next(),
    'the timetable again': tree => tree.followTimetable(),
  };
  for (const [name, choose] of Object.entries(ways)) {
    const tree = made();
    const { choosing, asked } = tree;
    const { isLatest } = choosing.chooseShow();
    assert.ok(isLatest(), name);
    choose(choosing);
    assert.ok(!isLatest(), name);
    // Another light program plays on when the lights are switched on again: that is no show somebody chose.
    assert.equal(!!tree.madeWay, !name.startsWith('lights'), name);
    assert.deepEqual(asked[0], ['end', name === 'lights off' ? 'lights' : 'chosen'], name);
    assert.equal(asked.length, 2, name);
  }
});

test('what says nothing about the picture leaves a browser alone', () => {
  const { choosing, names } = made();
  const { isLatest } = choosing.chooseShow();
  choosing.setBrightness(50);
  assert.ok(isLatest(), 'the brightness is no choice of a show');
  choosing.rotate(false);
  assert.ok(!isLatest());
  choosing.setTimetable({ on: false });
  assert.deepEqual(names(), ['setBrightness', 'setRotation', 'setTimetable']);
});

test('what is held back is checked: it goes if it flashes, unless something else is on by then', async () => {
  const flashing = made();
  await flashing.choosing.checkHeldBack();
  assert.deepEqual(flashing.names(), ['replace']);

  const still = made({ wouldFlash: async () => false });
  await still.choosing.checkHeldBack();
  assert.deepEqual(still.names(), ['renewed'], 'it is seen as it is meant');

  const broken = made({ wouldFlash: () => Promise.reject(new Error('broken')) });
  await broken.choosing.checkHeldBack();
  assert.deepEqual(broken.names(), [], 'what cannot be checked just now stays held back');

  const changed = made();
  const checking = changed.choosing.checkHeldBack();
  changed.shown = { id: 'sea', params: {} };
  await checking;
  assert.deepEqual(changed.names(), []);

  const free = made({ isHeldBack: false });
  await free.choosing.checkHeldBack();
  assert.deepEqual(free.names(), []);

  const closed = made();
  const last = closed.choosing.checkHeldBack();
  closed.choosing.close();
  await last;
  assert.deepEqual(closed.names(), [], 'a closed tree puts nothing in its place');
});

test('settings are restored while a request is under way: it is told so, and one whose body comes later finds the new home', async t => {
  let home = { number: 1, own: {} };
  const outer = { treeOf: id => (id === '1' ? home : undefined), trees: () => [home] };
  Object.defineProperty(outer, 'own', { get: () => home.own });
  const waiting = [];
  const handlers = {
    'POST slow': () => new Promise(done => waiting.push(done)),
    'POST bytes': takesBytes(({ req }) => wholeBody(req).then(() => new Promise(done => waiting.push(done)))),
    'POST apart': outsideHome(() => new Promise(done => waiting.push(done))),
    'POST which': ({ tree }) => ({ number: tree.number }),
  };
  const store = { read: () => ({}) };
  const server = http.createServer(
    openRequests({ store, home: outer, handlerOf: async request => handlers[request], web: import.meta.dirname }),
  );
  t.after(() => server.close());
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const { port } = server.address();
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
  const others = ['slow', 'bytes', 'apart'].map(open);
  for (const { finish } of others) finish();
  await eventually('three are under way', () => waiting.length === 3);
  await pause(50);
  home = { number: 2, own: {} };
  late.finish();
  for (const done of waiting) done({ ok: true });
  assert.deepEqual(await late.answer, [200, { number: 2 }]);
  const answers = await Promise.all(others.map(({ answer }) => answer));
  const tooLate = [409, { error: 'changed meanwhile' }];
  assert.deepEqual(answers, [tooLate, tooLate, [200, { ok: true }]]);
});

test('a handler returns what is sent, or throws why not', async t => {
  const handlers = {
    '/object': ({ body, name }) => ({ body, name }),
    '/nothing': () => null,
    '/text': () => 'plain',
    '/no': () => {
      throw new Refused(409, 'busy', { why: 'because' });
    },
    '/bug': () => {
      throw new Error('secret detail');
    },
    '/bytes': takesBytes(async ({ req, body }) => ({ body: body ?? null, length: (await wholeBody(req)).length })),
  };
  const server = http.createServer((req, res) =>
    respond(req, res, async () => ({ handler: handlers[req.url], about: { name: 'x' } })),
  );
  t.after(() => server.close());
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const ask = async (address, body) => {
    const answer = await fetch(`http://127.0.0.1:${server.address().port}${address}`, { method: 'POST', body });
    return [answer.status, answer.headers.get('content-type'), await answer.text()];
  };
  const json = 'application/json';
  assert.deepEqual(await ask('/object', '{"a":1}'), [200, json, '{"body":{"a":1},"name":"x"}']);
  assert.deepEqual(await ask('/object'), [200, json, '{"body":{},"name":"x"}']);
  assert.deepEqual(await ask('/object', '[1]'), [400, json, '{"error":"the body must be a JSON object"}']);
  assert.deepEqual(await ask('/nothing'), [200, json, 'null']);
  assert.deepEqual(await ask('/text'), [200, 'text/plain; charset=utf-8', 'plain']);
  assert.deepEqual(await ask('/no'), [409, json, '{"error":"busy","why":"because"}']);
  assert.deepEqual(await ask('/bug'), [500, json, '{"error":"failed"}']);
  assert.deepEqual(await ask('/bytes', '[1]'), [200, json, '{"body":null,"length":3}']);
});
