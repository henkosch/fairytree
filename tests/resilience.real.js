/* Strings that lose power, answer late, lose messages, move, or forget who may
 * speak to them: the picture always comes back. Every test has strings of its own.
 */
import assert from 'node:assert/strict';
import dgram from 'node:dgram';
import test from 'node:test';
import './help/wild-clock.js';
import { flowing, forget, from, keep, made, QUICK, RETURN_MS, twoStrings } from './help/made-up-tree.js';
import { eventually, pause, timed } from './help/wait.js';

test('the page is told how they are', async t => {
  const { tree, lamps, saved } = await twoStrings(t);
  await eventually('reports', () => tree.state().every(string => string.fps > 5));
  const [low, other] = tree.state();
  const { name, driver, leds, points, ok, detail, playing } = low;
  assert.deepEqual(
    { name, driver, leds, points, ok, detail, playing },
    { name: 'low', driver: 'govee', leds: 200, points: 200, ok: true, detail: '', playing: true },
  );
  assert.ok(low.seen_s <= 1, `it answered ${low.seen_s} s ago`);
  assert.equal(other.name, '');
  assert.equal(saved()[1].id, lamps[1].id, 'a string given by its address only is remembered by its id');
});

test('a power cut: the other string goes on, and the picture comes back', async t => {
  const { tree, lamps } = await twoStrings(t);
  const [one, two] = lamps;
  await one.power(false);
  forget(lamps);
  await eventually('noticed', () => tree.state()[0].ok === false);
  assert.equal(tree.state()[0].detail, 'no answer');
  await pause(1500);
  assert.ok(tree.state()[1].ok);
  const waits = two.frames.slice(1).map((frame, i) => frame.at - two.frames[i].at);
  assert.ok(Math.max(...waits) < 1200, `the other string waited ${Math.max(...waits)} ms for the missing one`);

  one.on = 0; // it comes back switched off
  await one.power();
  await eventually('string 1 is back', () => flowing(one), RETURN_MS);
  await eventually('and known to be', () => tree.state()[0].ok, RETURN_MS);
});

test('late answers: it is given up on, but still gets its frames', async t => {
  const { tree, lamps } = await twoStrings(t);
  const [, two] = lamps;
  two.delay = 1e6; // later than anybody waits
  await eventually('given up on', () => tree.state()[1].ok === false);
  await eventually('but it still gets its frames', () => flowing(two));
  two.delay = 0;
  await eventually('trusted again', () => tree.state()[1].ok, RETURN_MS);
});

test('every third message gets lost: it goes on', async t => {
  const { tree, lamps } = await twoStrings(t);
  const [, two] = lamps;
  let heard = 0;
  two.deaf = () => ++heard % 3 === 0;
  await pause(1500);
  await eventually('still playing', () => flowing(two));
  two.deaf = () => false;
  await eventually('well', () => tree.state()[1].ok && flowing(two), RETURN_MS);
  assert.deepEqual(two.faults, []);
});

test('a string that moved is found by its id, also when nothing can be saved', async t => {
  const { tree, lamps, disk, saved } = await twoStrings(t);
  const [one, two] = lamps;
  const old = two.address;
  disk.full = true;
  await two.moveTo('127.0.0.4');
  forget([two]);
  await eventually('string 2 plays at its new address', () => flowing(two), RETURN_MS);
  await eventually('and that is known', () => tree.state()[1].playing, RETURN_MS);
  assert.equal(saved()[1].address, old);
  disk.full = false;
  await eventually('saved when there is space', () => saved()[1].address === '127.0.0.4', RETURN_MS);
  assert.equal(saved()[0].address, one.address);
});

test('two strings that swapped their addresses both find their half again', async t => {
  const { tree, lamps, saved } = await twoStrings(t);
  const [one, two] = lamps;
  await Promise.all(lamps.map(lamp => lamp.power(false)));
  await eventually('both gone', () => tree.state().every(string => string.ok === false));
  [one.address, two.address] = [two.address, one.address];
  forget(lamps);
  await Promise.all(lamps.map(lamp => lamp.power()));
  const well = () => tree.state().every(string => string.ok) && lamps.every(flowing);
  await eventually('both well', well, 2 * RETURN_MS);
  assert.deepEqual(
    saved().map(string => string.address),
    [one.address, two.address],
  );
});

test('a swap between two questions is noticed too, though an answer gets lost', async t => {
  const { tree, lamps, saved } = await twoStrings(t);
  const [one, two] = lamps;
  [one.id, two.id] = [two.id, one.id];
  let asked = 0;
  const losesTheFirstTwo = command => command === 'scan' && asked++ < 2;
  one.deaf = losesTheFirstTwo;
  two.deaf = losesTheFirstTwo;
  const swapped = () => saved()[0].address === two.address && saved()[1].address === one.address;
  await eventually('noticed', swapped, 2 * RETURN_MS);
  await eventually('both well', () => tree.state().every(string => string.playing), RETURN_MS);
  assert.ok(asked > 2, 'they were asked again');
});

test('after a long absence a lost answer costs only moments', async t => {
  const lamp = await made(1).power();
  t.after(() => lamp.power(false));
  const patient = await keep(t, [{ driver: 'govee', address: lamp.address, id: lamp.id, leds: 200 }], {
    show: from('space'),
    pace: { ...QUICK, longest: 60 },
  });
  await eventually('it plays', () => patient.state()[0].playing);
  await lamp.power(false);
  await eventually('long pauses, the next over 3 s', () => patient.state()[0].lost >= 6, 30000);
  await lamp.power();
  let answers = 0;
  lamp.deaf = command => command === 'status' && ++answers === 1; // back, but the first answer gets lost
  await eventually('the first question', () => answers > 1, 10000);
  const took_ms = await timed(() => eventually('it plays', () => patient.state()[0].ok, 10000));
  assert.ok(took_ms < 1500, `${took_ms} ms`);
});

/** Lights that forget a login when they get another: { port, login, logins, good, refused }. */
async function forgetfulLights(t) {
  const socket = dgram.createSocket('udp4');
  t.after(() => socket.close());
  const lights = { login: 0, logins: 0, good: 0, refused: 0 };
  socket.on('message', (raw, sender) => {
    const message = JSON.parse(raw);
    const answer = what => socket.send(JSON.stringify(what), sender.port, sender.address);
    const isKnown = message.login === lights.login && lights.login > 0;
    if (message.ask === 'login') {
      lights.login = ++lights.logins;
      answer({ login: lights.login });
    } else if (message.ask === 'mode') answer({ known: isKnown, live: lights.good > 0 });
    else if (message.login === lights.login) lights.good++;
    else lights.refused++;
  });
  await new Promise(done => socket.bind(0, '127.0.0.1', done));
  lights.port = socket.address().port;
  return lights;
}

test('a login only one process can hold: the supervisor makes it, the player uses it', async t => {
  const lights = await forgetfulLights(t);
  const tree = await keep(t, [{ driver: 'one_login', port: lights.port }], { show: from('candles') });
  await eventually('it plays', () => lights.good > 30);
  assert.equal(lights.logins, 1);
  assert.equal(lights.refused, 0);

  Object.assign(lights, { login: 0, good: 0 }); // they were without power
  await eventually('it plays again', () => lights.good > 30, RETURN_MS);
  assert.equal(lights.logins, 2);

  process.kill(tree.players()[0], 'SIGKILL');
  lights.good = 0;
  await eventually('a new player has the login too', () => lights.good > 30, 20000);
  assert.equal(lights.logins, 2);
  assert.ok(!JSON.stringify(tree.state()).includes('login":'), 'nobody is told the login');
});

test('at the end the lights stay as bright as they were, in the colour of the last pictures', async t => {
  const { tree, lamps } = await twoStrings(t);
  await tree.close();
  await eventually('out of DreamView', () => lamps.every(lamp => lamp.streaming === 0), 1000);
  for (const { colour, frames } of lamps) {
    const { rgb } = frames.at(-1);
    const light = [...rgb].reduce((sum, value) => sum + value, 0) / (rgb.length / 3);
    assert.ok(Math.abs(colour.r + colour.g + colour.b - light) < 0.5 * light + 3, `${JSON.stringify(colour)} for ${light}`);
  }
});
