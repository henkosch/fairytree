/* A program in a link: #code=... (frontend/own/code-links.js). */
import assert from 'node:assert/strict';
import test from 'node:test';
import { exampleFile, readOurs } from '../help/editor.js';
import { LARGEST, packCode, unpackCode } from '../../frontend/own/code-links.js';
import { codeIn } from '../../effects/engine/catalogue/settings.js';

const TEXT = `${await readOurs(exampleFile('lost_star'))}// árvíztűrő 🎄\n`;
const PACKED = await packCode(TEXT);

test('a program goes into a link and comes back', async () => {
  assert.ok(PACKED.length < 3000, `${PACKED.length} letters`);
  assert.equal(await unpackCode(PACKED), TEXT);
});

test('it is found in the address, and only there', () => {
  assert.equal(codeIn(`#code=${PACKED}`), PACKED);
  assert.equal(codeIn(`#code=${PACKED}&tree=slim`), PACKED);
  for (const hash of ['', '#show=sea', '#code=', '#code=a b', '#code=<b>']) assert.equal(codeIn(hash), null, hash);
});

test('a program that is too long for a link gets none', async () => {
  const cannotBeSqueezed = Array.from({ length: 30000 }, (_, i) => ((i * 7919) % 65521).toString(36)).join(' ');
  assert.equal(await packCode(cannotBeSqueezed), null);
});

test('a bad link harms nobody', async () => {
  const bad = {
    'without its end': PACKED.slice(0, -20),
    'without its beginning': PACKED.slice(5),
    'far too long': 'a'.repeat(20000),
    'far too short': 'xx',
    'with a letter that cannot be': '*',
    empty: '',
  };
  for (const [name, word] of Object.entries(bad)) assert.equal(await unpackCode(word), null, name);
});

test('nor does one that unpacks to far more than any program', async () => {
  const squeezed = new Blob(['a'.repeat(LARGEST * 40)]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  const bomb = Buffer.from(await new Response(squeezed).arrayBuffer()).toString('base64url');
  assert.ok(bomb.length < 12000, 'short enough for a link');
  assert.equal(await unpackCode(bomb), null);
});
