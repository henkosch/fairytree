/* What the strings really get: fades, tuning, lights off, and strings that do
 * not fit the layout. The levels pattern is handy, LED 1 shows its first value.
 */
import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { flowing, forget, keep, made, picture, QUICK, RETURN_MS, show } from './help/made-up-tree.js';
import { eventually, pause } from './help/wait.js';
import { now } from '../common/clock.js';

const FADE_MS = 3000;
const lamp = made(1);
const RED = 3;
const levels = (...values) => ['levels', { values, step_s: 1000 }];
/** Whether a value never jumps: by `step`, and by `speed` a second more where frames are missing. */
const smooth = (frames, values, step, speed) =>
  values.every((v, i) => !i || Math.abs(v - values[i - 1]) < step + (speed * (frames[i].at - frames[i - 1].at)) / 1000);
let tree;
before(async () => {
  await lamp.power();
  tree = await keep([{ driver: 'govee', address: lamp.address, leds: 200 }], {
    show: { id: null, params: {}, start: now() },
    pace: QUICK,
  });
  await eventually('dark, but ours', () => lamp.streaming && lamp.frames.length > 0);
});
after(async () => {
  await tree.close();
  await lamp.power(false);
});

test('a change of show blends without a flash, even in the middle of another', async () => {
  assert.ok(picture(lamp).every(v => v === 0));
  forget([lamp]);
  show(tree, ...levels(200));
  await pause(FADE_MS / 2);
  show(tree, ...levels(100));
  await pause(FADE_MS);
  await eventually('the last one', () => picture(lamp)[RED] === 101);
  const reds = lamp.frames.map(f => f.rgb[RED]);
  // On a busy computer frames are missing, so a step up may be large. But a flash
  // would go beyond both, or fall at once, and a cut would have nothing in between.
  assert.ok(Math.max(...reds) < 160 && reds.every((v, i) => !i || reds[i - 1] - v < 25), reds.join(' '));
  assert.ok(new Set(reds.filter(v => v > 3 && v < 98)).size >= 8, reds.join(' '));
});

test('tuning shows at once, and a show that does not work changes nothing', async () => {
  const start = now();
  show(tree, ...levels(100), start);
  await pause(100);
  show(tree, ...levels(200), start);
  await pause(FADE_MS + 300);
  show(tree, ...levels(50), start);
  await eventually('the new value, far sooner than a blend', () => picture(lamp)[RED] === 52, FADE_MS / 2);
  show(tree, 'levels', { values: null }, start);
  show(tree, 'nonsense');
  await pause(300);
  assert.equal(picture(lamp)[RED], 52);
  await eventually('still playing', () => flowing(lamp));
});

test('another show below changes nothing in the pictures of a browser, and no older one ever comes back', async () => {
  const start = now() + 0.3;
  let from = 0;
  const send = () => {
    for (; from < (now() - start) * 30 + 30; from++)
      tree.addPictures(from, [{ leds: 200, rgb: Buffer.alloc(600, from % 200).toString('base64') }]);
  };
  tree.setLive({ start });
  send();
  const sending = setInterval(send, 100).unref();
  const GREEN = 4;
  await pause(1600);
  forget([lamp]);
  for (let k = 0; k < 40; k++) {
    show(tree, ...levels(100 + k));
    await pause(60 + 7 * (k % 9));
  }
  clearInterval(sending);
  tree.setLive({ start, end: now(), fade_s: 15 });
  const seen = lamp.frames.map(f => f.rgb[GREEN]);
  const steps = seen.slice(1).map((v, i) => (v - seen[i] + 200) % 200);
  assert.ok(seen.length > 60 && steps.every(s => s < 100), seen.join(' '));
  // While it fades that softly somebody switches the lights off.
  await pause(1000);
  tree.setLive({ start, end: now(), fade_s: 1 });
  tree.setShow({ id: null, params: {}, start: now(), fade_s: 1 });
  await pause(2000);
  assert.ok(
    picture(lamp).every(v => v === 0),
    'dark at once',
  );
});

test('the brightness glides, but a measuring pattern is as bright as it says', async () => {
  const start = now();
  const light = f => f.rgb.reduce((a, v) => a + v, 0);
  show(tree, 'velvet', {}, start);
  await pause(FADE_MS + 300);
  const bright = light(lamp.frames.at(-1));
  const from = lamp.frames.length;
  tree.setLight({ level: 0.3, over_s: 0.6 });
  await pause(700);
  await eventually('darker', () => light(lamp.frames.at(-1)) < 0.5 * bright);
  const frames = lamp.frames.slice(from);
  const seen = frames.map(light);
  assert.ok(seen.at(-1) > 0.2 * bright && smooth(frames, seen, 0.15 * bright, 2 * bright), seen.join(' '));
  show(tree, ...levels(200));
  await eventually('all of it', () => picture(lamp)[RED] === 200);
  tree.setLight({ level: 1, over_s: 0 });
});

test('saved as a profile, the picture goes on under another name', async () => {
  const start = now();
  show(tree, 'velvet', {}, start);
  await pause(FADE_MS + 300);
  const from = lamp.frames.length;
  tree.setShow({ id: 'p-mine', effect: 'velvet', params: { burgundy: [0, 0, 255] }, start });
  // Without a fade: the new colour is there at once.
  await eventually(
    'blue',
    () => lamp.frames.slice(from).some(f => f.rgb.some((v, j) => j % 3 === 2 && v > 60)),
    FADE_MS / 2,
  );
});

test('lights off is dark, and stays dark after a power cut', async () => {
  show(tree, null);
  await eventually('dark', () => picture(lamp).every(v => v === 0), FADE_MS + 1000);
  await lamp.power(false);
  await eventually('gone', () => tree.state()[0].ok === false);
  forget([lamp]);
  await lamp.power();
  await eventually('dark again', () => lamp.streaming && lamp.frames.length > 0, RETURN_MS);
  assert.ok(picture(lamp).every(v => v === 0));
  show(tree, 'space');
  await eventually('on again', () => flowing(lamp) && picture(lamp).some(v => v > 0), 2000);
});

test('strings that do not fit the layout play what fits', async () => {
  const short = await made(3).power();
  const odd = await keep(
    [
      { driver: 'simulated', leds: 250 },
      { driver: 'govee', address: short.address, leds: 50 },
      { driver: 'simulated', leds: 10 },
      { driver: 'nonsense' },
    ],
    { show: { id: 'candles', params: {}, start: now() }, pace: QUICK },
  );
  try {
    await eventually(
      'they play',
      () =>
        odd
          .state()
          .slice(0, 3)
          .every(s => s.fps > 0) && flowing(short),
    );
    assert.deepEqual(
      odd.state().map(s => [s.leds, s.points]),
      [
        [250, 200],
        [50, 200],
        [10, 0],
        [0, 0],
      ],
    );
    assert.equal(picture(short).length, 150);
    assert.deepEqual(
      odd.state().map(s => s.detail),
      ['', '', '', 'settings'],
    );
  } finally {
    await odd.close();
    await short.power(false);
  }
});
