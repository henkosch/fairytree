/* The closed box of the effect editor: what may come out of it, and that its
 * walls stand. tests/page-sandbox-for-real.js attacks it in a browser. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { settled } from './help/wait.js';
import { SANDBOX_POLICY } from '../server/api/guard.js';
import { readEffect, readFrames, readProblem } from '../shared/sandbox-answers.js';
import { readSandboxFiles } from '../effects/engine/sandbox-files.js';
import { streamOf } from '../frontend/sandbox/stream.js';
import { flashes, record } from '../frontend/sandbox/recording.js';
import { tryOut } from '../frontend/panels/code/trial.js';
import { treeOf } from '../tools/lib/measure.js';

const ROOT = path.join(import.meta.dirname, '..');
const read = async name => fs.readFileSync(path.join(ROOT, name), 'utf8');
const rules = f => assert.throws(f, e => e.known?.reason === 'rules');

test('pictures are taken only in the size that was asked for', () => {
  const good = { frames: new Uint8Array([1, 2, 255]).buffer, ms: 0.5 };
  assert.deepEqual([...readFrames(good, 3).frames], [1, 2, 255]);
  for (const bad of [
    { ...good, frames: new ArrayBuffer(4) },
    { ...good, frames: new ArrayBuffer(0) },
    { ...good, frames: [1, 2, 3] },
    { ...good, frames: new Float64Array(3) },
    { ...good, frames: { byteLength: 3 } },
    { ...good, frames: null },
    { ...good, ms: NaN },
    { ...good, ms: -1 },
    { ...good, ms: Infinity },
    { ...good, ms: undefined },
    {},
  ])
    rules(() => readFrames(bad, 3));
});

test('what the code says about itself is cut down to what the page can use', () => {
  const told = {
    isObject: true,
    title: '  My <b>star</b> ',
    story: { hu: 'x'.repeat(9999), long: 'no' },
    mood: 'calm',
    colors: 'function',
    forString: 'undefined',
    defaults: {
      speed: 1,
      colour: [1, 2, 3],
      text: 'x',
      deep: { a: 1 },
      'bad name': 1,
      list: [1, 2],
      fn: null,
      ...Object.fromEntries(Array.from({ length: 200 }, (_, k) => ['n' + k, k])),
    },
  };
  const { mood, defaults, titles, stories } = readEffect(JSON.stringify(told));
  assert.equal(mood, 'calm');
  assert.equal(defaults.speed, 1);
  assert.deepEqual(defaults.colour, [1, 2, 3]);
  assert.equal(defaults.text, undefined);
  assert.equal(defaults.deep, undefined);
  assert.equal(defaults['bad name'], undefined);
  assert.equal(defaults.list, undefined);
  assert.ok(Object.keys(defaults).length <= 60);
  assert.ok(titles.en.length < 100);
  assert.ok(stories.hu.length <= 400);
  assert.ok(!stories.long);
  readEffect('{"isObject":true,"colors":"function","forString":"undefined","defaults":{"__proto__":{"polluted":1}}}');
  assert.equal({}.polluted, undefined);
  for (const [bad, reason] of [
    [{ isObject: false }, 'no_export'],
    [{ isObject: true }, 'no_colors'],
    [{ ...told, mood: 'x' }, 'mood'],
    [{ ...told, defaults: 5 }, 'defaults'],
    [{ ...told, title: [1] }, 'no_text'],
    [{ ...told, forString: 'number' }, 'no_function'],
  ]) {
    assert.throws(
      () => readEffect(JSON.stringify(bad)),
      e => e.known?.reason === reason,
      reason,
    );
  }
  for (const bad of ['', 'x', 'null', '[]', '5', undefined, {}, `"${'x'.repeat(30000)}"`]) rules(() => readEffect(bad));
});

test('a mistake is a short text, a reason we know, and a place that can exist', () => {
  assert.deepEqual(readProblem('{"message":"x is not defined","line":3,"column":7,"at":2.5}'), {
    message: 'x is not defined',
    line: 3,
    column: 7,
    at: 2.5,
  });
  assert.deepEqual(readProblem('{"message":"endless","loop":4}'), {
    message: 'endless',
    line: 4,
    column: 1,
    loop: true,
  });
  assert.deepEqual(readProblem('{"message":5,"line":-1,"column":"x","at":-2,"loop":1.5,"reason":"constructor"}'), {
    message: '',
  });
  assert.deepEqual(
    readProblem(
      JSON.stringify({ message: 'y'.repeat(900), reason: 'no_colour', values: { is: 'z'.repeat(900), n: { a: 1 } } }),
    ),
    { message: 'y'.repeat(500), reason: 'no_colour', values: { is: 'z'.repeat(100), n: '[object Object]' } },
  );
  for (const bad of ['x', '[]', undefined]) rules(() => readProblem(bad));
});

test('the frame has its own policy, and what the server adds fits it', async () => {
  const html = (await read('frontend/sandbox/frame.html')).replaceAll('\r', '');
  const [, policy] = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html);
  const scripts = [...html.matchAll(/<script>([^]*?)<\/script>/g)];
  assert.equal(scripts.length, 1);
  const hash = createHash('sha256').update(scripts[0][1]).digest('base64');
  assert.equal(
    policy,
    `default-src 'none'; script-src 'sha256-${hash}' blob:; worker-src blob:; connect-src 'none'; base-uri 'none'; form-action 'none'`,
    'after a change in frame.html this hash has to stand in its policy',
  );
  assert.ok(html.indexOf('Content-Security-Policy') < html.indexOf('<script>'));
  assert.doesNotMatch(await read('frontend/sandbox/box.js'), /sandbox', '(?!allow-scripts'\))/);
  assert.equal(SANDBOX_POLICY, `${policy}; frame-ancestors 'self'; sandbox allow-scripts`);
});

test('the frame passes on one answer to each question, and ends a worker that says more', async () => {
  const [, script] = /<script>([^]*)<\/script>/.exec(await read('frontend/sandbox/frame.html'));
  const parent = {};
  const listeners = [];
  let worker = null;
  const world = {
    origin: 'null',
    parent,
    addEventListener: (type, f) => listeners.push(f),
    URL: Object.assign(class extends URL {}, { createObjectURL: () => 'blob:x' }),
    Blob: class {},
    ArrayBuffer,
    JSON,
    Object,
    Worker: class {
      constructor() {
        worker = this;
        this.got = [];
      }
      postMessage(m) {
        this.got.push(m);
      }
      terminate() {
        this.ended = true;
      }
    },
  };
  world.self = world;
  vm.runInNewContext(script, world);
  const port = {
    said: [],
    postMessage(m) {
      this.said.push(m);
    },
  };
  listeners[0]({ source: {}, ports: [port] });
  assert.equal(port.onmessage, undefined, 'only the page that opened it is listened to');
  listeners[0]({ source: parent, ports: [port] });
  port.onmessage({ data: { files: [], code: '', helpers: 'h', host: 'i', question: { bytes: 0 } } });
  worker.onmessage({ data: { told: '', more: 'x' } });
  assert.deepEqual({ ...port.said[0] }, { told: '' }, 'nothing else goes along');
  port.onmessage({ data: { question: { from: 0, count: 1, bytes: 6 } } });
  worker.onmessage({ data: { frames: new ArrayBuffer(6), ms: 1 } });
  assert.equal(port.said[1].frames.byteLength, 6);
  worker.onmessage({ data: { frames: new ArrayBuffer(6), ms: 1 } });
  assert.equal(port.said[2].problem, '{"reason":"rules"}');
  assert.equal(worker.ended, true);
  for (const bad of [{ frames: new ArrayBuffer(7), ms: 1 }, { told: 'x'.repeat(30000) }, { told: 5 }, null, 'x']) {
    port.onmessage({ data: { files: [], code: '', helpers: 'h', host: 'i', question: { bytes: 6 } } });
    worker.onmessage({ data: bad });
    assert.equal(port.said.at(-1).problem, '{"reason":"rules"}');
    assert.equal(worker.ended, true);
  }
});

test('in a frame that belongs to a website the file does nothing', async () => {
  const [, script] = /<script>([^]*)<\/script>/.exec(await read('frontend/sandbox/frame.html'));
  const parent = {};
  const port = { postMessage: () => assert.fail() };
  for (const origin of ['https://fairytree.app', 'http://localhost:8765', undefined]) {
    const listeners = [];
    const world = { origin, parent, addEventListener: (type, f) => listeners.push(f) };
    world.self = world;
    vm.runInNewContext(script, world);
    for (const listen of listeners) listen({ source: parent, ports: [port] });
    assert.equal(port.onmessage, undefined, String(origin));
  }
});

test('the library is whole, and every file comes after those it needs', async () => {
  const files = await readSandboxFiles(read);
  const names = files.map(f => f.name);
  for (const { name, text } of files)
    for (const [, other] of text.matchAll(/^(?:import|export)\b[^;]*?from\s*'([^']+)'/gm)) {
      const at = names.indexOf(new URL(other, 'http://x/' + name).pathname.slice(1));
      assert.ok(at >= 0 && at < names.indexOf(name), `${name} needs ${other}`);
    }
  assert.ok(files.reduce((a, f) => a + f.text.length, 0) < 150000, 'small enough to be read again for every version');
});

/** A box that needs no browser. */
const fakeBox = (colour, leds = [2, 1]) => ({
  leds,
  closed: false,
  asked: [],
  told: [], // what a microphone has heard
  async frames(from, count, params, { to } = {}) {
    this.asked.push([from, count]);
    if (to) this.told.push(to);
    const each = 3 * leds.reduce((sum, some) => sum + some, 0);
    return {
      ms: 1,
      frames: Uint8Array.from({ length: each * count }, (_, i) =>
        colour(from + Math.floor(i / each), i % each, params),
      ),
    };
  },
});

test('the tree plays the pictures a little ahead, and the last one stays when there is no newer', async () => {
  const box = fakeBox((f, i, p) => (p.dark ? 0 : 10 * f + i));
  const stream = streamOf(box, {}, () => assert.fail());
  const at = (f, string) => stream.effect.colors(f / 30, { string });
  assert.equal(at(0, 1), null, 'nothing yet: what was before goes on');
  await settled();
  assert.deepEqual(
    [at(0, 1), at(0, 2), at(1, 1)],
    [
      [
        [0, 1, 2],
        [3, 4, 5],
      ],
      [[6, 7, 8]],
      [
        [10, 11, 12],
        [13, 14, 15],
      ],
    ],
  );
  await settled();
  const asked = box.asked.length;
  assert.deepEqual(at(5, 2), [[56, 57, 58]]);
  await settled();
  // It does not run far ahead.
  assert.ok(box.asked.length - asked <= 3);
  assert.ok(box.asked.every(([, count]) => count === 4));
  box.frames = async () => {
    throw Object.assign(new Error(), { problem: { reason: 'closed' } });
  };
  assert.deepEqual(at(500, 2), at(501, 2));
  assert.ok(at(500, 2)[0][0] > 0, 'the last picture stays');
  box.closed = true; // and nobody asks it any more
  const tuned = fakeBox((f, i, p) => (p.dark ? 0 : 9));
  const other = streamOf(tuned, {}, () => {});
  other.effect.colors(0, { string: 1 });
  await settled();
  other.tune({ dark: 1 });
  await settled();
  assert.deepEqual(other.effect.colors(0, { string: 1 })[0], [0, 0, 0]);
});

test('whether it flashes is measured on its pictures, on the tree they were made for', async () => {
  // Not the tree on the screen: without a picture in 3D that is another one.
  const layout = treeOf('1x50');
  const leds = [50];
  const still = fakeBox(() => 200, leds);
  const flashing = fakeBox(number => (number % 6 < 3 ? 255 : 0), leds);
  const recording = await record(still, {}, { seconds: 3 });
  assert.equal(recording.frames.length, 90);
  assert.equal(recording.ms, 1);
  assert.equal(await flashes(recording, layout), false);
  assert.equal(await flashes(await record(flashing, {}, { seconds: 3 }), layout), true);
});

test('one that moves to sound is tried without a beat, too, as when a microphone begins', async () => {
  const boxOf = made => ({ ...fakeBox(() => 90), ready: Promise.resolve(made) });
  const [moves, others] = [boxOf({ sound: true }), boxOf({ sound: false })];
  for (const box of [moves, others]) await tryOut(box, 5, { mayFlash: () => true });
  assert.deepEqual(moves.told.map(({ pieces }) => pieces.map(({ beat }) => beat)), [[null]]);
  assert.deepEqual(others.told, []);
});

test('where nothing may flash a good program is let through, whatever tree is on the screen', async () => {
  const layout = treeOf('1x50');
  const tried = draw =>
    tryOut({ ...fakeBox(draw, [50]), layout, ready: Promise.resolve('made') }, 0, { mayFlash: () => false });
  assert.deepEqual(await tried(() => 200), { made: 'made' });
  const { problem } = await tried(number => (number % 6 < 3 ? 255 : 0));
  assert.deepEqual(problem, { flashing: true });
});
