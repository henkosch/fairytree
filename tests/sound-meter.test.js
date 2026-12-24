/* The meter that shows what a microphone hears: the fixed scale, how the bars move, what the
 * server sends of the devices and when, and the button on the picture. With made-up clocks;
 * in a browser: sound-device.real.js.
 */
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { openMessageStreams } from '../server/message-stream.js';
import { openSoundTopic } from '../server/sound-meter.js';
import { openSoundPort, readSound } from '../server/sound-port.js';
import { RATE, rain, samplesOf, silence, song } from '../tools/lib/made-up-song.js';
import { openShared } from '../frontend/data/shared-stream.js';
import { openBars } from '../frontend/panels/music/bars.js';
import { openDeviceRows } from '../frontend/panels/music/device-rows.js';
import { followedOf, soundOf } from '../frontend/panels/music/device-sound.js';
import { openMeterFeed } from '../frontend/panels/music/meter-feed.js';
import { openHearing } from '../effects/engine/hearing/hearing.js';
import { openValues } from '../effects/engine/hearing/values.js';
import { measureOfDevice, measureOfPage } from '../effects/engine/hearing/strengths.js';
import { KINDS, openMessages } from '../shared/messages.js';
import { openOurs, openWled, packetOf } from './help/pretended-device.js';

/** The highest that each of the eight bars gets in three seconds of a sound. */
function highest(open, sound, measure) {
  const device = open(sound);
  const most = Array(8).fill(0);
  for (let time = 0; time < 3; time += device.step_s) {
    measure.soundOf(device.next().subarray(18, 34), 0).strengths.forEach((strength, i) => (most[i] = Math.max(most[i], strength)));
  }
  return most;
}

test('the scale is a fixed one: loud is high, a quiet room low, and silence nothing', () => {
  const measure = measureOfDevice({ isOurs: true });
  const marks = measure.soundOf(Array(16).fill(0), 0).countsFrom;
  const [loud, soft, room, none] = [song(), song({ loud: 0.05 }), rain({ level_db: -65 }), silence()].map(sound => highest(openOurs, sound, measure));
  assert.ok(loud.every((strength, i) => strength > marks[i] && strength > soft[i] + 0.1), 'as loud as it is, and not as is usual here');
  assert.ok(room.every((strength, i) => strength > 0.02 && strength < marks[i] + 0.06), `${room}`);
  assert.deepEqual(none, Array(8).fill(0), 'nothing is made up');
  const wled = highest(openWled, song(), measureOfDevice({ isOurs: false }));
  assert.ok(Math.max(...wled) > 0.9 && wled.every(strength => strength >= 0 && strength <= 1));
});

test('the sensitivity moves the marks and not the bars', () => {
  const { soundOf: ofOurs } = measureOfDevice({ isOurs: true });
  const [low, usual, high] = [-1, 0, 1].map(sensitivity => ofOurs(Array(16).fill(14), sensitivity));
  assert.deepEqual(low.strengths, high.strengths);
  usual.countsFrom.forEach((mark, i) => assert.ok(low.countsFrom[i] > mark && mark > high.countsFrom[i]));
  assert.deepEqual([low, high].map(({ isHeard }) => isHeard), [false, true]);
});

test('WLED has no marks, and whether it hears something goes by the ear and its sensitivity all the same', () => {
  const { soundOf: ofWled } = measureOfDevice({ isOurs: false });
  /** Whether the ear takes anything of the same sound for more than silence. */
  function earTakes(bytes, sensitivity) {
    const ear = openValues({ isOurs: false });
    ear.setSensitivity(sensitivity);
    for (let time = 0; time < 20; time += 0.023) ear.hear(new Uint8Array(16), time);
    for (let time = 20; time < 20.1; time += 0.023) ear.hear(bytes, time);
    const { level, bass, middle, treble } = ear.now(20.1);
    return Math.max(level, bass, middle, treble) > 0.4; // resting.js stays below that
  }
  const murmur = Uint8Array.of(0, 0, 0, 40, 60, 50, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
  const voice = Uint8Array.of(0, 0, 60, 90, 100, 90, 40, 0, 0, 0, 0, 0, 0, 0, 0, 0);
  const weak = Uint8Array.from({ length: 16 }, (_, band) => (band < 3 ? 0 : 70)); // middle and high ones
  const music = Uint8Array.of(120, 110, 90, 60, 60, 50, 40, 40, 30, 30, 0, 0, 0, 0, 0, 0);
  for (const [bytes, sensitivity, isHeard] of [
    [murmur, 0, false], [murmur, 1, false], [weak, 0, false], [weak, 0.5, true], [voice, -0.5, false], [voice, 0, true], [voice, 1, true],
    [music, -0.5, true], [music, -1, false], [new Uint8Array(16), 1, false],
  ]) {
    const sound = ofWled(bytes, sensitivity);
    assert.equal(sound.countsFrom, null);
    assert.equal(sound.isHeard, isHeard, `${bytes} at ${sensitivity}`);
    assert.equal(earTakes(bytes, sensitivity), isHeard, `the ear: ${bytes} at ${sensitivity}`);
  }
});

test('the page measures its own microphone by the same scale, the strongest since it was asked last', () => {
  const hearing = openHearing({ rate: RATE });
  assert.equal(hearing.takeStrongest(), null);
  hearing.hear(samplesOf(song(), 1));
  const { soundOf: ofPage } = measureOfPage(hearing.bandCount);
  const strengths = bands_db => ofPage(bands_db, 0).strengths;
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
  const say = (strength, time) =>
    bars.hear({ strengths: Array(8).fill(strength), countsFrom: null, isHeard: strength > 0.4 }, time);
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

test('without a connection the meter does not say that the microphone sends nothing', () => {
  const bars = openBars();
  bars.connect(false);
  assert.equal(bars.look(1, 0).state, 'waiting');
  bars.connect(true);
  assert.equal(bars.look(1, 0).state, 'nothing');
  bars.hear({ strengths: Array(8).fill(1), countsFrom: null, isHeard: true }, 2);
  bars.connect(false);
  assert.equal(bars.look(2.1, 0.1).state, 'waiting');
});

test('a meter of this page begins with what is heard now, and not with what was loud meanwhile', t => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  let loudest = null;
  const watch = openMeterFeed(() => {
    const taken = loudest;
    loudest = null;
    return taken;
  });
  const heard = [];
  for (const [before, now] of [[9, 1], [8, 2]]) {
    loudest = before;
    const end = watch(sound => heard.push(sound));
    t.mock.timers.tick(50);
    loudest = now;
    t.mock.timers.tick(50);
    end();
  }
  assert.deepEqual(heard, [1, 2]);
});

test('a device with a new address stays the followed one, and what is gone goes, but not while nothing can come', () => {
  const list = openDeviceRows({ add: ({ id }) => ({ of: id }), isFollowed: ({ address }) => address === '192.0.2.9' });
  const device = { id: '0a1b2c', address: '192.0.2.5' };
  list.see(device, 0);
  list.see({ id: '4d5e6f', address: '192.0.2.6' }, 0);
  list.see({ ...device, address: '192.0.2.9' }, 1000);
  assert.deepEqual(list.rows().map(row => [row.of, row.device.address]), [['0a1b2c', '192.0.2.9'], ['4d5e6f', '192.0.2.6']]);
  list.wait(9000);
  assert.deepEqual(list.takeGone(12000), []);
  assert.deepEqual(list.takeGone(20000).map(row => row.of), ['4d5e6f']);
  assert.deepEqual(list.rows().map(row => row.of), ['0a1b2c']);
});

test('nothing is said of marks while only WLED sends, which has none', () => {
  const list = openDeviceRows({ add: () => ({}), isFollowed: () => false });
  list.see({ id: '192.0.2.6', ours: false }, 0);
  assert.equal(list.haveMarks(), false);
  list.see({ id: '0a1b2c', ours: true }, 0);
  assert.equal(list.haveMarks(), true);
});

test('with less motion the bars follow slowly, and say the same', () => {
  const bars = openBars({ isCalm: true });
  let before = 0;
  for (let i = 1; i <= 60; i++) {
    bars.hear({ strengths: Array(8).fill(i % 6 ? 0.1 : 0.9), countsFrom: null, isHeard: i % 6 === 0 }, i / 30);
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
  const now = { time: 100, hear: null, open: false, said: 0 };
  const clock = () => now.time;
  const soundPort = openSoundPort({
    clock,
    listen(_, { hear }) {
      Object.assign(now, { hear, open: true });
      return { close: () => (now.open = false) };
    },
  });
  const sound = openSoundTopic({ soundPort, clock });
  const streams = openMessageStreams({ clock });
  return Object.assign(now, {
    ask: () => openMessages()(streams.watch({ topics: [sound], isOne: true }))[1],
    soundPort,
    say: (address, how) => now.hear(readSound(packetOf({ bands: BANDS, ...how })), { address, port: 1 }),
    async pass(ms) {
      for (let i = 0; i < ms; i++) {
        now.time += 0.001;
        t.mock.timers.tick(1);
        await null;
      }
    },
    page({ isGone = false } = {}) {
      const heard = [];
      const messagesIn = openMessages();
      const res = Object.assign(new EventEmitter(), {
        write(message, done) {
          for (const { kind, bytes } of messagesIn(message)) {
            if (kind === KINDS.sound && bytes.length > 2) heard.push(JSON.parse(Buffer.from(bytes).toString()));
            if (kind === KINDS.sound) now.said++;
          }
          if (!isGone) queueMicrotask(done);
        },
        end: () => isGone || res.emit('close'),
        destroy: () => res.emit('close'),
      });
      streams.watch({ topics: [sound] }).begin(res);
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
  const devicesNow = () => JSON.parse(Buffer.from(now.ask().bytes).toString());
  assert.deepEqual(devicesNow(), [], 'also if nobody speaks: then it is not the connection');
  assert.equal(now.open, true);
  now.say('192.0.2.6');
  await now.pass(60);
  assert.equal(devicesNow()[0].id, '192.0.2.6');
  await now.pass(6000);
  assert.equal(now.open, false);
});

test('a phone that vanishes does not keep the port open, whether a device speaks or not', async t => {
  for (const isSpeaking of [false, true]) {
    const now = home(t);
    now.page({ isGone: true });
    await now.pass(100);
    assert.equal(now.said, 0, 'the first piece was never taken');
    assert.equal(now.open, true);
    for (let i = 0; i < 61; i++) {
      if (isSpeaking) now.say('192.0.2.6');
      await now.pass(1000);
    }
    assert.equal(now.open, false);
    t.mock.timers.reset();
  }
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
});

test('the button on the picture is there only while the lights follow a microphone that can be shown', async () => {
  const button = { hidden: true };
  globalThis.document = { getElementById: () => button, documentElement: { lang: 'en' } };
  const { openMicrophoneSign } = await import('../frontend/shell/microphone-sign.js');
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
