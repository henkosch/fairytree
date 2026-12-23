/* What is wrong is said in plain words (web/app/panels/code/problems.js). */
import assert from 'node:assert/strict';
import test from 'node:test';
import { check } from '../../web/app/panels/code/checks.js';
import { explain, isUnknown, missingHelper } from '../../web/app/panels/code/problems.js';
import { checkFrame } from '../../web/shared/frame-check.js';
import { MISTAKES } from './browser-mistakes.js';
import { englishText, hasText } from './english.js';

const said = problem => explain(problem, englishText, hasText);

for (const [kind, name, messages] of MISTAKES) {
  test(`a mistake is explained in plain words, whichever browser found it: ${kind}`, () => {
    const words = englishText(`code.wrong.${kind}`, { name });
    for (const message of messages) assert.equal(said({ message }), words, message);
  });
}

test('what nobody knows is said as the browser says it', () => {
  assert.equal(said({ message: 'My own words.' }), 'My own words.');
});

test('an endless loop, and reasons of ours, have words of their own', () => {
  assert.equal(said({ loop: true, line: 3 }), englishText('code.wrong.loop'));
  assert.equal(said({ reason: 'dark', values: {}, message: 'x' }), 'It stays dark');
});

test('a helper that was called otherwise before is told by its new name', () => {
  const message = "The requested module 'x' does not provide an export named 'dist3'";
  assert.equal(said({ message }), 'dist3 is called distance now.');
});

test('a helper that only has to be imported is known', () => {
  assert.equal(missingHelper({ message: 'glow is not defined' }), 'glow');
  assert.equal(missingHelper({ message: "Can't find variable: foo" }), null, 'foo is no helper');
  assert.equal(missingHelper({}), null);
});

test('a name nobody knows is something else than a wrong use of one', () => {
  assert.equal(isUnknown({ message: 'glow is not defined' }), true);
  assert.equal(isUnknown({ message: 'P is not iterable' }), false);
});

test('a tree that stays dark is called dark', async () => {
  const leds = [200, 200];
  const frames = async (from, count) => ({ ms: 1, frames: new Uint8Array(3 * 400 * count) });
  const seen = await check({ leds, frames }, {}, { told() {} });
  assert.deepEqual(seen, [{ key: 'light', value: 0, verdict: 'dark' }]);
});

test('a colour with a number missing is called what it is', () => {
  const reasonFor = colour => {
    try {
      checkFrame([colour], 1, 2);
      return null;
    } catch (e) {
      return e.known.reason;
    }
  };
  assert.equal(reasonFor([1, 2, 3]), null);
  assert.equal(reasonFor([1, 2, NaN]), 'number_missing');
  assert.equal(reasonFor([1, 2]), 'no_colour');
  assert.equal(reasonFor([1, 2, 300]), 'no_colour');
});
