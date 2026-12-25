/* Effects that move to sound, all the way: a hidden Chrome with a pretended microphone,
 * the whole program, and two made-up strings that note when they are told what.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { hasChrome, withChrome } from '../tools/lib/chrome.js';
import { PAGE_IS_READY, answerInstead, click, openPlace, openTool } from '../tools/lib/in-page.js';
import { clicks, samplesOf, song, wavOf } from '../tools/lib/made-up-song.js';
import { openFarAway } from './help/far-away.js';
import { without3D } from './help/graphics.js';
import { forget, isDark as isUnlit, made, ports } from './help/made-up-tree.js';
import { DATA, start } from './help/run-server.js';
import { eventually, pause } from './help/wait.js';
import { EFFECTS } from '../effects/index.js';
import { Random } from '../shared/math/random.js';

process.env.GOVEE_PORTS = ports.join();
const HOW = { skip: !hasChrome && 'there is no Chrome here (CHROME names its place)', timeout: 180000 };
const LEDS = 200;
const lamps = [made(1), made(2)];
const sounds = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-music-'));
const soundFile = (name, sound, seconds) => {
  const file = path.join(sounds, name);
  fs.writeFileSync(file, wavOf(samplesOf(sound, seconds)));
  return file;
};
let home;
before(async () => {
  await Promise.all(lamps.map(lamp => lamp.power()));
  fs.mkdirSync(DATA, { recursive: true });
  const strings = lamps.map(({ address, id }) => ({ driver: 'govee', address, id, leds: LEDS }));
  fs.writeFileSync(path.join(DATA, 'strings.json'), JSON.stringify(strings));
  // In the dark, so whatever lights up was chosen here.
  fs.writeFileSync(path.join(DATA, 'show.json'), JSON.stringify({ id: null, params: {}, since: new Date().toISOString() }));
  home = await start();
  await eventually('the tree is ours', () => lamps.every(isUnlit));
});
after(async () => {
  await Promise.all(lamps.map(lamp => lamp.power(false)));
  fs.rmSync(sounds, { recursive: true, force: true });
});

const isDark = () => lamps.every(isUnlit);
const lightOf = ({ rgb }) => rgb.reduce((sum, value) => sum + value, 0) / rgb.length;
const START = '.music-start';
const isPlaying = `document.querySelector('${START}')?.classList.contains('on')`;
/** Whether this text stands there. */
const isSaid = (selector, key) => `(async () => {
  const { t } = await import('./frontend/ui/i18n.js');
  return document.querySelector('${selector}')?.textContent === t('${key}');
})()`;
const says = key => isSaid('.music-note:not(.music-other)', key);
const hears = key => isSaid('.meter-says', key);
async function openMusic(page, effect) {
  await page.wait(PAGE_IS_READY);
  await page.run(click('[data-mood=sound]'));
  await page.run(click('#followMusic'));
  await page.wait(`!!document.querySelector('${START}')`);
  if (effect) await page.run(click(`[data-show=${effect}]`));
}
/** Whom the tree follows. */
const by = async () => (await home.state()).microphone.by;
const isFollowed = async () => (await by()) === 'page';

test('an effect for music is one like all others, and follows whoever listens', { ...HOW, skip: without3D }, async () => {
  const microphone = soundFile('song.wav', song({ bpm: 120 }), 32);
  await withChrome(
    async open => {
      const page = await open('./');
      await openMusic(page);
      assert.equal(await page.run(isPlaying), false, 'nothing listens until somebody wants it');
      assert.equal(await page.run(isSaid('.music-other', 'music.other_effect')), true);
      await page.run(click('[data-show=ripples]'));
      await eventually('it plays, to a made-up rhythm', () => !isDark());
      await page.wait(`document.querySelector('.music-other').hidden`);
      assert.deepEqual([await by(), (await home.state()).show.id], [null, 'ripples']);
      await page.run(click(START));
      await page.wait(isPlaying);
      await eventually('the tree follows the page', isFollowed);
      // It moves only while it is in sight.
      await page.run(`document.querySelector('#toolBox .meter').scrollIntoView()`);
      await page.wait(hears('music.meter_hears'));

      // It moves, and most of it is dark.
      await pause(3000);
      forget(lamps);
      await pause(4000);
      const [lamp] = lamps;
      assert.ok(lamp.frames.length > 90, `${lamp.frames.length} pictures in four seconds`);
      const lights = lamp.frames.map(lightOf);
      const valuesOf = (_, i) => lamp.frames.map(({ rgb }) => rgb[i]);
      const ranges = Array.from({ length: 3 * LEDS }, valuesOf).map(values => Math.max(...values) - Math.min(...values));
      const moving = ranges.filter(range => range > 50).length / ranges.length;
      assert.ok(moving > 0.2, `it moves: ${moving.toFixed(2)}`);
      assert.ok(Math.max(...lights) < 110, 'the tree is no lamp');

      // Another one of the effects, while it listens; and one that does not move to sound, from another phone.
      await page.run(click('[data-show=whirl]'));
      await pause(1500);
      assert.deepEqual([await page.run(isPlaying), await by()], [true, 'page']);
      await home.post('show', { id: 'candles' });
      await page.wait(`document.querySelector('.music-other').hidden === false`);
      assert.deepEqual([await page.run(isPlaying), await by()], [true, null]);
      await home.post('show', { id: 'whirl' });
      await eventually('it follows the page again', isFollowed, 8000);

      // Only on the screen: the real tree goes on by itself, and the page listens on.
      await page.run(click('#only'));
      await eventually('the real tree is left alone', async () => !(await isFollowed()), 4000);
      assert.equal(await page.run(isPlaying), true);
      await page.run(click('#together'));
      await eventually('and takes part again', isFollowed, 8000);

      // It goes on when the place is left, and in the dark.
      await page.run(openPlace('plan'));
      await pause(2500);
      assert.equal(await isFollowed(), true);
      await home.post('lights', { on: false });
      await eventually('dark', isDark);
      await home.post('lights', { on: true });
      await eventually('it is followed again', isFollowed, 8000);
      await page.run(openPlace('effects'));
      await page.run(click('#followMusic'));
      await page.wait(isPlaying);
      await page.run(click(START));
      await eventually('stopped', async () => !(await isFollowed()), 1500);
      // And whoever closes the page leaves the tree to others soon.
      await page.run(click(START));
      await eventually('it listens for the last time', isFollowed, 10000);
      await page.run(`location.href = './frontend/icons/icon.svg'`);
      await eventually('the tree is free', async () => !(await isFollowed()), 2500);
      assert.equal((await home.state()).show.id, 'whirl', 'and the effect stays');
      assert.deepEqual(page.errors, []);
    },
    { home: home.url, microphone },
  );
});

test('the search finds them all by music and microphone, whatever language the page speaks', HOW, async () => {
  const ids = EFFECTS.filter(({ sound }) => sound).map(({ id }) => id).sort();
  const FOUND = `[...document.querySelectorAll('.card:not([hidden])')].map(card => card.dataset.id)`;
  await withChrome(
    async open => {
      for (const language of ['en', 'hu', 'de']) {
        const page = await open('./', { language });
        await page.wait(PAGE_IS_READY);
        await page.run(click('#find'));
        for (const word of ['music', 'zene', 'Musik', 'microphone', 'mikrofon']) {
          await page.run(`(() => {
            const field = document.querySelector('#searchText');
            field.value = '${word}';
            field.dispatchEvent(new Event('input', { bubbles: true }));
          })()`);
          await pause(300);
          const found = await page.run(FOUND);
          assert.deepEqual(ids.filter(id => !found.includes(id)), [], `${word}, ${language}`);
          assert.ok(found.length < 2 * ids.length, `${word}, ${language}: ${found.length}`);
        }
        await page.close();
      }
    },
    { home: home.url },
  );
});

test('the effect editor says that the real tree has another rhythm while the page listens', { ...HOW, skip: without3D }, async () => {
  await withChrome(
    async open => {
      const page = await open('./');
      await openMusic(page, 'ripples');
      await page.run(click(START));
      await eventually('the tree follows the page', isFollowed);
      for (const step of openTool('mine', 'mine.by_code')) await page.run(step);
      const press = text => page.run(`(() => {
        const button = [...document.querySelectorAll('#toolBox button')].find(one => one.textContent.includes('${text}'));
        button?.click();
        return !!button;
      })()`);
      const openExample = async name => (await press(name)) || ((await press('Examples')) && false);
      const note = `document.querySelector('.code-tree-note').textContent`;
      const isSaidThere = `(async () => {
        const { t } = await import('./frontend/ui/i18n.js');
        const said = ${note};
        return [said.includes(t('code.tree_on')), said.includes(t('code.tree_rhythm'))].join();
      })()`;
      await eventually('one that moves to music', () => openExample('A Lamp a Beat'));
      await page.run(click('.code-tree input, .code-tree button, .code-tree [role=switch]'));
      await page.wait(`(${isSaidThere}).then(said => said === 'true,true')`);
      await eventually('one that does not', () => openExample('Climbing Ring'));
      await page.wait(`(${isSaidThere}).then(said => said === 'true,false')`);
      assert.deepEqual(page.errors, []);
    },
    { home: home.url, microphone: soundFile('editor.wav', song(), 20) },
  );
});

/** In the page, before its own scripts: notes on the clock of this computer when each tick of the pretended microphone
 * reached the page's ear, as `ticks`. The first loud sample after silence is one. */
const NOTE_TICKS = `
  window.ticks = [];
  const Real = AudioWorkletNode;
  window.AudioWorkletNode = class extends Real {
    constructor(...given) {
      super(...given);
      const { port } = this;
      const rate = given[0].sampleRate;
      let quiet = 0;
      Object.defineProperty(this, 'port', { value: { set onmessage(hear) {
        port.onmessage = message => {
          const now = performance.timeOrigin + performance.now();
          message.data.forEach((sample, i) => {
            if (Math.abs(sample) > 0.05) {
              if (quiet > rate / 10) ticks.push(now - ((message.data.length - i) * 1000) / rate);
              quiet = 0;
            } else quiet++;
          });
          hear(message);
        };
      } } });
    }
  };`;

/** Lets the page at this address follow ticks for a while, and returns for each string how long after each of them it
 * lit up, in ms, in order. */
async function delaysAt(url) {
  // No whole number of pictures from beat to beat, or all of them would be as lucky as the first.
  const microphone = soundFile('clicks.wav', clicks({ bpm: 97 }), 30);
  const delays = [];
  await withChrome(
    async open => {
      const page = await open('./', { before: NOTE_TICKS });
      await openMusic(page, 'lanterns');
      await page.run(click(START));
      await eventually('the tree follows it', isFollowed);
      await pause(4000);
      forget(lamps);
      await pause(15000);
      const asked = performance.timeOrigin + performance.now();
      const there = await page.run('performance.timeOrigin + performance.now()');
      const ahead = there - (asked + performance.timeOrigin + performance.now()) / 2; // of the page's clock before ours
      const ticks = await page.run('ticks');
      for (const { frames } of lamps) {
        const lit = frames.map(({ at, rgb }) => ({ at: performance.timeOrigin + at, rgb }));
        const took = ticks.map(tick => tick - ahead).flatMap(tick => whenLitUp(lit, tick) ?? []);
        delays.push(took.sort((a, b) => a - b));
      }
      assert.deepEqual(page.errors, []);
    },
    { home: url, microphone },
  );
  return delays;
}
const part = (delays, share) => Math.round(delays[Math.floor(share * (delays.length - 1))]);
const inWords = took =>
  `${took.length} beats, half within ${part(took, 0.5)} ms, 10% within ${part(took, 0.1)}, 90% within ${part(took, 0.9)}`;

test('from the sound to the lights it takes less than 100 ms', { ...HOW, skip: without3D }, async () => {
  for (const took of await delaysAt(home.url)) {
    console.log(inWords(took));
    assert.ok(took.length > 8 && part(took, 0.5) < 100, inWords(took));
  }
});

/** 60 to 180 ms to the server; one request in thirty is lost, one in forty comes half a second late. It is as uneven
 * every time: by real chance several are lost at once now and then, and the test would measure that. */
function overInternet() {
  const { uniform } = Random(5);
  let number = 0;
  return ({ url }) => {
    if (!url.includes('api/sound')) return 100;
    number++;
    if (number % 30 === 0) return null;
    return number % 40 === 15 ? 500 : uniform(60, 180);
  };
}
test('by way of the internet the beats are later, but most of them alike', { ...HOW, skip: without3D }, async () => {
  const relay = await openFarAway(home.port, overInternet());
  try {
    for (const took of await delaysAt(relay.url)) {
      console.log(inWords(took));
      assert.ok(took.length > 8 && part(took, 0.5) < 350, inWords(took));
      // Some of those that carry a beat are lost, or find no way at once: the next one has it.
      assert.ok(part(took, 0.75) - part(took, 0.1) < 110, inWords(took));
    }
  } finally {
    relay.close();
  }
});
/** How long after a tick something lit up, in ms: some LED at once became much brighter. Null if nothing did. */
function whenLitUp(frames, tick) {
  const first = frames.findIndex(({ at }) => at >= tick);
  if (first < 1) return null;
  const { rgb: before_ } = frames[first - 1];
  const found = frames.slice(first).find(({ rgb }) => rgb.some((value, i) => value > before_[i] + 40));
  return found && found.at < tick + 400 ? found.at - tick : null;
}

/** Lets the page at this address follow a song, and returns how much the lights change from one frame to the next: the
 * average of all LEDs, for every frame, in order of size. */
async function changesAt(url) {
  const changes = [];
  await withChrome(
    async open => {
      const page = await open('./');
      await openMusic(page, 'whirl');
      await page.run(click(START));
      await eventually('the tree follows it', isFollowed);
      await pause(4000);
      forget(lamps);
      await pause(12000);
      for (const { frames } of lamps) {
        frames.slice(1).forEach(({ rgb }, i) => {
          changes.push(rgb.reduce((sum, value, k) => sum + Math.abs(value - frames[i].rgb[k]), 0) / rgb.length);
        });
      }
    },
    { home: url, microphone: soundFile('steady.wav', song({ bpm: 100 }), 24) },
  );
  return changes.sort((a, b) => a - b);
}
test('by way of the internet the lights stumble hardly more than at home', HOW, async () => {
  const atHome = await changesAt(home.url);
  const relay = await openFarAway(home.port, overInternet());
  const away = await changesAt(relay.url).finally(relay.close);
  const at = (changes, share) => changes[Math.floor(share * (changes.length - 1))].toFixed(1);
  const say = changes => `${changes.length} frames, half change by ${at(changes, 0.5)}, 99% by ${at(changes, 0.99)}, most ${at(changes, 1)}`;
  console.log(`at home: ${say(atHome)}\nfar away: ${say(away)}`);
  // On a busy computer the hidden browser draws fewer: what is meant is that none are lost by the dozen.
  assert.ok(away.length > 0.65 * atHome.length, 'about as many frames');
  assert.ok(at(away, 0.99) < 2.2 * at(atHome, 0.99), say(away));
});

test('when nothing may flash it is softer, and when the browser says no the page says how to allow it', HOW, async () => {
  await home.post('lights', { flashing: false });
  await withChrome(
    async open => {
      const page = await open('./');
      await openMusic(page, 'ripples');
      await page.run(click(START));
      await eventually('the tree follows it', isFollowed, 10000);
      await pause(3000);
      forget(lamps);
      await pause(8000);
      const [{ frames }] = lamps;
      const leaps = frames.slice(1).map(({ rgb }, i) => Math.max(...[...rgb].map((value, k) => value - frames[i].rgb[k]))).sort((a, b) => a - b);
      const nearlyAll = leaps[Math.floor(0.98 * leaps.length)];
      assert.ok(nearlyAll > 5 && nearlyAll < 80, `no light leaps up: ${nearlyAll}`);
      assert.equal((await home.state()).show.id, 'ripples', 'nothing was found that flashes');
    },
    { home: home.url, microphone: soundFile('fast.wav', song({ bpm: 130 }), 30) },
  );
  await home.post('lights', { flashing: true });
  await withChrome(
    async open => {
      const page = await open('./');
      await openMusic(page);
      await page.run(click(START));
      await page.wait(says('music.refused'));
      assert.equal(await page.run(isPlaying), false);
    },
    { home: home.url, microphone: 'refused' },
  );
});

test('where there are several microphones one can be chosen, and if it is gone the usual one listens', { ...HOW, skip: without3D }, async () => {
  const LIST = '[data-key=microphone]';
  const listed = `[...document.querySelectorAll('${LIST} option')].map(one => one.textContent)`;
  const choose = number => `(() => {
    const list = document.querySelector('${LIST}');
    list.selectedIndex = ${number};
    list.onchange();
  })()`;
  /** In the page, before its own scripts: notes which one is asked for. */
  const noteAsked = `window.asked = [];
    const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async how => {
      const stream = await real(how);
      asked.push(stream.getAudioTracks()[0].label);
      return stream;
    };`;
  await withChrome(
    async open => {
      const page = await open('./', { before: noteAsked });
      await openMusic(page);
      await page.run(click(START));
      await page.wait(isPlaying);
      await page.wait(`!!document.querySelector('${LIST}')`);
      const names = await page.run(listed);
      assert.ok(names.length > 2, names.join());
      await page.run(choose(2));
      await page.wait(`asked.length === 2`);
      await page.wait(isPlaying);
      assert.equal(await page.run('asked[1]'), names[2]);
      const kept = JSON.parse(await page.run(`localStorage.getItem('magic-fairy-tree')`)).music.microphone;
      assert.equal(kept.label, names[2]);
      await page.close();

      // Another browser window; here the tool that opens it empties what is kept. Safari gives them new ids.
      const withKept = microphone => ({
        before: `${noteAsked}
          const kept = JSON.parse(localStorage.getItem('magic-fairy-tree'));
          kept.music = { microphone: ${JSON.stringify(microphone)} };
          localStorage.setItem('magic-fairy-tree', JSON.stringify(kept));`,
      });
      const later = await open('./', withKept({ id: 'an old one', label: names[2] }));
      await openMusic(later);
      await later.run(click(START));
      await later.wait(`asked.at(-1) === '${names[2]}'`);
      await later.wait(isPlaying);
      assert.equal(await later.run(`document.querySelector('${LIST}').selectedOptions[0].textContent`), names[2]);
      await later.close();

      const unplugged = await open('./', withKept({ id: 'gone', label: 'In a drawer' }));
      await openMusic(unplugged);
      await unplugged.run(click(START));
      await unplugged.wait(isPlaying);
      await unplugged.wait(`document.querySelector('#toolBox').textContent.includes('In a drawer')`);
      assert.equal(await unplugged.run(`document.querySelector('${LIST}').value`), 'gone');
      await unplugged.run(choose(0));
      await unplugged.wait(`!document.querySelector('#toolBox').textContent.includes('In a drawer')`);
      assert.deepEqual(unplugged.errors.filter(error => !error.includes('410')), []);
      await unplugged.close();
    },
    { home: home.url, microphone: soundFile('several.wav', song(), 20) },
  );
});

test('the demo listens, too; over plain http the page says what works instead', { ...HOW, skip: without3D }, async () => {
  await withChrome(
    async open => {
      const demo = await open('./?demo');
      await demo.wait(PAGE_IS_READY);
      for (const script of openTool('settings', 'music.title')) await demo.run(script);
      await demo.wait(`!!document.querySelector('${START}')`);
      await demo.run(click(START));
      await demo.wait(isPlaying);
      await demo.wait(`!!document.querySelector('#toolBox .meter')`);
      await demo.run(`document.querySelector('#toolBox .meter').scrollIntoView()`);
      await demo.wait(hears('music.meter_hears'));
      assert.deepEqual(demo.errors, []);
      await demo.close();

      const plain = await open('./', {
        before: NO_MICROPHONE,
      });
      await openMusicWithout(plain, 4);
      // The computer of Home Assistant has no browser to open anything in.
      const inHomeAssistant = await open('./', { before: `${NO_MICROPHONE};${answerInstead({}, { home_assistant: 'only' })}` });
      await openMusicWithout(inHomeAssistant, 3);
    },
    { home: home.url, microphone: soundFile('demo.wav', song(), 10) },
  );
});
/** As over plain http. */
const NO_MICROPHONE = `Object.defineProperty(window, 'isSecureContext', { value: false });
  Object.defineProperty(navigator, 'mediaDevices', { value: undefined });`;
/** The place, where there is no microphone: it says so many ways that work instead. */
async function openMusicWithout(page, ways) {
  await page.wait(PAGE_IS_READY);
  await page.run(click('[data-mood=sound]'));
  await page.run(click('#followMusic'));
  // A separate microphone device is offered first there: it needs no https.
  await page.wait(`!!document.querySelector('.music-who [data-who=here]')`);
  await page.run(click('[data-who=here]'));
  await page.wait(`document.querySelectorAll('.music-ways li').length === ${ways}`);
  assert.equal(await page.run(`!!document.querySelector('${START}')`), false);
  assert.deepEqual(page.errors, []);
}
