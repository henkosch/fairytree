/* When lights are given another colour of their own, and which: with a made-up clock. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { openOwnColour } from '../player/own-colour.js';

const FPS = 30;
const lightOf = colour => colour.reduce((sum, value) => sum + value, 0);
const WHITE = [255, 255, 255];
const HOUR = 3600;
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
    says: colour => own.heard(colour, t),
  };
}

test('a colour that nobody knows, or that is far too bright, is replaced once, five seconds after a change', () => {
  for (const theirs of [null, WHITE]) {
    const { play, changes, says } = lights();
    says(theirs);
    changes(15); // the fade of the timetable
    const given = play(400, 1);
    assert.equal(given.length, 1);
    assert.ok(given[0].at >= 20 && given[0].at < 21, `${given[0].at}`);
    assert.deepEqual(given[0].colour, [70, 25, 5], 'about what is on the tree');
  }
});

test('one that is about as bright or darker stays', () => {
  const { play, changes, says } = lights();
  says([100, 60, 20]);
  assert.deepEqual(play(60, 1), []);
  changes();
  assert.deepEqual(play(600, 4), [], 'the pictures have only got brighter');
  says([10, 4, 2]);
  changes();
  assert.deepEqual(play(60, 0.05), [], 'both are faint');
});

test('an effect that swells: once, with the light it usually has, and not again at every low point', () => {
  const { play, says } = lights();
  says(WHITE);
  const swell = second => 1 - 0.7 * Math.cos(second / 2);
  const given = play(1800, swell);
  assert.ok(given.length <= 2, JSON.stringify(given));
  // As a whole the tree gets neither brighter nor darker in that moment.
  const [{ at, colour }] = given;
  assert.ok(Math.abs(lightOf(colour) - 100 * swell(at)) < 25, `${lightOf(colour)} for ${100 * swell(at)}`);
});

test('changes one after the other: nothing in between, and then seldom', () => {
  const { play, changes, says } = lights();
  says(WHITE);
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
  const { play, changes, says } = lights();
  says(WHITE);
  assert.equal(play(10, 2).length, 1);
  changes();
  const [{ at, colour }] = play(60, 0.1);
  assert.ok(at > 20 && at < 35, `${at}`);
  assert.ok(lightOf(colour) <= 15, `${colour}`);
});

/** So many seconds, in each of which the lights say that they have this colour; how often they were given one. */
function playedOn(seconds, { play, says }, colour, level = 1) {
  let given = 0;
  for (let i = 0; i < seconds; i++) {
    says(colour);
    given += play(1, level).length;
  }
  return given;
}

test('one that got lost on the way is given once more, but not at once', () => {
  const string = lights(), { play, says } = string;
  says(WHITE);
  assert.equal(play(10, 1).length, 1);
  assert.equal(playedOn(15, string, WHITE), 0);
  assert.equal(playedOn(20, string, WHITE), 1);
  assert.equal(playedOn(20, string, [70, 25, 5]), 0, 'now they have it');
  assert.equal(playedOn(400, string, WHITE), 2, 'somebody has chosen something bright in their app');
});

test('lights that never say what they were given get it once, others that go on saying what they had twice', () => {
  for (const [says, times] of [[null, 1], [WHITE, 2]]) {
    const string = lights();
    assert.equal(playedOn(2.9 * HOUR, string, says), times);
    assert.equal(playedOn(0.4 * HOUR, string, says), 1, 'and after hours once more');
    string.changes();
    assert.equal(playedOn(600, string, says, 0.2), times, 'another brightness is another matter');
  }
});

test('the same in the dark, where nobody sees it', () => {
  for (const [says, times] of [[null, 2], [WHITE, 2], [[8, 3, 1], 0]]) {
    const { own, play, now, says: heard } = lights();
    play(5, 1);
    let given = 0;
    for (let i = 0; i < 600; i++) {
      play(1, 0);
      heard(says);
      if (own.inTheDark(now())) given++;
    }
    assert.equal(given, times, `${says}`);
  }
});

test('lights whose driver knows nothing of what they have: what they were given is theirs', () => {
  const { play } = lights();
  assert.equal(play(4 * HOUR, 1).length, 1);
});

test('pictures of a browser, music or a measuring pattern: nothing, and then five seconds from the end', () => {
  const { play, changes, says } = lights();
  says(null);
  for (let i = 0; i < 200; i++) {
    changes();
    assert.deepEqual(play(0.1, 1), []);
  }
  const [{ at }] = play(10, 1);
  assert.ok(at >= 4.9 && at < 6, `${at}`);
});

test('before the lights are switched off they get a faint one, unless they have one', () => {
  const { own, play, now, says } = lights();
  says([70, 25, 5]);
  play(5, 1);
  play(2, second => Math.max(0, 1 - second)); // the fade
  const colour = own.inTheDark(now());
  assert.ok(lightOf(colour) >= 10 && lightOf(colour) <= 14, `${colour}`);
  assert.ok(colour[0] > colour[1] && colour[1] >= colour[2], 'still the colour of the tree');
  assert.equal(own.inTheDark(now()), null);
  assert.ok(lightOf(lights().own.inTheDark(0)) <= 14, 'also if nobody knows theirs, and nothing was on them yet');
});

test('at the end they are left with what is on them, but never quite dark', () => {
  const { own, play } = lights();
  assert.equal(own.atTheEnd(), null, 'nothing was on them');
  play(5, 1);
  assert.deepEqual(own.atTheEnd(), [70, 25, 5]);
  play(5, 0);
  assert.ok(lightOf(own.atTheEnd()) >= 10 && lightOf(own.atTheEnd()) <= 14);
});
