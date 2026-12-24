/* A pretended microphone device plays on a tree: the whole program, two made-up strings
 * that note when they are told what, and packets over a real port of this computer. And the
 * place on the page, in a hidden Chrome.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { hasChrome, withChrome } from '../tools/lib/chrome.js';
import { PAGE_IS_READY, answerInstead, click } from '../tools/lib/in-page.js';
import { clicks, silence, song } from '../tools/lib/made-up-song.js';
import { freePorts } from './help/fake-govee.js';
import { forget, made, picture, ports } from './help/made-up-tree.js';
import { openOurs, openPretendedDevice, openWled } from './help/pretended-device.js';
import { DATA, kept, start, stop } from './help/run-server.js';
import { eventually, pause } from './help/wait.js';

const [port] = await freePorts();
process.env.GOVEE_PORTS = ports.join();
process.env.SOUND_AT = `127.0.0.1:${port}`;
const HOW = { timeout: 180000 };
const LEDS = 200;
const NAME = '0a1b2c';
const OTHER = '1b2c3d';
const lamps = [made(1), made(2)];
let home;
before(async () => {
  await Promise.all(lamps.map(lamp => lamp.power()));
  fs.mkdirSync(DATA, { recursive: true });
  const strings = lamps.map(({ address, id }) => ({ driver: 'govee', address, id, leds: LEDS }));
  fs.writeFileSync(path.join(DATA, 'strings.json'), JSON.stringify(strings));
  fs.writeFileSync(path.join(DATA, 'show.json'), JSON.stringify({ id: 'velvet', params: {}, since: new Date().toISOString() }));
  home = await start();
  await home.playing();
});
after(() => Promise.all(lamps.map(lamp => lamp.power(false))));

const music = async () => (await home.state()).music_device;
const isShown = async () => (await music()).shown;
/** Plays the sound of a device until the test is over. */
async function play(t, device, how = {}) {
  const playing = await openPretendedDevice({ device, port, ...how });
  t.after(playing.close);
  return playing;
}

test('it is off, and nobody listens, until somebody switches it on; that survives a restart', HOW, async t => {
  assert.deepEqual([(await music()).on, (await music()).from], [false, null]);
  for (const wrong of [{ on: 'yes' }, { effect: 'candles' }, { sensitivity: 5 }, { sensitivity: '0' }, { device: 'x' }]) {
    assert.equal((await home.post('music', wrong)).status, 400);
  }
  const { close } = await play(t, openOurs(song()));
  await pause(500);
  assert.equal((await music()).from, null);
  await home.post('music', { on: true, effect: 'whirl', sensitivity: 0.2 });
  assert.deepEqual(kept('settings').music, { on: true, effect: 'whirl', sensitivity: 0.2, device: null });
  await eventually('the tree follows it', isShown, 15000);
  assert.equal((await music()).from, '127.0.0.1');
  await stop(home.server);
  home = await start();
  await eventually('after a restart, too', isShown, 30000);
  await close();
  await eventually('without the device the show is back', async () => !(await isShown()), 10000);
  assert.equal((await home.state()).show.id, 'velvet');
});

/** How long after a tick something lit up, in ms: some LED at once became much brighter. Null if nothing did. */
function whenLitUp(frames, tick) {
  const first = frames.findIndex(({ at }) => at >= tick);
  if (first < 1) return null;
  const { rgb: dark } = frames[first - 1];
  const found = frames.slice(first).find(({ rgb }) => rgb.some((value, i) => value > dark[i] + 40));
  return found && found.at < tick + 400 ? found.at - tick : null;
}
/** Two clicks a second for a while; returns when each was sent, and from then on how long it took to the strings. */
async function delays(t, open, delay) {
  await home.post('music', { on: true, effect: 'lanterns', sensitivity: 0 });
  const sent = [];
  const { close } = await play(t, open(clicks({ bpm: 90, loud: 0.8 })), {
    delay,
    /** The first packet whose sound has the click in it. */
    told(second, at) {
      const every = 60 / 90;
      const isFirst = Math.floor(second / every) > Math.floor((second - 0.0199) / every);
      if (isFirst) sent.push(at);
    },
  });
  await eventually('the tree follows it', isShown, 20000);
  await pause(3000);
  forget(lamps);
  await pause(15000);
  const all = lamps.map(({ frames }) => sent.flatMap(tick => whenLitUp(frames, tick) ?? []).sort((a, b) => a - b));
  await close();
  await eventually('it is over', async () => !(await isShown()), 10000);
  return all;
}
const part = (took, share) => Math.round(took[Math.floor(share * (took.length - 1))]);
const inWords = took => `${took.length} beats, half within ${part(took, 0.5)} ms, 90% within ${part(took, 0.9)} ms`;

test('from the packet to the strings it takes less than 60 ms', HOW, async t => {
  for (const took of await delays(t, openOurs)) {
    console.log('a device of our kind:', inWords(took));
    assert.ok(took.length >= 15 && part(took, 0.5) < 60, inWords(took));
  }
  // One in twenty is lost, one in ten is 30 to 80 ms late.
  const uneven = () => {
    if (Math.random() < 0.05) return null;
    return Math.random() < 0.1 ? 30 + 50 * Math.random() : 3 * Math.random();
  };
  for (const took of await delays(t, openOurs, uneven)) {
    console.log('over a bad Wi-Fi:', inWords(took));
    assert.ok(took.length >= 13 && part(took, 0.5) < 80, inWords(took));
  }
});

test('WLED is understood, and whoever chooses an effect ends it', HOW, async t => {
  await home.post('music', { on: true, effect: 'ripples', sensitivity: 0 });
  await play(t, openWled(song({ bpm: 120 })));
  await eventually('the tree follows it', isShown, 20000);
  forget(lamps);
  await pause(4000);
  const [lamp] = lamps;
  assert.ok(lamp.frames.length > 90, `${lamp.frames.length} pictures in four seconds`);
  // The timetable or a brightness change nothing, dark lights only interrupt it.
  await home.post('lights', { brightness: 60 });
  await pause(300);
  assert.equal(await isShown(), true);
  await home.post('lights', { on: false });
  await eventually('dark', () => picture(lamp).every(value => value === 0), 8000);
  assert.equal((await music()).why, 'lights');
  await home.post('lights', { on: true, brightness: 100 });
  await eventually('it goes on', isShown, 10000);
  await home.post('show', { id: 'candles' });
  const { on, shown, ended } = await music();
  assert.deepEqual([on, shown, ended], [false, false, 'chosen']);
});

const NO_MICROPHONE = `Object.defineProperty(window, 'isSecureContext', { value: false });
  Object.defineProperty(navigator, 'mediaDevices', { value: undefined });`;
/** Whether the page says this of the device with that name. */
const isSaid = (key, name = NAME) => `(async () => {
  const { t } = await import('./frontend/ui/i18n.js');
  const device = t('music.device_voice', { name: '${name}' });
  return document.querySelector('.music-note')?.textContent === t('${key}', { device });
})()`;
async function openMusic(page) {
  await page.wait(PAGE_IS_READY);
  await page.run(click('[data-mood=party]'));
  await page.run(click('#followMusic'));
  await page.wait(`!!document.querySelector('.music-who')`);
}
const choose = id => `(() => {
  const list = document.querySelector('[data-key=microphone]');
  list.value = '${id}';
  list.onchange();
})()`;
const chosen = `document.querySelector('.music-who [aria-pressed=true]')?.dataset.who`;
const listed = `[...document.querySelectorAll('.music-who button')].map(one => one.dataset.who)`;

test('the page says who listens, and switches it on', { ...HOW, skip: !hasChrome && 'there is no Chrome here' }, async t => {
  await home.post('music', { on: true });
  await home.post('show', { id: 'velvet' });
  const device = await play(t, openOurs(silence(), { name: NAME }));
  await withChrome(
    async open => {
      const page = await open('./');
      await openMusic(page);
      assert.deepEqual([await page.run(chosen), await page.run(listed)], ['here', ['here', 'device']]);
      await page.run(click('[data-who=device]'));
      await page.wait(isSaid('music.device_chosen'));
      await page.run(click('#toolBox .toggle'));
      await page.wait(isSaid('music.device_quiet'));
      assert.equal((await music()).on, true);
      await page.run(click('.choices .chip:nth-child(3)'));
      await eventually('another effect', async () => (await music()).effect === 'whirl');
      await device.close();
      const again = await play(t, openOurs(song(), { name: NAME }));
      await page.wait(isSaid('music.device_shown'));
      assert.notEqual(await page.run(`document.querySelector('#elsewhere').textContent`), '');

      // A second one: the first goes on until somebody chooses, and nothing takes the place of the chosen one.
      const other = await play(t, openOurs(song(), { name: OTHER }), { address: '127.0.0.9' });
      const list = `[...document.querySelectorAll('[data-key=microphone] option')].map(one => one.value)`;
      // WLED sent from the same address before, without a name: that was no other device.
      await page.wait(`${list}.join() === ',${NAME},${OTHER}'`);
      await page.run(choose(OTHER));
      await page.wait(isSaid('music.device_shown', OTHER));
      assert.equal((await music()).from, '127.0.0.9');
      await other.close();
      await page.wait(isSaid('music.device_missing', OTHER));
      await eventually('the usual effect is back', async () => !(await isShown()), 10000);
      assert.equal(kept('settings').music.device, OTHER);
      await page.run(choose(''));
      await page.wait(isSaid('music.device_shown'));
      await again.close();
      assert.deepEqual(page.errors, []);
      await page.close();

      const plain = await open('./', { before: NO_MICROPHONE });
      await openMusic(plain);
      assert.deepEqual([await plain.run(chosen), await plain.run(listed)], ['device', ['device', 'here']]);
      await plain.close();

      const without = await open('./', { before: answerInstead({}, { players: false }) });
      await openMusic(without);
      assert.equal(await without.run(`document.querySelector('.music-who').hidden`), true, 'no real tree, no choice');
    },
    { home: home.url },
  );
});

/** What stands at the meter with this number, and how high its bars are. */
const meterSays = (key, number = 0) => `(async () => {
  const { t } = await import('./frontend/ui/i18n.js');
  return document.querySelectorAll('.meter-says')[${number}]?.textContent === t('${key}');
})()`;
const highestBar = selector => `Math.max(...[...document.querySelectorAll('${selector} .meter-bars i')]
  .map(one => Number(one.style.getPropertyValue('--height'))))`;

test('the meter shows what a device hears, also before the tree follows it', { ...HOW, skip: !hasChrome && 'there is no Chrome here' }, async t => {
  await home.post('music', { on: false, device: null });
  await withChrome(
    async open => {
      const page = await open('./');
      await openMusic(page);
      assert.equal(await page.run(`performance.getEntriesByType('resource').some(one => one.name.includes('api/stream'))`), false);
      await page.run(click('[data-who=device]'));
      await page.wait(meterSays('music.meter_nothing'));
      const quiet = await play(t, openOurs(silence(), { name: NAME }));
      await page.wait(meterSays('music.meter_quiet'));
      assert.equal((await music()).shown, false, 'the tree does not follow it');
      await quiet.close();
      await play(t, openOurs(song(), { name: NAME }));
      await page.wait(meterSays('music.meter_hears'));
      await page.wait(`${highestBar('.meters')} > 0.6`);
      // A second one has a meter of its own, and leaves it alone.
      await play(t, openOurs(silence(), { name: OTHER }), { address: '127.0.0.9' });
      await page.wait(`document.querySelectorAll('.meter-row').length === 2`);
      await page.wait(meterSays('music.meter_quiet', 1));
      assert.equal(await page.run(meterSays('music.meter_hears')), true);
      assert.deepEqual(await page.run(`[...document.querySelectorAll('.meter-row b')].map(one => one.textContent.slice(-6))`), [NAME, OTHER]);

      // Nobody looks any more: the port is closed, and what is sent then is not heard.
      await page.run(click('#places [value=plan]'));
      await eventually('nobody is heard', async () => (await music()).devices.every(({ speaks }) => !speaks), 10000);
      assert.deepEqual(page.errors, []);
      await page.close();
    },
    { home: home.url },
  );
});

/** In the page, before its own scripts: how many answers without an end were open for longer than a moment, as
 * `mostOpen`. */
const COUNT_CONNECTIONS = `window.mostOpen = 0;
  let open = 0;
  const real = window.fetch;
  window.fetch = async (address, how) => {
    const answer = await real(address, how);
    if (String(address).startsWith('api/stream')) {
      open++;
      setTimeout(() => (mostOpen = Math.max(mostOpen, open)), 1000);
      how.signal.addEventListener('abort', () => open--);
    }
    return answer;
  };`;
test('while the tree follows a device a small button on the picture shows it, and leads to the microphone', { ...HOW, skip: !hasChrome && 'there is no Chrome here' }, async t => {
  await home.post('music', { on: true, device: NAME, effect: 'whirl' });
  await play(t, openOurs(song(), { name: NAME }));
  await eventually('the tree follows it', isShown, 15000);
  await withChrome(
    async open => {
      for (const [width, height, phone] of [[320, 568, true], [390, 844, true], [900, 700, false], [1300, 900, false]]) {
        for (const language of ['en', 'hu', 'de']) {
          const page = await open('./', { width, height, phone, language });
          await page.wait(PAGE_IS_READY);
          await page.wait(`document.querySelector('#microphone .meter')?.dataset.state === 'hears'`);
          const { size, covered } = await page.run(`(() => {
            const boxOf = one => one.getBoundingClientRect();
            const mine = boxOf(document.querySelector('#microphone'));
            const covers = ({ left, right, top, bottom, width }) =>
              width && left < mine.right && right > mine.left && top < mine.bottom && bottom > mine.top;
            const range = document.createRange();
            const others = [...document.querySelectorAll('.stage button, .stage select')].filter(one => one.id !== 'microphone').map(boxOf);
            for (const text of document.querySelectorAll('.title h1, #now, #elsewhere')) {
              range.selectNodeContents(text);
              others.push(...range.getClientRects());
            }
            return { size: [mine.width, mine.height, mine.left, innerWidth - mine.right], covered: others.filter(covers).length };
          })()`);
          assert.ok(size[0] >= 44 && size[1] >= 44 && size[2] >= 0 && size[3] >= 0, `${size}`);
          assert.equal(covered, 0, `${language}, ${width} wide`);
          await page.close();
        }
      }
      const page = await open('./', { width: 390, height: 844, phone: true, before: COUNT_CONNECTIONS });
      await page.wait(PAGE_IS_READY);
      await page.wait(`${highestBar('#microphone')} > 0.6`);
      await page.run(click('#places [value=settings]'));
      await page.wait(`!!document.querySelector('#toolBox .home')`);
      const name = await page.run(`document.querySelector('#microphone').getAttribute('aria-label')`);
      await page.run(`document.querySelector('#microphone').focus()`);
      await page.press('Enter');
      await page.wait(`document.activeElement?.dataset.key === 'microphone'`);
      const isInSight = `(() => {
        const { top, bottom } = document.activeElement.getBoundingClientRect();
        const middle = document.elementFromPoint(innerWidth / 2, (top + bottom) / 2);
        return top > 0 && bottom < innerHeight && middle === document.activeElement;
      })()`;
      await page.wait(isInSight);
      assert.equal(await page.run(`document.querySelector('#microphone').getAttribute('aria-label')`), name);
      // One connection for both meters.
      await page.wait(`${highestBar('.meters')} > 0.6`);
      await pause(2000);
      assert.equal(await page.run('mostOpen'), 1);
      await page.run('history.back()');
      await page.wait(`!!document.querySelector('#toolBox .home')`);

      await page.run(`document.body.classList.add('full')`);
      assert.equal(await page.run(`getComputedStyle(document.querySelector('#microphone')).display`), 'none');
      await page.run(`document.body.classList.remove('full')`);
      await home.post('lights', { on: false });
      await page.wait(`document.querySelector('#microphone').hidden`);
      await home.post('lights', { on: true });
      await page.wait(`!document.querySelector('#microphone').hidden`);
      await home.post('show', { id: 'candles' });
      await page.wait(`document.querySelector('#microphone').hidden`);
      assert.deepEqual(page.errors, []);
      await page.close();
    },
    { home: home.url },
  );
});
