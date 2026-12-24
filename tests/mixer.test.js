/* What a string shows while shows come and go: without a player, on a clock of
 * the test's own. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { openMixer } from '../player/string/mixer.js';
import { eventually, pause } from './help/wait.js';

const FPS = 30;
const settled = () => new Promise(resolve => setImmediate(resolve));

/** A mixer with shows of one colour: the show 'lamp' is as bright as its setting `v` says, `step` more every second. */
function setUp({ covered = () => false } = {}) {
  let time = 100;
  const said = [];
  const runs = [];
  /** What openEffectRun would give. A test may let it wait, break it or end it. */
  function open({ effect, code }) {
    if (effect === 'nonsense') throw new Error('no effect nonsense');
    const run = {
      effect,
      code,
      plays: 0,
      closed: null,
      close() {
        run.closed ??= new Error('closed');
      },
      play({ params }) {
        const check = settings => {
          if (settings.v === null) throw new Error('broken');
        };
        run.plays++;
        return {
          ready: Promise.resolve(code?.wait).then(() => {
            if (run.closed) throw run.closed;
            check(params);
          }),
          at(second) {
            if (run.closed) throw run.closed;
            if (params.breaksAt <= second) throw new Error('a mistake');
            const v = params.v + (params.step ?? 0) * second;
            return [[v, v, v]];
          },
          async tune(changed) {
            check(changed);
            await changed.slow;
            params = changed;
          },
          close() {},
        };
      },
    };
    runs.push(run);
    return run;
  }
  const tell = what => (error, show) => said.push(`${what} ${show.id}: ${error.message}`);
  const mixer = openMixer({
    string: 1,
    clock: () => time,
    isCovered: covered,
    open,
    events: {
      began: (show, anew) => said.push((anew ? 'again ' : 'on ') + show.id),
      refused: tell('refused'),
      mistake: tell('mistake'),
      ended: tell('ended'),
    },
  });
  const show = (id, params = {}, more = {}) => {
    mixer.show({ id, params, start: time, fade_s: 1, ...more });
    return settled();
  };
  /** Plays for some seconds, and returns how bright each picture was. */
  function play(seconds) {
    const seen = [];
    for (const end = time + seconds; time < end - 1e-6;) {
      mixer.putOnWhatIsReady();
      seen.push(mixer.picture()[0]?.[0] ?? 0);
      time = mixer.dueAt();
      mixer.advance();
      time = mixer.dueAt();
    }
    return seen;
  }
  return {
    mixer,
    said,
    runs,
    show,
    play,
    sleep(seconds) {
      time += seconds;
    },
    now: () => time,
  };
}
const steps = seen => seen.slice(1).map((v, i) => v - seen[i]);

test('a show blends into the next one, and in the middle of that into another', async () => {
  const { show, play, mixer, runs } = setUp();
  await show(null);
  play(0.5);
  await show('lamp', { v: 200 });
  const rise = play(0.5);
  await show('lamp', { v: 100 });
  const rest = play(1.5);
  const seen = [...rise, ...rest];
  assert.ok(
    steps(seen).every(d => Math.abs(d) <= 12),
    seen.join(' '),
  );
  assert.equal(seen.at(-1), 100);
  assert.equal(mixer.isDark(), false);
  assert.deepEqual(
    runs.map(run => !!run.closed),
    [true, false],
    'the show that has faded out is closed',
  );
});

test('lights that are off and are told so once more stay dark without a fade, for that would switch them on', async () => {
  const { show, play, mixer } = setUp();
  await show('lamp', { v: 200 });
  play(1);
  await show(null);
  play(0.5);
  assert.equal(mixer.isDark(), false, 'it still fades');
  await show(null);
  assert.ok(play(0.2)[0] > 0, 'and goes on with that');
  play(1.5);
  assert.equal(mixer.isDark(), true);
  await show(null);
  mixer.putOnWhatIsReady();
  assert.equal(mixer.isDark(), true, 'as after settings were restored');
});

test('the same start with other settings or another name goes on where it is', async () => {
  const { show, play, mixer, runs, now } = setUp();
  const start = now();
  await show('lamp', { v: 10, step: 10 }, { start });
  play(2);
  await show('lamp', { v: 100, step: 10 }, { start });
  const [first] = play(0.1);
  assert.ok(Math.abs(first - 120) < 1, `at once, and in its second second: ${first}`);
  await show('p-mine', { v: 100, step: 10 }, { start, effect: 'lamp' });
  assert.equal(runs.length, 1);
  assert.equal(runs[0].plays, 1);
  assert.equal(mixer.onNow().id, 'p-mine');
});

test('if nothing may flash other settings blend in, one after the other, however fast they come', async () => {
  const { show, play, runs, said, now } = setUp();
  const start = now();
  const soft = { start, blend_s: 1.5 };
  await show('lamp', { v: 0 }, soft);
  play(0.5);
  const seen = [];
  for (let i = 0; i < 30; i++) {
    await show('lamp', { v: i % 2 ? 0 : 255 }, soft);
    seen.push(...play(0.1));
    await settled();
  }
  await show('lamp', { v: 255 }, soft);
  for (let i = 0; i < 40; i++) {
    seen.push(...play(0.1));
    await settled();
  }
  assert.ok(Math.max(...steps(seen).map(Math.abs)) <= 9, seen.join(' '));
  assert.equal(seen.at(-1), 255, 'the newest settings are the ones that stay');
  assert.equal(runs.length, 1, 'it is still the same process');
  assert.equal(runs[0].closed, null);
  assert.deepEqual(said, ['on lamp'], 'and the same show');
  await show('other', { v: 100 });
  play(2);
  assert.ok(runs[0].closed, 'it ends with the show');
});

test('settings that do not work do not blend in either, and the ones before stay', async () => {
  const { show, play, said, runs, now } = setUp();
  const soft = { start: now(), blend_s: 1.5 };
  await show('lamp', { v: 50 }, soft);
  play(0.5);
  await show('lamp', { v: null }, soft);
  play(0.1);
  await settled();
  assert.equal(play(1).at(-1), 50);
  assert.deepEqual(said, ['on lamp', 'refused lamp: broken']);
  assert.equal(runs[0].closed, null);
});

test('what does not work changes nothing', async () => {
  const { show, play, said, now } = setUp();
  const start = now();
  await show('lamp', { v: 50 }, { start });
  await show('lamp', { v: null }, { start });
  await show('nonsense');
  await show('other', { v: null });
  assert.ok(play(1.5).every(v => v === 50));
  assert.deepEqual(said, [
    'refused lamp: broken',
    'refused nonsense: no effect nonsense',
    'refused other: broken',
    'on lamp',
  ]);
});

test('a show that needs a while to get ready lets the one before go on, and only the newest comes on', async () => {
  const { show, play, runs, said } = setUp();
  await show('lamp', { v: 50 });
  play(1);
  let finish;
  const wait = new Promise(resolve => {
    finish = resolve;
  });
  await show('slow', { v: 100 }, { code: { version: 'a', wait } });
  await show('later', { v: 200 }, { code: { version: 'b', wait } });
  assert.ok(play(3).every(v => v === 50));
  finish();
  await settled();
  assert.equal(play(1.5).at(-1), 200);
  assert.deepEqual(said, ['on lamp', 'on later']);
  assert.equal(!!runs[1].closed, true);
});

test('what is tuned while it gets ready is not lost, and does not begin it anew', async () => {
  const { show, play, runs, now } = setUp();
  let finish;
  const code = {
    version: 'a',
    wait: new Promise(resolve => {
      finish = resolve;
    }),
  };
  const start = now();
  await show('own', { v: 10 }, { start, code });
  await show('own', { v: 20 }, { start, code });
  finish();
  await settled();
  assert.equal(play(1.5).at(-1), 20);
  assert.equal(runs.length, 1);
});

test('a mistake while it plays: the last picture stays', async () => {
  const { show, play, said } = setUp();
  await show('lamp', { v: 50, step: 10, breaksAt: 1 });
  const seen = play(2);
  assert.ok(seen.at(-1) > 59 && seen.at(-1) <= 60);
  assert.match(said.at(-1), /^mistake lamp: a mistake/);
});

test(
  'a show whose process has ended is told of once, stands still, and is started again',
  { timeout: 10000 },
  async () => {
    const { show, play, said, runs, mixer } = setUp();
    await show('own', { v: 50 }, { code: { version: 'a' } });
    play(1);
    runs[0].closed = new Error('endless');
    assert.ok(play(1).every(v => v === 50));
    assert.deepEqual(said, ['on own', 'ended own: endless']);
    await eventually('it is started again', () => runs.length === 2);
    await settled();
    assert.ok(play(1.5).every(v => v === 50));
    assert.equal(said.at(-1), 'on own');
    mixer.close();
  },
);

test('nobody waits for a show that was replaced meanwhile', { timeout: 10000 }, async () => {
  const { show, play, runs, mixer } = setUp();
  await show('own', { v: 50 }, { code: { version: 'a' } });
  play(1);
  runs[0].closed = new Error('endless');
  play(0.1);
  await show('lamp', { v: 90 });
  await pause(2300);
  assert.equal(runs.length, 2);
  assert.equal(play(1.5).at(-1), 90);
  mixer.close();
});

test('another tree or other files: it is drawn afresh, without a fade', async () => {
  const { show, play, mixer, said, runs } = setUp();
  await show('lamp', { v: 50 });
  play(1);
  mixer.show(mixer.newest(), { anew: true });
  await settled();
  play(0.1);
  assert.deepEqual(said, ['on lamp', 'again lamp']);
  assert.equal(runs.length, 2);
});

test('settings that are just being taken over are not lost when the pace changes', async () => {
  const { show, play, mixer, runs } = setUp();
  await show('lamp', { v: 10 }, { start: 100 });
  play(1);
  let takeOver;
  const [{ plays }] = runs;
  assert.equal(plays, 1);
  // In the sandbox that takes a moment.
  mixer.show({ id: 'lamp', params: { v: 90, slow: new Promise(done => (takeOver = done)) }, start: 100 });
  mixer.setPace(FPS / 3);
  takeOver();
  await settled();
  assert.equal(play(2).at(-1), 90);
  assert.equal(mixer.newest().params.v, 90);
});

test('another tree or other files in the middle of a fade: the fade goes on', async () => {
  const { show, play, mixer, runs } = setUp();
  await show('lamp', { v: 0 });
  play(1);
  // As softly as at night.
  await show('other', { v: 200 }, { fade_s: 15 });
  const seen = play(5);
  mixer.show(mixer.newest(), { anew: true });
  await settled();
  seen.push(...play(4));
  mixer.setPace(FPS / 2);
  await settled();
  seen.push(...play(7));
  assert.ok(
    steps(seen).every(d => d >= 0 && d <= 3),
    seen.join(' '),
  );
  assert.equal(seen.at(-1), 200);
  assert.equal(runs.filter(run => !run.closed).length, 1, 'nothing of all that is left open');
});

test('a show whose process ends while it starts is still the one that is wanted', { timeout: 10000 }, async () => {
  const { show, play, runs, mixer } = setUp();
  await show('lamp', { v: 50 });
  play(1);
  let fail;
  const code = {
    version: 'a',
    wait: new Promise(resolve => {
      fail = resolve;
    }),
  };
  await show('own', { v: 90 }, { code });
  runs[1].closed = new Error('ended');
  fail();
  await settled();
  assert.equal(mixer.newest().id, 'own', 'what is on is another one');
  // The layout changes before the next try.
  mixer.show(mixer.newest(), { anew: true });
  await settled();
  assert.equal(play(1.5).at(-1), 90);
  await pause(2300);
  assert.equal(runs.length, 3, 'and it is not started twice');
  mixer.close();
});

test('a show that waits to be started again is, even if another one is refused meanwhile', { timeout: 20000 }, async () => {
  const { show, play, runs, said, mixer } = setUp();
  await show('own', { v: 50 }, { code: { version: 'a' } });
  play(1);
  runs[0].closed = new Error('endless');
  play(0.1);
  await show('other', { v: null });
  await show('nonsense');
  await eventually('it is started again', () => runs.length === 3);
  await settled();
  assert.equal(play(1.5).at(-1), 50);
  assert.equal(said.filter(line => line.startsWith('ended')).length, 1);
  mixer.close();
});

test('under the pictures of a browser nobody sees a change, so it does not fade', async () => {
  const { show, play } = setUp({ covered: () => true });
  await show('lamp', { v: 50 });
  play(1);
  await show('lamp', { v: 200 });
  assert.equal(play(0.1)[0], 200);
});

test('after a pause of the computer frames are left out, not sent in a burst', async () => {
  const { show, play, mixer, sleep } = setUp();
  await show('lamp', { v: 0, step: 1 });
  play(1);
  sleep(2);
  assert.equal(mixer.advance(), 2 * FPS);
  assert.equal(Math.round(play(0.1)[0]), 3);
});
