/* An effect for a moment, asked for by the page: the whole server, several trees, a restart in the middle of it. What
 * "as before" means in every case is in moment.test.js. */
import assert from 'node:assert/strict';
import test, { before } from 'node:test';
import { start, stop } from './help/run-server.js';
import { eventually } from './help/wait.js';

let home;
before(async () => {
  home = await start();
  await home.playing();
  await home.post('show', { id: 'candles', params: { flicker: 2 } });
  await home.post('lights', { brightness: 40 });
});
/** What is seen, on one of the trees. */
async function seen(tree) {
  const { show, brightness, moment } = await home.state(tree);
  return [show.id, brightness, !!moment];
}

test('it comes, says how long it lasts, and goes', async () => {
  const { show, moment } = await home.post('moment', { id: 'aurora', brightness: 90, seconds: 2 });
  assert.deepEqual([show.id, moment], ['aurora', { left_s: 2, covers: true }]);
  await eventually('back', async () => (await home.state()).moment === null);
  const now = await home.state();
  assert.deepEqual([now.show.id, now.show.params, now.brightness], ['candles', { flicker: 2 }, 40]);
});

test('back now, by hand', async () => {
  await home.post('moment', { id: 'aurora', seconds: 3600 });
  assert.deepEqual(await seen(), ['aurora', 40, true]);
  const { show, moment } = await home.post('moment', { seconds: 0 });
  assert.deepEqual([show.id, moment], ['candles', null]);
});

test('what cannot be is refused, and nothing of it is seen', async () => {
  const WRONG = [{}, { seconds: 3601 }, { seconds: 1.5 }, { seconds: 'long' }, { id: 'nothing', seconds: 5 },
    { id: null, seconds: 5 }, { id: 'scan', seconds: 5 }, { id: 'aurora', params: [], seconds: 5 }, { brightness: 1, seconds: 5 }];
  for (const body of WRONG) assert.equal((await home.post('moment', body)).status, 400, JSON.stringify(body));
  await home.post('lights', { flashing: false });
  const { status, error } = await home.post('moment', { id: 'disco', seconds: 5 });
  assert.deepEqual([status, error], [403, 'flashing']);
  assert.deepEqual(await seen(), ['candles', 40, false]);
  await home.post('lights', { flashing: true });
  await home.post('moment', { id: 'disco', seconds: 600 });
  await home.post('lights', { flashing: false });
  assert.deepEqual(await seen(), ['candles', 40, false], 'forbidden in the middle of it');
  await home.post('lights', { flashing: true });
});

test('an effect of one\'s own that is removed takes its moment with it', async () => {
  const { saved } = await home.post('profile', { name: 'Fast', effect: 'candles', params: { flicker: 2 } });
  await home.post('moment', { id: saved, seconds: 600 });
  assert.equal((await seen())[0], saved);
  await home.post('remove', { id: saved });
  assert.deepEqual(await seen(), ['candles', 40, false]);
});

test('every tree has its own, and several begin together', async () => {
  const { saved } = await home.post('tree', { name: 'Hall' });
  await home.post('show', { id: 'aurora' }, saved);
  await home.post('moment', { id: 'embers', seconds: 600 }, saved);
  assert.deepEqual([await seen(), (await seen(saved))[0]], [['candles', 40, false], 'embers']);
  await home.post('moment', { seconds: 0 }, saved);
  await home.post('moment?all', { id: 'embers', seconds: 600 });
  assert.deepEqual([(await seen())[0], (await seen(saved))[0]], ['embers', 'embers']);
  const [one, other] = [await home.state(), await home.state(saved)];
  assert.ok(Math.abs(Date.parse(one.show.since) - Date.parse(other.show.since)) < 50, 'in step');
  await home.post('moment?all', { seconds: 0 });
  assert.deepEqual([(await seen())[0], (await seen(saved))[0]], ['candles', 'aurora']);
});

test('a power cut in the middle of a party leaves nothing of it', async () => {
  await home.post('moment', { id: 'aurora', brightness: 100, seconds: 3600 });
  await stop(home.server);
  home = await start();
  assert.deepEqual(await seen(), ['candles', 40, false]);
  assert.deepEqual((await home.state()).show.params, { flicker: 2 });
});
