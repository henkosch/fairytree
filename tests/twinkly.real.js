/* Twinkly lights: the driver alone, and then the whole program with one such
 * string beside a Govee one. They are pretended, see help/fake-twinkly.js.
 */
import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import { FakeTwinkly, mapOf } from './help/fake-twinkly.js';
import { flowing, made } from './help/made-up-tree.js';
import { kept, start } from './help/run-server.js';
import { eventually, pause } from './help/wait.js';
import twinkly from '../player/drivers/twinkly.js';
import { fitted, isFlat } from '../server/trees/map-from-lights.js';

const ports = process.env.TWINKLY_PORTS.split(',').map(Number);
const lights = [];
async function lit(about) {
  const star = await new FakeTwinkly({ mac: 'XX:XX:XX:00:00:06', address: '127.0.0.6', ports, ...about }).power();
  lights.push(star);
  return star;
}
after(() => Promise.all(lights.map(star => star.power(false))));
/** Lights for one test, with a string that is logged in, and shows our pictures. */
async function playing(t, about) {
  const star = await lit(about);
  const string = await twinkly.open(star);
  t.after(async () => {
    string.close();
    await star.power(false);
  });
  const { session } = await string.health();
  await string.start();
  return { star, string, session };
}
/** Other colours for every LED, and none of them twice in a row. */
const colourful = leds => Uint8Array.from({ length: 3 * leds }, (_, i) => (i * 7 + 3) % 256);
const shown = star => eventually('a picture', () => star.pictures.at(-1)?.bytes, 2000);

test('it finds them by a broadcast, and by their address', async t => {
  const one = await lit({ leds: 250 });
  const two = await lit({ mac: 'XX:XX:XX:00:00:07', address: '127.0.0.7', leds: 105, generation: 1 });
  t.after(() => Promise.all([one, two].map(star => star.power(false))));
  const found = await twinkly.discover({ timeout: 400 });
  const known = [one, two].map(({ mac, address, leds }) => ({ id: mac, address, leds }));
  assert.deepEqual(
    found.map(({ id, address, leds }) => ({ id, address, leds })).sort((a, b) => a.leds - b.leds),
    known.reverse(),
  );
  assert.match(found[0].name, /^Twinkly/);
  assert.deepEqual(
    (await twinkly.discover({ timeout: 400, address: '127.0.0.7' })).map(one_ => one_.id),
    [two.mac],
  );
  assert.deepEqual(await twinkly.discover({ timeout: 200, address: '127.0.0.8' }), []);
  // Nobody has to log in for that, or somebody else would be logged out.
  assert.equal(one.logins + two.logins, 0);
  assert.deepEqual([...one.faults, ...two.faults], []);
});

test('a call is only answered from home', async t => {
  const star = await lit({ leds: 100 });
  t.after(async () => {
    process.env.TREE_LOOPBACK = '1';
    await star.power(false);
  });
  delete process.env.TREE_LOOPBACK;
  assert.deepEqual(await twinkly.discover({ timeout: 300 }), []);
});

for (const [what, about] of Object.entries({
  'the first generation': { generation: 1, leds: 105, firmware: '2.3.5' },
  'the second, before its firmware 2.4.14': { leds: 250, firmware: '2.4.6' },
  'the second, in one part': { leds: 100, firmware: '2.4.14' },
  'the second, in several': { leds: 750, firmware: '2.8.3' },
})) {
  test(`every LED gets its colour: ${what}`, async t => {
    const { star, string } = await playing(t, about);
    const picture = colourful(star.leds);
    string.paint(picture);
    assert.deepEqual(await shown(star), picture);
    assert.deepEqual(star.faults, []);
  });
}

test('LEDs with white, and those that have nothing else', async t => {
  const { star, string } = await playing(t, { kind: 'RGBW', leds: 300 });
  const picture = colourful(300);
  picture.set([255, 200, 100, 0, 0, 9]);
  string.paint(picture);
  const bytes = await shown(star);
  assert.deepEqual([...bytes.subarray(0, 8)], [100, 155, 100, 0, 0, 0, 0, 9]);
  // With the white put back it is the picture.
  const again = picture.map((_, i) => bytes[4 * Math.floor(i / 3)] + bytes[4 * Math.floor(i / 3) + 1 + (i % 3)]);
  assert.deepEqual(again, picture);
  await star.power(false);

  const { star: gold, string: whites } = await playing(t, { kind: 'AWW', leds: 2 });
  whites.paint(Uint8Array.of(10, 20, 30, 0, 0, 0));
  assert.deepEqual([...(await shown(gold))], [30, 30, 30, 0, 0, 0]);
});

test('LEDs of a kind nobody knows are not guessed at', async t => {
  const star = await lit({ kind: 'RGB' });
  star.kind = 'RBW';
  t.after(() => star.power(false));
  const string = await twinkly.open(star);
  assert.deepEqual(await string.health(), { ok: false, detail: 'unknown kind of LEDs: RBW' });
  star.kind = 'toString';
  assert.deepEqual(await string.health(), { ok: false, detail: 'unknown kind of LEDs: toString' });
  assert.equal(star.logins, 0);
  string.close();
});

test('one login is enough for both processes, and a new one comes before the old one ends', async t => {
  const { star, string, session } = await playing(t, {});
  const player = await twinkly.open(star);
  t.after(() => player.close());
  // It is to start before the login has come, as a player does.
  await player.start();
  player.paint(colourful(250));
  player.adopt(JSON.parse(JSON.stringify(session)));
  player.paint(colourful(250));
  await shown(star);
  assert.equal(star.logins, 1);
  assert.deepEqual(await string.health(), { ok: true, detail: '', ready: true, on: true, session });
  assert.equal(player.fps, 24);

  // Another program logs in: from then on nobody listens to us.
  star.token = 'c29tZWJvZHk=';
  const { session: next, ready } = await string.health();
  assert.equal(ready, true);
  assert.notEqual(next.token, session.token);
  assert.equal(star.logins, 2);
  player.adopt(next);
  star.pictures.length = 0;
  player.paint(colourful(250));
  await shown(star);

  // Lights whose logins are over soon.
  star.lasts_s = 0.4;
  star.token = null;
  const { session: short } = await string.health();
  await pause(390);
  const { session: later } = await string.health();
  assert.notEqual(later.token, short.token);
  assert.deepEqual(star.faults, []);
});

test('they do again what they did before, also after a second login', async t => {
  const star = await lit({});
  t.after(() => star.power(false));
  Object.assign(star, { mode: 'effect', effect: 3 });
  const string = await twinkly.open(star);
  t.after(() => string.close());
  const { ready, session } = await string.health();
  assert.equal(ready, false);
  await string.start();
  assert.equal(star.mode, 'rt');
  star.token = null;
  await string.health();
  star.effect = 0;
  const player = await twinkly.open(star);
  t.after(() => player.close());
  player.adopt((await string.health()).session);
  await player.stop();
  assert.deepEqual([star.mode, star.effect], ['effect', 3]);
  assert.deepEqual(session.before, { mode: 'effect', effect_id: 3 });
});

test('switched off with ours, also by a player that has no login yet, and still known is what they did before', async t => {
  const star = await lit({});
  star.mode = 'color';
  const player = await twinkly.open(star), string = await twinkly.open(star);
  t.after(async () => {
    for (const one of [player, string]) one.close();
    await star.power(false);
  });
  const { session } = await string.health();
  await player.switchOff();
  player.adopt(session);
  await eventually('off', () => star.mode === 'off', 1000);
  // Somebody else logs in, or the login is too old: "off" was our own doing.
  star.token = null;
  const { on, ready, session: next } = await string.health();
  assert.deepEqual([on, ready, next.before], [false, false, { mode: 'color' }]);
  player.adopt(next);
  await player.start();
  player.paint(colourful(250));
  await shown(star);
  assert.equal((await string.health()).on, true);
  await player.stop();
  assert.equal(star.mode, 'color');
  assert.deepEqual(star.faults, []);
});

test('a map from their app: upright, and nothing where there is none', async t => {
  const { star, string } = await playing(t, { leds: 100 });
  assert.equal(await string.points(), null);
  star.map = mapOf(100);
  const points = await string.points();
  assert.equal(points.length, 100);
  assert.deepEqual([points[0][2], points[99][2]], [0, 1]);
  assert.equal(isFlat(points), false);
  star.map = { ...mapOf(100), source: '2d' };
  assert.equal(isFlat(await string.points()), true);
  star.map = { ...mapOf(100), synthesized: true };
  assert.equal(await string.points(), null);
  star.map = { ...mapOf(100), source: 'linear' };
  assert.equal(await string.points(), null);
});

test('a map is fitted into the room of the string, its front to the front, and the way round as its owner said', () => {
  const room = Array.from({ length: 50 }, (_, i) => [2 + 3 * Math.cos(i), 1 + 3 * Math.sin(i), 4 + i / 10]);
  // Four LEDs at the corners, seen from the front, and 60 that go round in the middle of them.
  const wire = Array.from({ length: 60 }, (_, i) => [0.1 * Math.cos(i / 3), 0.1 * Math.sin(i / 3), 0.5]);
  const map = [[1, 0, 0], [0, -1, 0], [-1, 0, 1], [0, 1, 1], ...wire];
  const points = fitted(map, room, undefined);
  const heights = points.map(point => point[2]);
  assert.deepEqual([Math.min(...heights), Math.max(...heights)], [4, 8.9]);
  // Who looks from between x and y sees the second one in front of the fourth, and the first on the right.
  const near = ([x, y]) => x + y;
  const right = ([x, y]) => y - x;
  assert.ok(near(points[1]) > near(points[3]));
  assert.ok(right(points[0]) > right(points[2]));
  // The wire of the map goes round anticlockwise: said to be so, nothing changes.
  assert.deepEqual(fitted(map, room, false), points);
  const mirrored = fitted(map, room, true);
  assert.ok(near(mirrored[1]) < near(mirrored[3]));
  assert.ok(right(mirrored[0]) > right(mirrored[2]));
});

test('the whole program plays on them, beside a string of another kind', { timeout: 180000 }, async () => {
  const star = await lit({ leds: 250 });
  star.mode = 'color';
  const lamp = await made(1).power();
  const home = await start();
  try {
    await home.playing();
    const { found } = await home.post('setup/search', {});
    const lightsFound = found.map(({ driver, address, id, leds }) => ({ driver, address, id, leds: leds ?? 200 }));
    assert.deepEqual(lightsFound.map(one => one.driver).sort(), ['govee', 'twinkly']);
    const strings = lightsFound.sort((a, b) => b.leds - a.leds).map(one => ({ ...one, name: '' }));
    const { revision } = await home.get('setup');
    assert.equal((await home.post('setup', { revision, strings, wound: { from: 'bottom', turns: 6 } })).status, 200);
    // They have not logged in yet, and are asked all the same.
    assert.deepEqual(await home.get('setup/maps'), { known: [], flat: [] });
    // As many a second as these lights say they can take, once they have said it.
    await eventually('its own pace', async () => Math.abs((await home.playing()).strings[0].fps - 24) <= 1);
    await eventually('the other one at its pace', async () => (await home.state()).strings[1].fps >= 29);
    await eventually('both get pictures', () => flowing(lamp) && star.pictures.length > 20);

    // The power is gone for a moment, and the lights have forgotten the login.
    await star.power(false);
    await eventually('it is missed', async () => (await home.state()).strings[0].ok === false);
    star.pictures.length = 0;
    await star.power();
    await eventually('it plays again', () => star.pictures.length > 20, 30000);

    // Their map from their own app, first as seen from one side only.
    star.map = { ...mapOf(250), source: '2d' };
    assert.deepEqual(await home.get('setup/maps'), { known: [], flat: [0] });
    star.map = mapOf(250);
    assert.deepEqual(await home.get('setup/maps'), { known: [0], flat: [] });
    const before = kept('layout');
    let now = await home.get('setup');
    assert.equal(now.measured, false);
    now = await home.post('setup/maps', { revision: now.revision });
    assert.deepEqual([now.status, now.measured, now.unmeasured], [200, true, [1]]);
    const { strings: placed } = kept('layout');
    assert.deepEqual(placed[1].points, before.strings[1].points);
    assert.equal(placed[0].points.length, 250);
    // Taking it a second time would throw a measured map away.
    const { revision: later } = await home.get('setup');
    const again = await home.post('setup/maps', { revision: later });
    assert.deepEqual([again.status, again.error], [409, 'measured']);
    assert.equal((await home.post('setup/maps', { revision: later, anew: true })).status, 200);
    assert.equal((await home.post('setup/maps', { revision: now.revision, anew: true })).status, 409);
    await home.playing();
    assert.deepEqual(star.faults, []);
    assert.doesNotMatch(await (await fetch(home.url + 'api/log')).text(), /127\.0\.0\.6|XX:XX:XX/);
    // Taken off the tree they are given back.
    const { revision: last } = await home.get('setup');
    await home.post('setup', { revision: last, strings: [strings[1]] });
    await eventually('they do what they did', () => star.mode === 'movie' || star.mode === 'color');
    assert.equal(star.mode, 'color');
  } finally {
    await lamp.power(false);
  }
});
