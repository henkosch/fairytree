/* What is wrong is said in plain words (web/app/panels/code/problems.js). */
import assert from 'node:assert/strict';
import test from 'node:test';
import { check } from '../../web/app/panels/code/checks.js';
import * as meaning from '../../web/app/panels/code/meaning.js';
import { explain, isUnknown, missingHelper, troubleOf } from '../../web/app/panels/code/problems.js';
import * as source from '../../web/app/panels/code/source.js';
import { checkFrame } from '../../web/shared/frame-check.js';
import { MISTAKES } from './browser-mistakes.js';
import { englishText, hasText } from './english.js';

/** What effects could import when the first ones were written in the page's editor. */
const HELPERS_BEFORE = [
  ...['TAU', 'mod', 'clamp', 'smooth', 'rgb', 'lerp3', 'ramp', 'turnBy', 'dist3', 'dot3', 'tilted'],
  ...['Random', 'h01', 'noise', 'noise3', 'fbm3', 'ZTOP', 'REACH', 'strings', 'allLeds', 'landmarks', 'geo'],
  ...['likeFirst', 'bulbId', 'heightOf', 'radiusAt', 'onSurface', 'spiral', 'wide', 'wire', 'repeat', 'onNewTree'],
  ...['blank', 'glow', 'cover', 'spot', 'settle', 'paintBy', 'addTo', 'tintTo', 'glints', 'blink'],
  ...['dimmed', 'awake', 'slow', 'glimmer', 'byNight', 'happenings', 'alive', 'hit', 'pulse', 'beatAt'],
  ...['rise', 'soft', 'uneven', 'between', 'lighter'],
];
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

test('a helper that is gone is told as that, with what to use', () => {
  const missing = name => said({ message: `The requested module 'x' does not provide an export named '${name}'` });
  assert.equal(missing('heightOf'), 'There is no heightOf any more. Every place knows it: place.height.');
  assert.match(missing('spot'), /^There is no spot any more\. .*glow\(/);
});

test('every helper of the first version is still there, or is told what became of it', async () => {
  const helpers = await import('../../web/effects/helpers.js');
  for (const name of HELPERS_BEFORE) {
    if (name in helpers) continue;
    const message = `The requested module 'x' does not provide an export named '${name}'`;
    assert.notEqual(said({ message }), englishText('code.wrong.no_export_named', { name }), name);
  }
});

test('a place that is read by numbers is told by its names, and where that stands', () => {
  const program = line =>
    [
      "import { paintBy, placesOf } from 'magic-fairy-tree';",
      'export default {',
      'colors(time, settings) {',
      line,
      '} };',
    ].join('\n');
  const problem = { reason: 'number_missing', values: {}, message: '' };
  const troubleIn = line => troubleOf(problem, program(line), { source, meaning, t: englishText, has: hasText });
  const first = troubleIn('    return paintBy(settings, (height, angle, place) => [9 * place[4], 0, 0]);');
  assert.equal(first.said, englishText('code.wrong.numbered', { was: 'place[4]', now: 'place.z' }));
  assert.equal(first.line, 4);
  const taken = troubleIn('    return placesOf(settings).map(([h, a, x, y, z]) => [h, 0, 0]);');
  const names = '{ height, angle, x, y, z }';
  assert.equal(taken.said, englishText('code.wrong.numbered', { was: '[h, a, x, y, z]', now: names }));
  // A list of something else is read by numbers for good.
  const colours = '    return placesOf(settings).map(() => settings.colours.map(colour => colour[2]));';
  assert.deepEqual(meaning.numberedPlaces(program(colours)), []);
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
