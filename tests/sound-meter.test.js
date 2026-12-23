/* The meter that shows what a microphone hears: the fixed scale, how the bars move, what the
 * server sends of the devices and when, and the button on the picture. With made-up clocks;
 * in a browser: sound-device.real.js.
 */
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { openSoundMeter } from '../server/sound-meter.js';
import { openSoundPort, readSound } from '../server/sound-port.js';
import { RATE, rain, samplesOf, silence, song } from '../tools/lib/made-up-song.js';
import { openShared } from '../web/app/data/shared-stream.js';
import { openBars } from '../web/app/panels/music/bars.js';
import { followedOf, soundOf } from '../web/app/panels/music/device-sound.js';
import { openHearing } from '../web/music/hearing.js';
import { measureOfDevice, measureOfPage } from '../web/music/strengths.js';
import { KINDS, openMessages } from '../web/shared/picture-messages.js';
import { openOurs, openWled, packetOf } from './help/pretended-device.js';

/** The highest that each of the eight bars gets in three seconds of a sound. */
function highest(open, sound, measure) {
  const device = open(sound);
  const most = Array(8).fill(0);
  for (let time = 0; time < 3; time += device.step_s) {
    measure.strengths(device.next().subarray(18, 34)).forEach((strength, i) => (most[i] = Math.max(most[i], strength)));
  }
  return most;
}

test('the scale is a fixed one: loud is high, a quiet room low, and silence nothing', () => {
  const measure = measureOfDevice({ isOurs: true });
  const marks = measure.countsFrom(0);
  const [loud, soft, room, none] = [song(), song({ loud: 0.05 }), rain({ level_db: -65 }), silence()].map(sound => highest(openOurs, sound, measure));
  assert.ok(loud.every((strength, i) => strength > marks[i] && strength > soft[i] + 0.1), 'as loud as it is, and not as is usual here');
  assert.ok(room.every((strength, i) => strength > 0.02 && strength < marks[i] + 0.06), `${room}`);
  assert.deepEqual(none, Array(8).fill(0), 'nothing is made up');
  const wled = highest(openWled, song(), measureOfDevice({ isOurs: false }));
  assert.ok(Math.max(...wled) > 0.9 && wled.every(strength => strength >= 0 && strength <= 1));
});

test('the sensitivity moves the marks and not the bars', () => {
  const { countsFrom } = measureOfDevice({ isOurs: true });
  const [low, usual, high] = [-1, 0, 1].map(countsFrom);
  usual.forEach((mark, i) => assert.ok(low[i] > mark && mark > high[i]));
});

test('the page measures its own microphone by the same scale, the strongest since it was asked last', () => {
  const hearing = openHearing({ rate: RATE });
  assert.equal(hearing.takeStrongest(), null);
  hearing.hear(samplesOf(song(), 1));
  const { strengths } = measureOfPage(hearing.bandCount);
  const bars = strengths(hearing.takeStrongest());
  assert.equal(bars.length, 8);
  assert.ok(Math.max(...bars) > 0.6);
  assert.equal(hearing.takeStrongest(), null, 'nothing has come since');
  hearing.hear(new Float32Array(2000));
  hearing.takeStrongest(); // the end of the song is still in it
  hearing.hear(new Float32Array(2000));
  assert.deepEqual(strengths(hearing.takeStrongest()), Array(8).fill(0));
});

test('three states can be told apart: nothing arrives, it is quiet, it hears something', () => {
  const bars = openBars();
  const countsFrom = Array(8).fill(0.4);
  const say = (strength, time) => bars.hear({ strengths: Array(8).fill(strength), countsFrom }, time);
  assert.deepEqual([bars.look(0, 0).state, bars.look(0, 0).heights[0]], ['nothing', 0]);
  say(0, 1);
  const quiet = bars.look(1, 0.02);
  assert.equal(quiet.state, 'quiet');
  assert.ok(quiet.heights[0] > 0.03, 'one sees that something comes');
  say(0.9, 1.1);
  assert.deepEqual([bars.look(1.1, 0.02).state, bars.look(1.1, 0.02).heights[0]], ['hears', 0.9]);
  say(0.1, 1.2);
  const sinks = bars.look(1.2, 0.1).heights[0];
  assert.ok(sinks < 0.9 && sinks > 0.6, 'at once up, slower down');
  say(0.1, 2.8);
  assert.equal(bars.look(2.8, 0.1).state, 'quiet');
  assert.equal(bars.look(4, 0.1).state, 'nothing');
  assert.equal(bars.look(6, 2).heights[0], 0);
});

test('with less motion the bars follow slowly, and say the same', () => {
  const bars = openBars({ isCalm: true });
  let before = 0;
  for (let i = 1; i <= 60; i++) {
    bars.hear({ strengths: Array(8).fill(i % 6 ? 0.1 : 0.9), countsFrom: null }, i / 30);
    const { state, heights } = bars.look(i / 30, 1 / 30);
    assert.equal(state, i < 6 ? 'quiet' : 'hears');
    assert.ok(Math.abs(heights[0] - before) < 0.06);
    before = heights[0];
  }
});

const BANDS = Array.from({ length: 16 }, (_, i) => 10 * i);
/** The home's port and the meter on a clock of their own. */
function home(t) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const now = { time: 100, hear: null, open: false };
  const clock = () => now.time;
  const soundPort = openSoundPort({
    clock,
    listen(_, { hear }) {
      Object.assign(now, { hear, open: true });
      return { close: () => (now.open = false) };
    },
  });
  const meter = openSoundMeter({ soundPort, clock });
  return Object.assign(now, {
    meter,
    soundPort,
    say: (address, how) => now.hear(readSound(packetOf({ bands: BANDS, ...how })), { address, port: 1 }),
    async pass(ms) {
      for (let i = 0; i < ms; i++) {
        now.time += 0.001;
        t.mock.timers.tick(1);
        await null;
      }
    },
    page() {
      const heard = [];
      const messagesIn = openMessages();
      const res = Object.assign(new EventEmitter(), {
        write(message, done) {
          for (const { kind, bytes } of messagesIn(message)) {
            if (kind === KINDS.sound) heard.push(JSON.parse(Buffer.from(bytes).toString()));
          }
          queueMicrotask(done);
        },
        end: () => res.emit('close'),
        destroy: () => res.emit('close'),
      });
      meter.watch({}).begin(res);
      return { heard, leave: () => res.emit('close') };
    },
  });
}

test('devices are heard for the meter only while somebody looks, all of them, some twenty times a second', async t => {
  const now = home(t);
  assert.equal(now.open, false);
  const page = now.page();
  assert.equal(now.open, true);
  for (let count = 0; count < 50; count++) {
    now.say('192.0.2.5', { isOurs: true, name: '0a1b2c', count });
    if (count % 2) now.say('192.0.2.6');
    await now.pass(20);
  }
  assert.ok(page.heard.length >= 18 && page.heard.length <= 21, `${page.heard.length} in a second`);
  assert.deepEqual(page.heard.at(-1).find(({ ours }) => ours), {
    id: '0a1b2c', name: '0a1b2c', ours: true, address: '192.0.2.5', bands: BANDS,
  });
  assert.ok(page.heard.some(devices => devices.length === 2));
  const { length } = page.heard;
  await now.pass(1000);
  assert.ok(page.heard.length <= length + 1, 'nothing comes, nothing is sent');
  page.leave();
  assert.equal(now.open, false);
  assert.equal(now.soundPort.devices().length, 2, 'who was heard is still known');
});

test('the strongest between two messages is what counts', async t => {
  const now = home(t);
  const page = now.page();
  await now.pass(50);
  now.say('192.0.2.6', { bands: Array(16).fill(200) });
  now.say('192.0.2.6', { bands: Array(16).fill(5) });
  await now.pass(60);
  assert.deepEqual(page.heard.at(-1)[0].bands, Array(16).fill(200));
});

test('a page that asks for one after the other keeps the port open for a while', async t => {
  const now = home(t);
  const kindNow = () => openMessages()(now.meter.watch({ isOne: true }))[0].kind;
  assert.equal(kindNow(), KINDS.nothing);
  assert.equal(now.open, true);
  now.say('192.0.2.6');
  await now.pass(60);
  assert.equal(kindNow(), KINDS.sound);
  await now.pass(6000);
  assert.equal(now.open, false);
});

test('several parts of the page share one connection', () => {
  const told = { opened: 0, closed: 0, tellAll: null };
  const watch = openShared(tellAll => {
    told.opened++;
    told.tellAll = tellAll;
    return () => told.closed++;
  });
  const seen = [[], []];
  const ends = seen.map(list => watch(what => list.push(what)));
  told.tellAll(1);
  ends[0]();
  told.tellAll(2);
  assert.deepEqual([seen, told.opened, told.closed], [[[1], [1, 2]], 1, 0]);
  ends[1]();
  ends[1]();
  assert.equal(told.closed, 1);
  watch(() => {});
  assert.equal(told.opened, 2);
});

test('the meter on the picture is that of the device the tree follows', () => {
  const devices = [{ id: '0a1b2c', address: '192.0.2.5', ours: true, bands: BANDS }, { id: '192.0.2.6', address: '192.0.2.6', ours: false, bands: BANDS }];
  assert.equal(followedOf(devices, { device: null, from: '192.0.2.6' }), devices[1]);
  assert.equal(followedOf(devices, { device: '0a1b2c', from: '192.0.2.6' }), devices[0]);
  assert.equal(followedOf(devices, { device: '4d5e6f', from: '192.0.2.6' }), undefined);
  assert.equal(soundOf(devices[0], 0).countsFrom.length, 8);
  assert.equal(soundOf(devices[1], 0).countsFrom, null);
});

test('the button on the picture is there only while the lights follow a microphone that can be shown', async () => {
  const button = { hidden: true };
  globalThis.document = { getElementById: () => button, documentElement: { lang: 'en' } };
  const { openMicrophoneSign } = await import('../web/app/shell/microphone-sign.js');
  const borrowing = { guest: null };
  const realTree = { connection: { watchSound() {} }, state: { music_device: { shown: false } }, plays: () => true };
  const sign = openMicrophoneSign({ realTree, borrowing, trail: {}, side: {} });
  const isThere = (state, guest = null) => {
    realTree.state = { music_device: { shown: false }, ...state };
    borrowing.guest = guest;
    sign.draw();
    return !button.hidden;
  };
  assert.equal(isThere({}), false);
  assert.equal(isThere({ music_device: { shown: true } }), true);
  assert.equal(isThere({ received: { shown: true } }), false, 'another light program: nobody knows what it hears');
  assert.equal(isThere({ music: true, live: true }), false, 'the microphone of another phone');
  assert.equal(isThere({}, { watchSound: () => () => {} }), true);
  assert.equal(isThere({}, { name: () => 'a program' }), false);
});
