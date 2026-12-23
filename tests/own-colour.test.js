/* When lights are given another colour of their own, and which: with a made-up clock. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { openOwnColour } from '../player/own-colour.js';

const FPS = 30;
const lightOf = colour => colour.reduce((sum, value) => sum + value, 0);
const WHITE = [255, 255, 255];
/** Pictures in one colour; `play` returns when which colour was given to the lights: [{ at, colour }]. */
function lights() {
  const own = openOwnColour();
  let t = 1000;
  return {
    own,
    /** `level(second)`: how bright the picture is, 1 is a light of 100. */
    play(seconds, level) {
      const given = [], began = t;
      for (let i = 0; i < seconds * FPS; i++) {
        const colour = own.due(t);
        if (colour) given.push({ at: t - began, colour });
        const share = typeof level === 'number' ? level : level(t - began);
        own.add(Uint8Array.from({ length: 30 }, (_, k) => Math.round([70, 25, 5][k % 3] * share)), t, 1 / FPS);
        t += 1 / FPS;
      }
      return given;
    },
    changes: (takes_s = 0) => own.changing(t + takes_s),
    now: () => t,
  };
}

test('a colour that nobody knows, or that is far too bright, is replaced once, five seconds after a change', () => {
  for (const theirs of [null, WHITE]) {
    const { own, play, changes } = lights();
    own.heard(theirs);
    changes(15); // the fade of the timetable
    const given = play(400, 1);
    assert.equal(given.length, 1);
    assert.ok(given[0].at >= 20 && given[0].at < 21, `${given[0].at}`);
    assert.deepEqual(given[0].colour, [70, 25, 5], 'about what is on the tree');
  }
});

test('one that is about as bright or darker stays', () => {
  const { own, play, changes } = lights();
  own.heard([100, 60, 20]);
  assert.deepEqual(play(60, 1), []);
  changes();
  assert.deepEqual(play(600, 4), [], 'the pictures have only got brighter');
  own.heard([10, 4, 2]);
  changes();
  assert.deepEqual(play(60, 0.05), [], 'both are faint');
});

test('an effect that swells: once, with the light it usually has, and not again at every low point', () => {
  const { own, play } = lights();
  own.heard(WHITE);
  const swell = second => 1 - 0.7 * Math.cos(second / 2);
  const given = play(1800, swell);
  assert.ok(given.length <= 2, JSON.stringify(given));
  // As a whole the tree gets neither brighter nor darker in that moment.
  const [{ at, colour }] = given;
  assert.ok(Math.abs(lightOf(colour) - 100 * swell(at)) < 25, `${lightOf(colour)} for ${100 * swell(at)}`);
});

test('changes one after the other: nothing in between, and then seldom', () => {
  const { own, play, changes } = lights();
  own.heard(WHITE);
  for (let i = 0; i < 40; i++) {
    changes(1);
    assert.deepEqual(play(3, 1), [], 'somebody is trying one thing after the other');
  }
  assert.equal(play(10, 1).length, 1);
  changes();
  assert.deepEqual(play(200, 0.4), [], 'somewhat darker: it can wait');
  const [{ colour }] = play(100, 0.4);
  assert.ok(lightOf(colour) < 45);
});

test('much darker: soon, for that is how a night begins', () => {
  const { own, play, changes } = lights();
  own.heard(WHITE);
  assert.equal(play(10, 2).length, 1);
  changes();
  const [{ at, colour }] = play(60, 0.1);
  assert.ok(at > 20 && at < 35, `${at}`);
  assert.ok(lightOf(colour) <= 15, `${colour}`);
});

test('one that got lost on the way is given again, but not at once', () => {
  const { own, play } = lights();
  own.heard(WHITE);
  assert.equal(play(10, 1).length, 1);
  own.heard(WHITE);
  const [{ at }] = play(60, 1);
  assert.ok(at > 20 && at < 35, `${at}`);
});

test('pictures of a browser, music or a measuring pattern: nothing, and then five seconds from the end', () => {
  const { own, play, changes } = lights();
  own.heard(null);
  for (let i = 0; i < 200; i++) {
    changes();
    assert.deepEqual(play(0.1, 1), []);
  }
  const [{ at }] = play(10, 1);
  assert.ok(at >= 4.9 && at < 6, `${at}`);
});

test('before the lights are switched off they get a faint one, unless they have one', () => {
  const { own, play, now } = lights();
  own.heard([70, 25, 5]);
  play(5, 1);
  play(2, second => Math.max(0, 1 - second)); // the fade
  const colour = own.beforeDark(now());
  assert.ok(lightOf(colour) >= 10 && lightOf(colour) <= 14, `${colour}`);
  assert.ok(colour[0] > colour[1] && colour[1] >= colour[2], 'still the colour of the tree');
  assert.equal(own.beforeDark(now()), null);
  own.heard(null);
  assert.ok(lightOf(own.beforeDark(now())) <= 14, 'also if nobody knows theirs');
});

test('at the end they are left with what is on them, but never quite dark', () => {
  const { own, play } = lights();
  assert.equal(own.atTheEnd(), null, 'nothing was on them');
  play(5, 1);
  assert.deepEqual(own.atTheEnd(), [70, 25, 5]);
  play(5, 0);
  assert.ok(lightOf(own.atTheEnd()) >= 10 && lightOf(own.atTheEnd()) <= 14);
});
