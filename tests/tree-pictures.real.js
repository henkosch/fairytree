/* The page shows what is on the lights when it cannot know it by itself: the pictures of
 * another light program, and what an effect moves to while a microphone device listens. The
 * whole program, two made-up strings that note when they are told what, a pretended device and
 * light program, and a hidden Chrome that is asked for the colours of its 3D tree.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { withChrome } from '../tools/lib/chrome.js';
import { PAGE_IS_READY, click } from '../tools/lib/in-page.js';
import { song } from '../tools/lib/made-up-song.js';
import { now } from '../shared/node/clock.js';
import { drawer, strings as places } from '../effects/engine/draw.js';
import { EFFECTS } from '../effects/index.js';
import { openEventChannel } from '../frontend/data/event-channel.js';
import { KINDS, openMessages } from '../shared/event-messages.js';
import { openSender } from './help/ddp-sender.js';
import { freePorts } from './help/fake-govee.js';
import { without3D } from './help/graphics.js';
import { made, ports } from './help/made-up-tree.js';
import { openOurs, openPretendedDevice } from './help/pretended-device.js';
import { DATA, start } from './help/run-server.js';
import { eventually, pause } from './help/wait.js';

const [port, programPort] = await freePorts();
process.env.GOVEE_PORTS = ports.join();
process.env.SOUND_AT = `127.0.0.1:${port}`;
const HOW = { timeout: 240000 };
const IN_CHROME = { ...HOW, skip: without3D };
const LEDS = 200;
const lamps = [made(1), made(2)];
let home;
let device;
let program;
before(async () => {
  await Promise.all(lamps.map(lamp => lamp.power()));
  fs.mkdirSync(DATA, { recursive: true });
  const strings = lamps.map(({ address, id }) => ({ driver: 'govee', address, id, leds: LEDS }));
  fs.writeFileSync(path.join(DATA, 'strings.json'), JSON.stringify(strings));
  fs.writeFileSync(path.join(DATA, 'show.json'), JSON.stringify({ id: 'velvet', params: {}, since: new Date().toISOString() }));
  home = await start();
  await home.playing();
  device = await openPretendedDevice({ device: openOurs(song({ bpm: 100 })), port });
  program = await openSender(programPort);
});
after(async () => {
  clearInterval(sending);
  program?.close();
  await device?.close();
  await Promise.all(lamps.map(lamp => lamp.power(false)));
});

// The other light program shows something that moves all the time.
const draws = places().map((_, i) => drawer(EFFECTS.find(({ id }) => id === 'swinging_planes'), {}, i + 1));
let sending = null;
async function playProgram() {
  await home.post('received', { on: true, port: programPort, resume: true });
  sending ??= setInterval(() => program.picture(Uint8Array.from(draws.flatMap(draw => draw(now()).flat()))), 1000 / 30);
}
const isShown = async () => (await home.state()).received.shown;

/** Everything that comes from the server until `signal` ends it: { kind, at, ... }. */
function listen(signal, query = '') {
  const heard = [];
  const messages = openMessages();
  fetch(`${home.url}api/stream?what=pictures${query}`, { signal })
    .then(async ({ body }) => {
      for await (const piece of body) for (const one of messages(piece)) heard.push({ ...one, at: performance.now() });
    })
    .catch(() => {});
  return heard;
}

test('whoever asks gets the pictures as long as they cover the show, and then the end', HOW, async t => {
  const ending = new AbortController();
  t.after(() => ending.abort());
  const heard = listen(ending.signal);
  await eventually('the way is open', () => heard.length);
  await pause(1000);
  const kinds = heard.filter(({ kind }) => kind !== KINDS.alive).map(({ kind }) => kind);
  assert.deepEqual(kinds, [KINDS.end], 'nothing covers the show: that is said once');
  await playProgram();
  await eventually('it is shown', isShown);
  await pause(3000);
  const few = listen(ending.signal, '&fps=5');
  await pause(4000);
  const pictures = heard.filter(({ kind }) => kind === KINDS.picture);
  assert.ok(pictures.length > 150 && pictures.length < 235, `${pictures.length} in seven seconds`);
  assert.ok(pictures.every(({ bytes }) => bytes.length === 2 * 3 * LEDS));
  assert.ok(few.length > 15 && few.length < 25, `${few.length} at five a second`);
  for (const wrong of ['what=pictures&fps=0', 'what=noise', '']) {
    assert.equal((await fetch(`${home.url}api/stream?${wrong}`)).status, 400);
  }
  await home.post('show', { id: 'velvet' });
  await eventually('the end', () => heard.at(-1).kind === KINDS.end, 3000);
  const { bytes } = heard.at(-1);
  const [rest_s, fade_s] = [0, 4].map(at => new DataView(bytes.buffer, bytes.byteOffset).getFloat32(at, true));
  assert.ok(rest_s >= 0 && rest_s < 1 && fade_s >= 1, `${rest_s} ${fade_s}`);
  const one = new Uint8Array(await (await fetch(`${home.url}api/stream?what=pictures&one`)).arrayBuffer());
  assert.deepEqual(openMessages()(one).map(({ kind }) => kind), [KINDS.alive, KINDS.end]);
});

test('a moment covers another light program: its pictures end, and are back afterwards', HOW, async t => {
  const ending = new AbortController();
  t.after(() => ending.abort());
  const heard = listen(ending.signal);
  await playProgram();
  await eventually('it is shown', () => heard.at(-1)?.kind === KINDS.picture);
  const { show, moment } = await home.post('moment', { id: 'embers', seconds: 3 });
  assert.deepEqual([show.id, moment.covers], ['embers', true]);
  await eventually('the end', () => heard.at(-1).kind === KINDS.end, 1500);
  assert.equal((await home.state()).received.why, 'moment');
  const { length } = heard;
  await pause(1500);
  assert.ok(heard.slice(length).every(({ kind }) => kind !== KINDS.picture), 'not one in between');
  await eventually('back', () => heard.at(-1).kind === KINDS.picture, 10000);
  assert.equal((await home.state()).show.id, 'velvet');
  await home.post('show', { id: 'velvet' });
});

/** Notes in the page for so long what its 3D tree shows, 24 values of each picture, and when. */
const PLACES = Array.from({ length: 24 }, (_, i) => 1 + 25 * i);
const noted = ms => `(async () => {
  const notes = [];
  let last = '';
  for (const end = performance.now() + ${ms}; performance.now() < end;) {
    await new Promise(requestAnimationFrame);
    const colours = view3d.colours().flat(2);
    const values = ${JSON.stringify(PLACES)}.map(place => Math.round(colours[place]));
    if (values.join() !== last) notes.push({ at: performance.timeOrigin + performance.now(), values });
    last = values.join();
  }
  return notes;
})()`;
/** How much later than the lights the page shows the same, in ms, and how much it differs then on average. */
function compare(notes, ahead) {
  const seenAt = moment => PLACES.map(place => {
    const lamp = lamps[Math.floor(place / (3 * LEDS))];
    const at = moment - performance.timeOrigin;
    return lamp.frames.findLast(frame => frame.at <= at)?.rgb[place % (3 * LEDS)] ?? 0;
  });
  const differs = delay => {
    const all = notes.flatMap(({ at, values }) => seenAt(at - ahead - delay).map((value, i) => Math.abs(value - values[i])));
    return all.reduce((sum, one) => sum + one, 0) / all.length;
  };
  const delays = Array.from({ length: 100 }, (_, i) => 5 * i - 100);
  const [delay, by] = delays.map(one => [one, differs(one)]).sort((a, b) => a[1] - b[1])[0];
  return { delay, by, usual: differs(1000) };
}

test('the 3D tree shows what is on the lights, from its soft beginning to its soft end', IN_CHROME, async () => {
  await home.post('show', { id: 'velvet' });
  await withChrome(
    async open => {
      const page = await open('./');
      await page.wait(PAGE_IS_READY);
      await page.run('view3d.ready()');
      const asked = `performance.getEntriesByType('resource').filter(one => one.name.includes('api/stream')).length`;
      assert.equal(await page.run(asked), 0, 'nobody asks while nothing covers the show');
      await playProgram();
      await eventually('it is shown', isShown);
      await pause(6000);
      const before_ = performance.timeOrigin + performance.now();
      const there = await page.run('performance.timeOrigin + performance.now()');
      const ahead = there - (before_ + performance.timeOrigin + performance.now()) / 2;
      const notes = await page.run(noted(5000));
      const { delay, by, usual } = compare(notes, ahead);
      console.log(`${notes.length} pictures in 5 s, ${delay} ms after the lights; they differ by ${by.toFixed(1)}, a second later by ${usual.toFixed(1)}`);
      assert.ok(notes.length > 110, `${notes.length} pictures`);
      assert.ok(by < 0.35 * usual, 'the same as on the lights');
      // A player waits for the pace of its lights, so the page may be first by a picture or two.
      assert.ok(delay > -80 && delay < 150, `${delay}`);

      // Only on the screen: there it has its own show again, and nobody asks any more.
      await page.run(click('#only'));
      await pause(2500);
      const isOwn = `(async () => {
        const { find } = await import('./effects/engine/catalogue/catalogue.js');
        const { drawer } = await import('./effects/engine/draw.js');
        const drawn = drawer(find('velvet').effect, {}, 1)(Math.floor(view3d.seconds() * 30) / 30);
        const seen = view3d.colours()[0];
        return drawn.reduce((sum, colour, i) => sum + Math.abs(colour[0] - seen[i][0]), 0) / drawn.length < 4;
      })()`;
      assert.equal(await page.run(isOwn), true);
      await page.run(click('#together'));
      await pause(4000);
      assert.equal(await page.run(isOwn), false);
      // Somebody chooses an effect, on another phone.
      await home.post('show', { id: 'velvet' });
      await page.wait(isOwn);
      assert.deepEqual(page.errors, []);
      await page.close();
    },
    { home: home.url },
  );
});

test('what a microphone device hears moves the effect on the lights and in the 3D tree alike', IN_CHROME, async () => {
  await home.post('show', { id: 'swinging_planes' });
  await eventually('the tree follows the device', async () => (await home.state()).microphone.by === 'device', 10000);
  await withChrome(
    async open => {
      const page = await open('./');
      await page.wait(PAGE_IS_READY);
      await page.run('view3d.ready()');
      await pause(6000);
      const before_ = performance.timeOrigin + performance.now();
      const there = await page.run('performance.timeOrigin + performance.now()');
      const ahead = there - (before_ + performance.timeOrigin + performance.now()) / 2;
      const notes = await page.run(noted(5000));
      const { delay, by, usual } = compare(notes, ahead);
      console.log(`to a microphone: ${notes.length} pictures in 5 s, ${delay} ms after the lights; they differ by ${by.toFixed(1)}, a second later by ${usual.toFixed(1)}`);
      assert.ok(by < 0.35 * usual, 'the same as on the lights');
      assert.ok(delay > -80 && delay < 150, `${delay}`);
      assert.deepEqual(page.errors, []);
      await page.close();
    },
    { home: home.url },
  );
});

/** In the page, before its own scripts: how many answers without a length are read just now, as `open`. */
const COUNT_ANSWERS = `window.open = 0;
  const real = window.fetch;
  window.fetch = async (address, how) => {
    if (!String(address).startsWith('api/stream')) return real(address, how);
    window.open++;
    how.signal.addEventListener('abort', () => window.open--);
    return real(address, how);
  };`;
/** A proxy that hands an answer on only when it is whole. */
async function openHoldingProxy() {
  const relay = http.createServer((req, res) => {
    const there = http.request({ port: home.port, host: '127.0.0.1', method: req.method, path: req.url, headers: req.headers }, answer => {
      const pieces = [];
      answer.on('data', piece => pieces.push(piece));
      answer.on('end', () => res.writeHead(answer.statusCode, answer.headers).end(Buffer.concat(pieces)));
    });
    there.on('error', () => res.destroy());
    res.on('close', () => there.destroy());
    req.pipe(there);
  });
  await new Promise(done => relay.listen(0, '127.0.0.1', done));
  return { url: `http://localhost:${relay.address().port}/`, close: () => relay.closeAllConnections() || relay.close() };
}
test('where the pieces do not come through the page asks for one picture after the other', IN_CHROME, async () => {
  const relay = await openHoldingProxy();
  await playProgram();
  await withChrome(
    async open => {
      const page = await open('./');
      await page.wait(PAGE_IS_READY);
      await eventually('it is shown', isShown);
      await pause(9000);
      const notes = await page.run(noted(4000));
      console.log(`one by one: ${notes.length} pictures in 4 s`);
      assert.ok(notes.length > 40, `${notes.length}`);
      await page.close();
    },
    { home: relay.url },
  ).finally(relay.close);
});

/** A way that lets only so many bytes through in a second, and has its good and its bad moments. */
async function openNarrowWay(bytesPerSecond) {
  const relay = http.createServer((req, res) => {
    const there = http.request({ port: home.port, host: '127.0.0.1', path: req.url, headers: req.headers }, async answer => {
      res.writeHead(answer.statusCode, answer.headers);
      try {
        for await (const piece of answer) {
          // Evenly, however much Node has read at once.
          for (let at = 0; at < piece.length; at += 500) {
            const part = piece.subarray(at, at + 500);
            res.write(part);
            await pause((1000 * part.length) / bytesPerSecond);
          }
        }
      } catch (e) {
        /* the page has begun anew */
      }
      res.end();
    });
    there.on('error', () => res.destroy());
    there.end();
    res.on('close', () => there.destroy());
  });
  await new Promise(done => relay.listen(0, '127.0.0.1', done));
  return { url: `http://localhost:${relay.address().port}/`, close: () => relay.closeAllConnections() || relay.close() };
}
test('on a slow way there are fewer pictures, and none of them is old', HOW, async t => {
  await playProgram();
  await eventually('it is shown', isShown);
  // 400 LEDs at 30 a second are 36 kB, and at 15 still 18.
  const way = await openNarrowWay(14000);
  t.after(way.close);
  const seen = [];
  const { subscribe } = openEventChannel({ of: what => `${way.url}api/${what}` });
  const stop = subscribe('pictures', ({ made_s }) => seen.push({ made_s, late: now() - made_s }));
  t.after(stop);
  await pause(25000);
  const late = seen.filter(({ made_s }) => made_s > now() - 8).map(one => one.late).sort((a, b) => a - b);
  console.log(`${(late.length / 8).toFixed(1)} pictures a second, half of them ${(1000 * late[late.length >> 1]).toFixed(0)} ms old, the oldest ${(1000 * late.at(-1)).toFixed(0)}`);
  assert.ok(late.length > 40 && late.length < 100, `${late.length}`);
  assert.ok(late.at(-1) < 1.2, `${late.at(-1)}`);
});

test('three pages of one browser have what they want, and each has one answer for all of it', IN_CHROME, async () => {
  await home.post('show', { id: 'whirl' });
  await eventually('the tree follows the device', async () => (await home.state()).microphone.by === 'device', 10000);
  await withChrome(
    async open => {
      const pages = [];
      for (let i = 0; i < 3; i++) {
        const page = await open('./', { before: COUNT_ANSWERS, staysSeen: true });
        pages.push(page);
        await page.wait(PAGE_IS_READY);
        await page.run(click('#microphone'));
        await page.wait(`!!document.querySelector('.meter-row')`);
      }
      await pause(2000);
      for (const page of pages) {
        assert.equal(await page.run('document.hidden'), false);
        assert.equal(await page.run('open'), 1);
        const ms = await page.run(`(async () => {
          const from = performance.now();
          await (await fetch('api/state')).json();
          return performance.now() - from;
        })()`);
        assert.ok(ms < 2000, `the state after ${ms} ms`);
        assert.equal(await page.run(`document.querySelector('.meter-row .meter').dataset.state`), 'hears');
        assert.deepEqual(page.errors, []);
      }
      for (const page of pages) await page.close();
    },
    { home: home.url },
  );
});

test('they are behind the sign-in, and a new password ends what is under way', HOW, async () => {
  await playProgram();
  await eventually('it is shown', isShown);
  const answer = await fetch(`${home.url}api/stream?what=pictures,sound`);
  const isOver = (async () => {
    for await (const piece of answer.body) assert.ok(piece.length);
    return true;
  })();
  assert.equal((await home.post('password', { password: 'a long secret' })).status, 200);
  assert.equal(await isOver, true);
  for (const query of ['', '&one']) assert.equal((await fetch(`${home.url}api/stream?what=sound${query}`)).status, 401);
});
