/* When lights are given another colour of their own, and which: with a made-up clock. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { openOwnColour } from '../player/own-colour.js';

const FPS = 30;
const lightOf = colour => colour.reduce((sum, value) => sum + value, 0);
const WHITE = [255, 255, 255], GOLD = [70, 25, 5], BLUE = [5, 25, 70];
/** Lights that echo what they are given, unless `answer` says something else. Pictures in one colour; `play` returns when
 * which colour was given to the lights: [{ at, colour }]. */
function lights({ has = null, answer = colour => colour } = {}) {
  const own = openOwnColour();
  let t = 1000, theirs = has;
  return {
    own,
    has: () => theirs,
    /** They have another one now, as if somebody had chosen it in their own app. */
    choose(colour) {
      theirs = colour;
    },
    /** `level(second)`: how bright the picture is, 1 is a light of 100. */
    play(seconds, level, colour = GOLD) {
      const given = [], began = t;
      for (let i = 0; i < seconds * FPS; i++) {
        if (i % FPS === 0) own.heard(answer(theirs), t);
        const next = own.due(t);
        if (next) given.push({ at: t - began, colour: next });
        theirs = next ?? theirs;
        const share = typeof level === 'number' ? level : level(t - began);
        own.add(Uint8Array.from({ length: 30 }, (_, k) => Math.round(colour[k % 3] * share)), t, 1 / FPS);
        t += 1 / FPS;
      }
      return given;
    },
    changes: (takes_s = 0) => own.changing(t + takes_s),
    now: () => t,
  };
}

test('five seconds after a change is over they get the colour of the pictures, once', () => {
  for (const has of [null, WHITE, [1, 0, 0]]) {
    const { play, changes } = lights({ has });
    changes(15); // the fade of the timetable
    const given = play(1200, 1);
    assert.equal(given.length, 1);
    assert.ok(given[0].at >= 20 && given[0].at < 21, `${given[0].at}`);
    assert.deepEqual(given[0].colour, GOLD);
  }
});

test('after every clear change again: darker, brighter, or in another colour; and not if it is about the same', () => {
  const { play, changes, has } = lights();
  const after = (level, colour) => {
    changes(1);
    return play(20, level, colour).length;
  };
  assert.equal(after(1), 1);
  assert.equal(after(1.2), 0, 'about the same');
  assert.equal(after(0.3), 1, 'darker');
  assert.equal(after(1), 1, 'brighter');
  assert.equal(after(1, BLUE), 1, 'blue');
  assert.deepEqual(has(), BLUE);
  assert.equal(after(0.1, BLUE), 1, 'for the night');
  assert.ok(lightOf(has()) <= 13, `${has()}`);
  assert.equal(after(0.05, BLUE), 0, 'both are faint');
});

test('an effect that swells counts with its middle, and is not given again and again', () => {
  const { play, has } = lights();
  const swell = second => 1 - 0.8 * Math.cos(second / 3);
  assert.ok(play(1800, swell).length <= 2);
  assert.ok(Math.abs(lightOf(has()) - 100) < 40, `${has()}`);
});

test('changes one after the other: nothing in between, and then ten seconds apart at least', () => {
  const { play, changes } = lights();
  for (let i = 0; i < 40; i++) {
    changes(1);
    assert.deepEqual(play(3, 1 + (i % 2)), [], 'somebody is trying one thing after the other');
  }
  assert.equal(play(5, 1).length, 1);
  const moments = [];
  for (let i = 0; i < 6; i++) {
    changes();
    moments.push(...play(6, i % 2 ? 1 : 0.2).map(({ at }) => 6 * i + at));
  }
  assert.ok(moments.length >= 2);
  assert.ok(moments.every((at, i) => !i || at - moments[i - 1] >= 9.9), `${moments}`);
});

test('one that got lost on the way is given once more', () => {
  const string = lights({ has: WHITE });
  assert.equal(string.play(6, 1).length, 1);
  string.choose(WHITE); // it never got there
  assert.equal(string.play(8, 1).length, 0, 'not at once');
  assert.equal(string.play(10, 1).length, 1);
  assert.equal(string.play(600, 1).length, 0, 'now they have it');
  string.choose(WHITE);
  assert.equal(string.play(60, 1).length, 1, 'somebody has chosen something else in their app');
});

test('lights that echo and suddenly cannot say what they have were given a scene in their app', () => {
  const string = lights();
  assert.equal(string.play(20, 1).length, 1);
  string.choose(null);
  assert.equal(string.play(20, 1).length, 1);
});

test('lights that never say what they were given get it once, others that go on saying what they had twice', () => {
  for (const [says, times] of [[null, 1], [WHITE, 2], [undefined, 1]]) {
    const { play, changes } = lights({ answer: () => says });
    assert.equal(play(3 * 3600, 1).length, times, `${says}`);
    changes();
    assert.equal(play(600, 0.2).length, times, 'another brightness is another matter');
  }
});

test('the same in the dark, where nobody sees it: a faint one', () => {
  for (const [says, times] of [[null, 2], [WHITE, 2], [[8, 3, 1], 0]]) {
    const { own, play, now, changes } = lights({ answer: () => says });
    own.heard(says, now());
    play(4, 1);
    const given = [];
    for (let i = 0; i < 600; i++) {
      changes();
      play(1, 0);
      const colour = own.inTheDark(now());
      if (colour) given.push(colour);
    }
    assert.equal(given.length, times, `${says}`);
    for (const colour of given) assert.ok(lightOf(colour) >= 10 && lightOf(colour) <= 14, `${colour}`);
  }
  assert.ok(lightOf(lights().own.inTheDark(0)) <= 14, 'also if nobody knows theirs, and nothing was on them yet');
});

test('pictures of a browser, music or a measuring pattern: nothing, and then five seconds from the end', () => {
  const { play, changes } = lights();
  for (let i = 0; i < 200; i++) {
    changes();
    assert.deepEqual(play(0.1, 1), []);
  }
  const [{ at }] = play(10, 1);
  assert.ok(at >= 4.9 && at < 6, `${at}`);
});

test('at the end they are left with what is on them, but never quite dark', () => {
  const { own, play } = lights();
  assert.equal(own.atTheEnd(), null, 'nothing was on them');
  play(5, 1);
  assert.deepEqual(own.atTheEnd(), GOLD);
  play(5, 0);
  assert.ok(lightOf(own.atTheEnd()) >= 10 && lightOf(own.atTheEnd()) <= 14);
});
