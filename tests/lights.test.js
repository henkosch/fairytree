/* Brightness and flashing. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import govee from '../player/drivers/govee.js';
import { find, setOwn, shows } from '../effects/engine/catalogue/catalogue.js';
import { createDimmer, factor } from '../shared/dimmer.js';
import { watchFlashes } from '../effects/engine/flashing.js';
import { atTempo } from '../effects/engine/catalogue/settings.js';
import { drawer, useTree } from '../effects/engine/draw.js';
import livingRoom from '../shared/trees/living_room.js';
import { FINGERPRINTS, FLASHING, readRecord } from '../tools/lib/fingerprints.js';
import { treeOf } from '../tools/lib/measure.js';
import { homeOf } from './help/home.js';
import { openFlashChecks } from '../server/playback/flash-checks.js';
import { openOwnFlashChecks } from '../shared/own-flash-checks.js';
import { openStore } from '../server/storage/store.js';
import { eventually } from './help/wait.js';

useTree(livingRoom);
const FPS = 30;
/** What string 1 gets of an effect at a brightness, through `correct` if given. */
function dimmed(id, level, seconds, correct = x => x) {
  const draw = drawer(find(id).effect, {}, 1);
  const dimmer = createDimmer(level);
  return Array.from({ length: seconds * FPS }, (_, f) =>
    correct(dimmer.dim(Uint8Array.from(draw(5 + f / FPS).flat()), f / FPS)),
  );
}

test('at full brightness nothing is touched, and less is less', () => {
  const frame = Uint8Array.from([255, 120, 3, 0, 1, 0]);
  assert.equal(createDimmer().dim(frame, 0), frame);
  for (const level of [0.05, 0.1, 0.5, 0.99]) {
    let last = 0;
    for (let v = 1; v < 256; v++) {
      const now = v * factor(v, level);
      assert.ok(now > last && now <= v, `${v} at ${level}`);
      last = now;
    }
    assert.ok(Math.abs(last - 255 * level) < 1e-9);
  }
});

test('colours keep their hue at 10%, bright or dim', () => {
  const share = ([r, g, b]) => {
    const sum = r + g + b;
    return [r / sum, g / sum, b / sum];
  };
  for (const id of ['candles', 'aurora', 'dusk', 'embers', 'moon_wood', 'lullaby']) {
    const full = dimmed(id, 1, 4);
    const low = dimmed(id, 0.1, 4);
    // Averaged over a second: that is what the eye sees of a colour between two steps.
    let off = 0;
    let count = 0;
    for (let i = 0; i < 200; i++)
      for (let s = 0; s < 4; s++) {
        const mean = frames =>
          [0, 1, 2].map(c => {
            let sum = 0;
            for (let f = 0; f < FPS; f++) sum += frames[s * FPS + f][3 * i + c];
            return sum / FPS;
          });
        const a = mean(full);
        const b = mean(low);
        if (Math.max(...a) < 15) continue; // all but dark
        off += Math.max(...share(a).map((v, c) => Math.abs(v - share(b)[c])));
        count++;
      }
    assert.ok(count > 20, `${id}: off by ${(off / count).toFixed(3)} (${count})`);
    assert.ok(off / count < 0.06, `${id}: off by ${(off / count).toFixed(3)} (${count})`);
  }
});

test('a night light at 10% is still alive, and does not blink', async () => {
  const string = await govee.open({ address: '192.0.2.1', leds: 200 });
  try {
    for (const id of ['embers', 'dragon', 'deep_sea', 'moon_wood', 'lullaby', 'velvet']) {
      const frames = dimmed(id, 0.1, 20, frame => string.correct(frame, true));
      const levels = new Set(frames.flatMap(f => [...f]));
      assert.ok(levels.size >= 12, `${id}: only ${levels.size} steps`);
      let blinks = 0;
      for (let f = 1; f < frames.length - 4; f++)
        for (let j = 0; j < 600; j++) {
          const a = frames[f - 1][j];
          const b = frames[f][j];
          if (a !== b && [1, 2, 3].some(k => frames[f + k][j] === a)) blinks++;
        }
      assert.ok(blinks <= 5, `${id}: ${blinks} blinks`);
    }
  } finally {
    string.close();
  }
});

test('at 5% no light that should be on is missing, and none has lost a colour', async () => {
  const string = await govee.open({ address: '192.0.2.1', leds: 200 });
  try {
    for (const id of ['moon_wood', 'dragon', 'lullaby', 'candles']) {
      const full = dimmed(id, 1, 5);
      const low = dimmed(id, 0.05, 5, frame => string.correct(frame, true));
      let count = 0;
      let missing = 0;
      full.forEach((f, k) => {
        for (let j = 0; j < 600; j++)
          if (f[j] >= 8) {
            count++;
            if (!low[k][j]) missing++;
          }
      });
      assert.ok(count > 1000, `${id}: ${missing} of ${count}`);
      assert.ok(missing / count < 0.02, `${id}: ${missing} of ${count}`);
    }
  } finally {
    string.close();
  }
});

test('the brightness glides', () => {
  const dimmer = createDimmer(1);
  const frame = new Uint8Array(3).fill(200);
  const seen = [];
  dimmer.set(0.1, 1, 10);
  for (let t = 10; t <= 11.5; t += 1 / FPS) seen.push(dimmer.dim(frame, t)[0]);
  assert.equal(seen[0], 200);
  assert.ok(seen.at(-1) < 25);
  assert.ok(
    seen.every((v, i) => !i || (v <= seen[i - 1] && seen[i - 1] - v < 16)),
    seen.join(' '),
  );
  dimmer.set(1, 1, 12);
  dimmer.dim(frame, 12.5);
  dimmer.set(0.1, 1, 12.5); // turned round halfway
  assert.ok(dimmer.dim(frame, 12.5)[0] > 60);
});

test('the marks of the flashing effects are true', () => {
  const recorded = readRecord(FLASHING);
  const prints = readRecord(FINGERPRINTS);
  for (const { id, effect } of shows()) {
    assert.ok(recorded[id], `${id} is new: npm run record -- ${id}`);
    const { score, at, frames } = recorded[id];
    assert.equal(frames, prints[id].join(' '), `${id} draws other pictures now: npm run record -- ${id}`);
    // One that moves to sound may flash to a song and not to the made-up rhythm (music.test.js).
    const isRight = effect.sound ? score < 1 || effect.flashes : Boolean(effect.flashes) === score >= 1;
    assert.ok(isRight, `the mark "flashes" of ${id} is wrong: its score is ${score}`);
    if (score < 0.6) continue; // the rest is measured again where it flashed most
    let last;
    for (last of watchFlashes(effect, {}, { from: Math.max(0, at - 2), seconds: 2.2 }));
    assert.equal(last.score >= 1, score >= 1, `${id} at second ${at}`);
  }
});

test('somebody who makes an effect faster makes it flash, or not', () => {
  const measured = (id, params) => {
    let last;
    for (last of watchFlashes(find(id).effect, params, { seconds: 12 }));
    return last;
  };
  assert.ok(measured('equalizer', atTempo({}, find('equalizer').effect.defaults, 2)).most > 3);
  assert.ok(measured('candles', {}).score < 0.7);
  // The same brightness all the time, but red and blue by turns.
  const wheel = hz => ({
    defaults: {},
    colors: (t, p) =>
      livingRoom.strings[p.string - 1].points.map(() => (Math.floor(2 * hz * t) % 2 ? [255, 0, 0] : [0, 0, 255])),
  });
  const worst = effect => {
    let last;
    for (last of watchFlashes(effect, {}, { seconds: 4 }));
    return last.score;
  };
  assert.ok(worst(wheel(4)) >= 1);
  assert.ok(worst(wheel(1)) < 1);
});

test('on few LEDs more effects flash, and the server finds out which', async () => {
  useTree(treeOf('1x50'));
  try {
    let last;
    for (last of watchFlashes(find('glitter_wave').effect, {}, { seconds: 10 })) if (last.score >= 1) break;
    assert.ok(last.score >= 1, `${last.score}`);
  } finally {
    useTree(livingRoom);
  }

  const files = {};
  const store = {
    has: name => name in files,
    read: name => structuredClone(files[name] ?? {}),
    write: (name, value) => {
      files[name] = structuredClone(value);
    },
  };
  const asked = [];
  let marks;
  let forgotten = 0;
  let version = '1.0.0';
  const open = () =>
    openFlashChecks({
      store,
      version,
      shows,
      onNewTree() {
        forgotten++;
      },
      onMarks: ({ flashing }) => {
        marks = [...flashing];
      },
      check: async id => {
        asked.push(id);
        return id === 'frost';
      },
    });
  await open().useLayout(null);
  // On our own tree all marks are known.
  assert.deepEqual(asked, []);
  assert.deepEqual(marks, []);
  assert.deepEqual(files, {}, 'nothing is written until there is something to keep');
  assert.equal(forgotten, 0);
  const fifty = treeOf('1x50');
  await open().useLayout(fifty);
  assert.deepEqual(marks, ['frost']);
  assert.equal(forgotten, 1);
  assert.equal(asked.includes('disco'), false);
  assert.equal(asked.length > 50, true);
  asked.length = 0;
  await open().useLayout(fifty);
  // Only once.
  assert.deepEqual(asked, []);
  assert.deepEqual(marks, ['frost']);
  assert.equal(forgotten, 1);
  await open().useLayout(null);
  assert.deepEqual(marks, []);
  assert.equal(forgotten, 2);
  // After an update effects may draw something else, on every tree.
  version = '1.1.0';
  await open().useLayout(null);
  assert.equal(forgotten, 3);
  await open().useLayout(fifty);
  version = '1.2.0';
  asked.length = 0;
  await open().useLayout(fifty);
  assert.ok(asked.length > 50);
  setOwn({ marks: ['frost'] });
  assert.ok(find('frost').flashes);
  assert.ok(!find('snow').flashes);
  setOwn({});
});

test('whoever asked before the trees changed gets the answer for the new ones', async () => {
  let flashes = false;
  const answers = [];
  const checks = openOwnFlashChecks({
    book: { unmeasured: () => null, forgetMeasured() {} },
    isMeasuring: () => false,
    checkEverywhere() {
      const result = flashes;
      return new Promise(resolve => answers.push(() => resolve(result)));
    },
  });
  const asked = checks.wouldFlash({ id: 'x', effect: { id: 'x' }, params: {}, measured: false }, { speed: 1 });
  flashes = true;
  checks.forget();
  answers.shift()();
  await eventually('it is asked again', () => answers.length);
  answers.shift()();
  assert.equal(await asked, true);
  checks.close();
});

test('nothing may flash, and the tree becomes another one: what plays is checked as it was tuned', async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-lights-'));
  const store = openStore(folder);
  const { id, effect } = find('fireflies');
  // Twice as fast it flashes with 50 LEDs, but not on our tree, and at its own pace on neither.
  const params = atTempo({}, effect.defaults, 2);
  store.write('settings', { flashing: false });
  store.write('show', { id, params, since: new Date().toISOString() });
  const home = homeOf(store);
  t.after(async () => {
    await home.close();
    fs.rmSync(folder, { recursive: true, force: true });
  });
  const tree = home.treeOf('1');
  assert.equal(await home.own.wouldFlash(find(id), params), false);
  assert.equal(tree.shown().id, id);
  await tree.become({ look: { fir: 'spruce' }, layout: treeOf('1x50') });
  await eventually('something else is on', () => tree.shown().id !== id);
});
