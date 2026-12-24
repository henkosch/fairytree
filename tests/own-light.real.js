/* What a string does when it shows nothing of ours: its own light is never much brighter than the tree was, and off means
 * off. With real players and pretended Govee strings, which waver like a real one (help/fake-govee.js).
 */
import assert from 'node:assert/strict';
import dgram from 'node:dgram';
import test from 'node:test';
import { flowing, forget, from, keep, made, RETURN_MS, twoStrings } from './help/made-up-tree.js';
import { eventually, pause, timed } from './help/wait.js';
import { now } from '../shared/node/clock.js';
import { recentLog } from '../shared/node/log.js';
import govee from '../player/drivers/govee.js';
import { openLightsAround } from '../server/lights-around.js';

/** About what a night effect gives at 10%: 4 to 10. White is 765. */
const FAINT = 14;
const NIGHT = { show: from('candles'), light: { level: 0.1, over_s: 0 } };
const OFF = () => ({ id: null, params: {}, start: now(), fade_s: 0.5 });
const ON = (id = 'velvet') => ({ id, params: {}, start: now(), fade_s: 0.5 });

/** One string that shines white by itself, played on: { tree, lamp, entries }. */
async function oneString(t, options = NIGHT, { on = 1 } = {}) {
  const lamp = await made(1).power();
  lamp.on = on;
  t.after(() => lamp.power(false));
  const entries = [{ driver: 'govee', address: lamp.address, id: lamp.id, leds: 200 }];
  const tree = await keep(t, entries, options);
  return { tree, lamp, entries };
}
const isOff = lamp => lamp.shows === 'nothing';
const colours = lamp => lamp.told.filter(({ cmd }) => cmd === 'colorwc');
/** The brightest light of its own it has shown since then. */
const brightestSince = (lamp, index) => Math.max(0, ...lamp.seen.slice(index).filter(({ what }) => what === 'own').map(({ light }) => light));

test('at night brightness its own light is soon a faint one, and stays that whatever happens', async t => {
  const { tree, lamp } = await oneString(t);
  await eventually('it plays', () => flowing(lamp));
  await eventually('a colour of its own', () => colours(lamp).length > 0, 20000);
  await pause(1500);
  assert.equal(lamp.seen.at(-1).what, 'ours');
  assert.ok(lamp.seen.at(-1).at < colours(lamp)[0].at, 'and nobody has seen it');
  const { length } = lamp.seen;
  const { colour } = lamp;
  assert.ok(colour.r + colour.g + colour.b <= FAINT, JSON.stringify(colour));

  // The player is killed, and before there is another one the string has had enough of waiting for pictures.
  const [first] = tree.players();
  process.kill(first, 'SIGKILL');
  await pause(50);
  lamp.streaming = 0;
  lamp.look();
  assert.ok(lamp.shows === 'own' && lamp.light <= FAINT, `${lamp.light}`);
  await eventually('a new player', () => tree.players()[0] && tree.players()[0] !== first, 20000);
  forget([lamp]);
  await eventually('it plays', () => flowing(lamp), RETURN_MS);

  // A power cut.
  await lamp.power(false);
  await eventually('it is missed', () => tree.state()[0].ok === false);
  forget([lamp]);
  await lamp.power();
  await eventually('it plays again', () => flowing(lamp), RETURN_MS);
  await pause(7000);
  assert.equal(colours(lamp).length, 1, 'once was enough, also for the new player');
  assert.ok(brightestSince(lamp, length - 1) <= FAINT);
  assert.deepEqual(lamp.faults, []);
});

test('switched off here, it is switched off itself; and it is back quickly, without a bright moment', async t => {
  const { tree, lamp } = await oneString(t, { show: from('velvet') });
  await eventually('it plays', () => flowing(lamp));
  for (let round = 0; round < 3; round++) {
    tree.setShow(OFF());
    await eventually('off', () => isOff(lamp), 3000);
    await eventually('and that is well', () => tree.state()[0].fps === 0 && tree.state()[0].playing, 3000);
    await pause(700); // some checks
    assert.ok(isOff(lamp) && lamp.on === 0);
    const { length } = lamp.seen;
    forget([lamp]);
    const took_ms = await timed(() => {
      tree.setShow(ON());
      return eventually('a picture', () => lamp.frames.length > 0, 5000);
    });
    t.diagnostic(`the first picture came after ${Math.round(took_ms)} ms, its own light before that: ${brightestSince(lamp, length)}`);
    assert.ok(took_ms < 2000, `${took_ms} ms`);
    assert.ok(brightestSince(lamp, length) <= FAINT);
    await eventually('it plays', () => flowing(lamp));
    assert.deepEqual(lamp.seen.slice(length).map(({ what }) => what), ['own', 'ours'], 'without any to and fro');
  }
  assert.ok(!tree.state()[0].detail);
});

/** Something bright that is only there for a moment, over what has this id. */
const PARTY = id => ({ ...ON('pearl'), covers: { id } });

test('a moment over a dark tree: switched on for it and off again, and it says nothing about its own colour', async t => {
  const { tree, lamp } = await oneString(t, { show: from('candles') });
  await eventually('it plays', () => flowing(lamp));
  tree.setShow(OFF());
  await eventually('off', () => isOff(lamp) && lamp.kelvin === 0, 3000);
  await pause(900);
  const { length } = lamp.seen, written = colours(lamp).length;
  for (const lasts_ms of [1000, 8000]) {
    forget([lamp]);
    tree.setShow(PARTY(null));
    await eventually('the party', () => lamp.shows === 'ours' && lamp.light > 200, 5000);
    await pause(lasts_ms);
    tree.setShow(OFF());
    await eventually('off again', () => isOff(lamp) && lamp.on === 0, 4000);
  }
  await pause(1500);
  assert.equal(colours(lamp).length, written, 'the faint one stays');
  assert.ok(brightestSince(lamp, length) <= FAINT);
  assert.ok(isOff(lamp) && tree.state()[0].playing);
  assert.deepEqual(lamp.faults, []);
});

test('during a moment it gets no colour of its own, however bright that is, and afterwards it does', async t => {
  const { tree, lamp } = await oneString(t, { ...NIGHT, show: { ...from('candles'), covers: { id: 'velvet' } } });
  await eventually('it plays', () => flowing(lamp));
  await pause(9000);
  assert.equal(colours(lamp).length, 0);
  tree.setShow(from('candles'));
  await eventually('then', () => colours(lamp).length > 0, 20000);
});

test('the program ends in the middle of a moment: the string is left as what lies below says', async t => {
  const dark = await oneString(t, { show: from('candles') });
  await eventually('it plays', () => flowing(dark.lamp));
  dark.tree.setShow(OFF());
  await eventually('off', () => isOff(dark.lamp), 3000);
  dark.tree.setShow(PARTY(null));
  await eventually('the party', () => dark.lamp.shows === 'ours' && dark.lamp.light > 200, 5000);
  await pause(500);
  await dark.tree.close();
  assert.ok(isOff(dark.lamp), 'off as before');
  await dark.lamp.power(false);

  const { tree, lamp } = await oneString(t, { show: from('candles') });
  await eventually('it plays', () => flowing(lamp));
  await pause(3000);
  const { light } = lamp;
  tree.setShow(PARTY('candles'));
  await eventually('the party', () => lamp.light > 200, 5000);
  await pause(4000);
  await tree.close();
  assert.equal(lamp.shows, 'own');
  assert.ok(lamp.light < 2 * light + 10, `${lamp.light}, and it was ${light} before`);
});

test('while ours are off: a power cut, somebody who switches it on, and a player that is killed', async t => {
  const { tree, lamp } = await oneString(t, { show: from('velvet') });
  await eventually('it plays', () => flowing(lamp));
  tree.setShow(OFF());
  await eventually('off', () => isOff(lamp) && lamp.kelvin === 0, 3000);
  const { length } = lamp.seen;

  await lamp.power(false);
  await eventually('it is missed', () => tree.state()[0].ok === false);
  lamp.on = 1; // that is how some come back
  await lamp.power();
  assert.equal(lamp.shows, 'own');
  await eventually('off again', () => isOff(lamp), RETURN_MS);

  await pause(500);
  lamp.on = 1;
  lamp.look();
  await eventually('off once more', () => isOff(lamp), RETURN_MS);

  const [first] = tree.players();
  process.kill(first, 'SIGKILL');
  await eventually('a new player', () => tree.players()[0] && tree.players()[0] !== first, 20000);
  await pause(2000);
  assert.ok(isOff(lamp));
  assert.ok(brightestSince(lamp, length) <= FAINT);
  assert.ok(lamp.seen.slice(length).every(({ what }) => what !== 'ours'), 'and never for a black picture');
});

test('the program is started again while ours are off: nothing is written, and it stays off', async t => {
  const { tree, lamp, entries } = await oneString(t, { show: from('velvet') });
  await eventually('it plays', () => flowing(lamp));
  tree.setShow(OFF());
  await eventually('off', () => isOff(lamp), 3000);
  await pause(900);
  const { length } = lamp.seen, written = colours(lamp).length, told = lamp.told.length;
  await tree.close();
  assert.equal(lamp.told.length, told, 'nothing at the end');
  const next = await keep(t, entries, { show: OFF() });
  await eventually('it is well', () => next.state()[0].playing, RETURN_MS);
  await pause(1000);
  assert.deepEqual([lamp.seen.length, colours(lamp).length], [length, written]);
  next.setShow(ON());
  await eventually('and it can be switched on', () => flowing(lamp), RETURN_MS);
});

test('begun with a string that somebody has left switched off', async t => {
  const { lamp } = await oneString(t, { show: from('velvet') }, { on: 0 });
  await eventually('it plays', () => flowing(lamp), RETURN_MS);
});

test('blinking and measuring work while ours are off, and then it is off again', async t => {
  const { tree, lamp } = await oneString(t, { show: { ...OFF(), fade_s: 0 } });
  await eventually('off', () => isOff(lamp) && tree.state()[0].playing, RETURN_MS);
  assert.equal(await tree.blink(0), true);
  await eventually('it blinks', () => lamp.frames.some(({ rgb }) => rgb.every(value => value > 100)), 3000);
  await eventually('off again', () => isOff(lamp), 8000);
  tree.setShow({ id: 'levels', params: { values: [200], step_s: 1000 }, start: now(), fade_s: 0.5 });
  await eventually('the pattern', () => lamp.frames.at(-1)?.rgb.some(value => value >= 200), 5000);
  const written = colours(lamp).length;
  await pause(7000);
  assert.equal(colours(lamp).length, written, 'nothing comes between while something is measured');
  tree.setShow(OFF());
  await eventually('off once more', () => isOff(lamp), 5000);
});

test('taken off the tree it is left as bright as it was, and off if ours are off', async t => {
  const { tree, lamp, entries } = await oneString(t, { show: from('velvet') });
  await eventually('it plays', () => flowing(lamp));
  await pause(500);
  const { light } = lamp;
  await tree.configure([]);
  assert.equal(lamp.shows, 'own');
  assert.ok(Math.abs(lamp.light - light) < 0.5 * light + 3, `${lamp.light} after ${light}`);

  await tree.configure(entries);
  await eventually('it plays again', () => flowing(lamp), RETURN_MS);
  tree.setShow(OFF());
  await eventually('off', () => isOff(lamp), 3000);
  await tree.configure([]);
  await pause(500);
  assert.ok(isOff(lamp));
});

test('the program ends while the lights go off, or right after: nothing is left of the pictures before', async t => {
  for (const after_ms of [100, 500, 560, 620, 800]) {
    const { tree, lamp } = await oneString(t, { show: from('rings') });
    await eventually('it plays', () => flowing(lamp));
    tree.setShow(OFF());
    await pause(after_ms);
    const { length } = lamp.seen;
    await tree.close();
    assert.ok(isOff(lamp), `after ${after_ms} ms`);
    assert.ok(brightestSince(lamp, length) <= FAINT, `after ${after_ms} ms: ${JSON.stringify(lamp.colour)}`);
    await lamp.power(false);
  }
});

test('the same with lights that cannot be switched off: they are left with a dark colour', async t => {
  const socket = dgram.createSocket('udp4'), told = [];
  t.after(() => socket.close());
  socket.on('message', raw => told.push(JSON.parse(raw)));
  await new Promise(done => socket.bind(0, '127.0.0.1', done));
  const entries = [{ driver: 'keeps_colour', port: socket.address().port }];
  for (const after_ms of [300, 560, 900]) {
    const tree = await keep(t, entries, { show: from('rings') });
    told.length = 0;
    await eventually('it plays', () => told.filter(({ light }) => light > 0).length > 30);
    tree.setShow(OFF());
    await pause(after_ms);
    await tree.close();
    assert.deepEqual(told.slice(-2), [{ own: [0, 0, 0] }, { stop: true }], `after ${after_ms} ms`);
  }
  // On until the end: about what was on them.
  const tree = await keep(t, entries, { show: from('rings') });
  told.length = 0;
  await eventually('it plays', () => told.filter(({ light }) => light > 0).length > 30);
  await tree.close();
  const { own } = told.at(-2);
  assert.ok(own.reduce((sum, value) => sum + value, 0) > 20, `${own}`);
});

test('two strings that swap their places while ours are off, and while they are on', async t => {
  const { tree, lamps } = await twoStrings(t);
  const [low, other] = lamps.map(({ address, id }) => ({ driver: 'govee', address, id, leds: 200 }));
  await tree.configure([other, low]);
  forget(lamps);
  await eventually('both play', () => lamps.every(flowing), RETURN_MS);
  tree.setShow(OFF());
  await eventually('both are off', () => lamps.every(isOff), 5000);
  const before = lamps.map(({ seen }) => seen.length);
  await tree.configure([low, other]);
  await pause(1500);
  assert.ok(lamps.every(isOff));
  for (const [i, lamp] of lamps.entries()) assert.ok(brightestSince(lamp, before[i]) <= FAINT);
  tree.setShow(ON());
  await eventually('and both play again', () => lamps.every(flowing), RETURN_MS);
  assert.deepEqual(lamps.flatMap(({ faults }) => faults), []);
});

test('the faint colour comes after the switching off, also if the first three get lost, and is asked back', async t => {
  const { tree, lamp } = await oneString(t, { show: from('velvet') });
  await eventually('it plays', () => flowing(lamp));
  let lost = 0;
  lamp.deaf = cmd => cmd === 'colorwc' && ++lost <= 3; // all of the first time
  const { length } = lamp.seen;
  tree.setShow(OFF());
  await eventually('off', () => isOff(lamp), 3000);
  await eventually('and faint', () => lamp.kelvin === 0, 8000);
  await pause(2500);
  assert.equal(lost, 6, 'three times, and once more after it was asked');
  assert.deepEqual(lamp.seen.slice(length).map(({ what }) => what), ['nothing'], 'and nobody has seen any of it');
});

test('a model that never says its colour, and one that says "our pictures" though it is off', async t => {
  const { tree, lamp } = await oneString(t);
  lamp.echoes = false;
  await eventually('a colour of its own', () => colours(lamp).length > 0, 20000);
  await pause(25000);
  assert.equal(colours(lamp).length, 1, 'not again and again');

  lamp.on = 0;
  const { length } = lamp.told;
  await eventually('on again', () => lamp.on === 1, 5000);
  assert.deepEqual(lamp.told.slice(length).map(({ cmd, data }) => [cmd, data.value]).at(0), ['turn', 1]);
  await eventually('it plays', () => flowing(lamp), RETURN_MS);
  assert.ok(tree.state()[0].playing);
});

test('off for a while: the log does not take that for a freeze', async t => {
  const { tree, lamp } = await oneString(t, { show: from('velvet') });
  await eventually('it plays', () => flowing(lamp));
  tree.setShow(OFF());
  await eventually('off', () => isOff(lamp), 3000);
  const before = recentLog().length;
  await pause(2500);
  tree.setShow(ON());
  await eventually('it plays again', () => flowing(lamp), RETURN_MS);
  await pause(500);
  assert.doesNotMatch(JSON.stringify(recentLog().slice(before)), /stood still|computer sleep/);
});

test('a string that hangs on no tree and is off: it blinks and is off again, also if an answer gets lost', async t => {
  const lamp = await made(1).power();
  t.after(() => lamp.power(false));
  lamp.on = 0;
  let asked = 0;
  lamp.deaf = cmd => cmd === 'devStatus' && ++asked === 1;
  const around = openLightsAround({ drivers: [govee], treeOf: () => undefined });
  assert.equal(await around.blink({ driver: 'govee', address: lamp.address, leds: 200 }, () => false), true);
  await eventually('it blinks', () => lamp.frames.some(({ rgb }) => rgb.every(value => value > 100)), 3000);
  await eventually('off again', () => isOff(lamp), 8000);
  await pause(500);
  assert.ok(isOff(lamp));
});

/** At the pace of a real tree: 5 s between two questions while all is well. */
const USUAL = { check: 5, retry: 1, longest: 10, answer: 1, hung: 20 };
const isOn = data => Buffer.from(data.pt ?? '', 'base64').subarray(3, 5).equals(Buffer.of(0xb1, 1));

test('what tells it to show our pictures gets lost: a second later it does all the same', async t => {
  const { tree, lamp } = await oneString(t, { show: from('velvet'), pace: USUAL });
  await eventually('it plays', () => flowing(lamp), 15000);
  /** How long the string is without our pictures, if the next one of these messages gets lost. */
  async function without(isMeant, act) {
    let isLost = false;
    lamp.deaf = (cmd, data) => !isLost && isMeant(cmd, data) && (isLost = true);
    await act();
    await eventually('lost', () => isLost, 20000);
    const lostAt = performance.now();
    await eventually('it is back', () => performance.now() - lostAt > 200 && lamp.shows === 'ours', 10000);
    await eventually('and it plays', () => flowing(lamp));
    return lamp.seen.at(-1).at - lostAt;
  }
  async function offAndOn() {
    tree.setShow(OFF());
    await eventually('off', () => isOff(lamp), 3000);
    await pause(1500);
    tree.setShow(ON());
  }
  const isDreamView = (cmd, data) => cmd === 'razer' && isOn(data);
  const took = {
    '"turn on"': await without((cmd, data) => cmd === 'turn' && data.value === 1, offAndOn),
    '"DreamView on"': await without(isDreamView, offAndOn),
    // It has the faint one from the dark, so it gets another one soon.
    '"DreamView on" after a colour': await without(isDreamView, async () => {}),
  };
  for (const [what, ms] of Object.entries(took)) {
    t.diagnostic(`${what} lost: our picture after ${Math.round(ms)} ms`);
    assert.ok(ms < 2000, `${what}: ${ms} ms`);
  }
});

test('its own colour follows the show and the brightness, darker, brighter and in other colours', async t => {
  const { tree, lamp } = await oneString(t, { show: from('velvet') });
  const RED = { id: 'levels', params: { values: [0], step_s: 1000 } };
  await eventually('the first', () => colours(lamp).length === 1, 15000);
  const lightNow = () => lamp.colour.r + lamp.colour.g + lamp.colour.b;
  const bright = lightNow();
  tree.setLight({ level: 0.1, over_s: 0.5 });
  await eventually('a darker one', () => colours(lamp).length === 2, 20000);
  assert.ok(lightNow() < 0.5 * bright, `${lightNow()} after ${bright}`);
  tree.setLight({ level: 1, over_s: 0.5 });
  await eventually('a brighter one', () => colours(lamp).length === 3, 20000);
  assert.ok(lightNow() > 0.6 * bright);
  tree.setShow({ ...RED, start: now(), fade_s: 0.5 }); // measures the tree
  await pause(12000);
  assert.equal(colours(lamp).length, 3, 'a measuring pattern is none of its business');
  assert.ok(lamp.seen.at(-1).at < colours(lamp)[0].at, 'and nobody has seen any of it');
});
