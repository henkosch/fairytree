/* The effects of data/effects in the page: their code is only read, and handed to the closed box. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { ownShows } from '../frontend/data/own-shows.js';
import { eventually } from './help/wait.js';
import { flashes } from '../effects/engine/flashing.js';
import { strings } from '../effects/engine/draw.js';

const snow = version => ({
  id: 'own-snow',
  version,
  file: 'snow.js',
  mood: 'night',
  defaults: { pace: 2 },
  titles: { en: 'Snow' },
  stories: {},
  flashes: false,
});

test('a show stays the same object as long as it is the same version', () => {
  const [one] = ownShows([snow('a')]);
  const [again] = ownShows([snow('a')]);
  const [other] = ownShows([snow('b')]);
  assert.equal(one.effect, again.effect);
  assert.notEqual(one.effect, other.effect);
  assert.equal(one.effect.id, 'own-snow');
  assert.equal(one.effect.mood, 'night');
  assert.deepEqual(one.effect.defaults, { pace: 2 });
  assert.deepEqual(one.titles, { en: 'Snow' });
});

test('the files it shares are read too, each after those it needs, and its code goes nowhere but into the box', async t => {
  const files = {
    'snow.js':
      "import { placesOf } from 'magic-fairy-tree';\nimport { a } from \"./_a.js\";\nimport './_b.js';\nexport default {};",
    '_a.js': "export { a } from './_b.js';",
    '_b.js': "import { c } from './_c.js';\nexport const a = c;",
    '_c.js': 'export const c = 1;',
  };
  const asked = [];
  const opened = [];
  t.mock.method(globalThis, 'fetch', async address => {
    const name = String(address).split('/').at(-1);
    asked.push(String(address));
    return { ok: true, text: async () => files[name] ?? 'export {};' };
  });
  // As much of a browser as the box needs to be opened.
  const frame = {
    setAttribute() {},
    remove() {},
    contentWindow: {
      postMessage(message, to, [port]) {
        port.onmessage = ({ data }) => {
          opened.push(data);
          port.postMessage({ problem: '{"message":"enough"}' });
          port.close();
        };
      },
    },
  };
  globalThis.document = {
    hidden: false,
    createElement: () => frame,
    body: { append: () => setTimeout(() => frame.onload()) },
  };
  t.after(() => {
    delete globalThis.document;
  });

  const [{ effect }] = ownShows([snow('c')]);
  assert.equal(effect.colors(0, { string: 1, pace: 2 }), null, 'nothing yet');
  await eventually('the box is opened', () => opened.length);
  const [{ code, beside, question }] = opened;
  assert.equal(code, files['snow.js']);
  assert.deepEqual(
    beside.map(one => one.name),
    ['_c.js', '_b.js', '_a.js'],
  );
  assert.deepEqual(
    question.layout.strings.map(s => s.points.length),
    strings().map(s => s.length),
  );
  assert.ok(asked.includes('own-effects/c/snow.js'));
});

test('whether it flashes is measured on its pictures', async () => {
  const leds = strings().map(s => s.length);
  const size = 3 * leds.reduce((a, n) => a + n, 0);
  const run = period => ({
    leds,
    frames: async (from, count) => ({
      ms: 1,
      frames: Uint8Array.from({ length: size * count }, (_, i) =>
        (from + Math.floor(i / size)) % period < period / 2 ? 255 : 0,
      ),
    }),
  });
  assert.equal(await flashes({ run: run(6) }, {}, 3), true);
  assert.equal(await flashes({ run: run(1000) }, {}, 3), false);
});
