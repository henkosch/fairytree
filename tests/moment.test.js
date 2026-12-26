/* An effect or a brightness for a moment, and what "as before" means in every case: the table in
 * docs/contracts/player.md, "For a moment". On a made-up clock; with a whole server: moment.real.js. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { openBrightness } from '../server/playback/brightness-flashing-frame-rate.js';
import { openShowSelection } from '../server/playback/show-selection.js';
import { openMoments } from '../server/playback/moment.js';
import { openScheduler } from '../server/playback/scheduler.js';
import { openCurrentShow } from '../server/playback/current-show.js';
import { cleanSlots } from '../server/playback/timetable.js';
import { openBook } from '../effects/engine/catalogue/book.js';
import { find, isMeasuring, shows } from '../effects/engine/catalogue/catalogue.js';

const PARTY = { id: 'disco', brightness: 100, seconds: 20 };
const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7];
const slot = (id, start, play, brightness = 60) => ({ id, days: EVERY_DAY, start, play, every_min: 3, brightness });
const at = text => new Date(text).getTime();

/** The parts of a tree that decide what is on, and `files`, their data folder. */
function made(t, { files = {}, when = '2026-12-22T17:00' } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const time = { wall: at(when), clock: 1000 };
  const EMPTY = {
    favourites: { groups: [{ id: 'favourites', shows: ['candles', 'aurora', 'snow', 'galaxy'] }] },
    timetable: { slots: [] },
    settings: { brightness: 30 },
    show: null,
  };
  const store = {
    read: name => structuredClone(files[name] ?? EMPTY[name]),
    write(name, value) {
      files[name] = structuredClone(value);
    },
  };
  const book = openBook({ groups: store.read('favourites'), profiles: [] }, { find, shows, save() {} });
  const show = openCurrentShow(store, find, { wall: () => time.wall });
  const lights = openBrightness(store, { file: 'settings', mayFlash: () => true });
  const clocks = { wall: () => time.wall, clock: () => time.clock };
  const scheduler = openScheduler({ store, show, book, lights, find, isMeasuring, ...clocks });
  const gone = new Set();
  const moments = openMoments({ show, lights, scheduler, isMeasuring, mayStay: id => !gone.has(id), clock: clocks.clock });
  const others = { live: { end() {} }, received: { makeWay() {} } };
  const selection = openShowSelection({ show, scheduler, moments, ...others, find, wouldFlash: async () => false });
  const close = () => [moments, selection, scheduler, show, lights].forEach(part => part.close());
  t.after(close);
  const put = (id, params = {}) => selection.chooseShow().put(id, params, {});
  return {
    files, time, show, lights, scheduler, moments, selection, gone, put, close,
    begin: moment => selection.chooseMoment().begin(moment),
    /** What is seen: the effect and the brightness. */
    seen: () => [show.asSeen().id, lights.asSeen()],
    /** All that is to be there again afterwards: nothing in it changes by itself as time goes. */
    all() {
      const { next_s: left, timetable, ...decided } = scheduler.state();
      const { start } = show.forPlayers();
      const kept = structuredClone(files);
      delete kept.timetable?.seen;
      return { ...show.asSeen(), start, light: lights.forPlayers().level, last: show.last(), decided, byHand: timetable.by_hand, kept };
    },
    pass(seconds) {
      for (let s = 0; s < seconds; s++) {
        time.wall += 1000;
        time.clock += 1;
        t.mock.timers.tick(1000);
        scheduler.tick();
      }
    },
  };
}
/** Lets a party come and go; in between it is seen. */
function party(tree) {
  tree.begin(PARTY);
  assert.deepEqual(tree.seen(), ['disco', 100]);
  tree.pass(PARTY.seconds - 1);
  assert.deepEqual(tree.seen(), ['disco', 100]);
  tree.pass(2);
  assert.equal(tree.moments.state(), null);
}

const EVENING = cleanSlots([slot('evening', '16:00', { show: 'aurora' }), slot('night', '22:00', null)]);
const GROUP = cleanSlots([slot('evening', '16:00', { group: 'favourites' })]);
const CASES = {
  'an effect chosen by hand': tree => tree.put('sea'),
  'one that was tuned and not saved': tree => tree.put('sea', { pace: 1.5 }),
  'the same effect as the party, in other colours': tree => tree.put('disco', { pace: 0.5 }),
  'lights off by hand': tree => {
    tree.put('sea', { pace: 1.5 });
    tree.selection.switchLights(false);
  },
  'a group that takes turns': tree => tree.selection.rotate(true, 'favourites'),
  'a slot of the timetable': tree => tree.selection.setTimetable({ slots: EVENING }),
  'a group of the timetable': tree => tree.selection.setTimetable({ slots: GROUP }),
  'chosen by hand, over the timetable': tree => {
    tree.selection.setTimetable({ slots: EVENING });
    tree.put('sea');
    tree.selection.setBrightness(45);
  },
  'switched off by hand, over the timetable': tree => {
    tree.selection.setTimetable({ slots: EVENING });
    tree.selection.switchLights(false);
  },
};
for (const [name, prepare] of Object.entries(CASES)) {
  test(`before: ${name}`, t => {
    const tree = made(t);
    prepare(tree);
    tree.pass(5);
    const before = tree.all();
    party(tree);
    assert.deepEqual(tree.all(), before);
  });
}

test('off by the timetable: off again, and at night no moment dazzles anybody', t => {
  const files = { timetable: { slots: EVENING }, settings: { brightness: 90 } };
  const tree = made(t, { files, when: '2026-12-23T03:00' });
  assert.equal(tree.show.get().id, null);
  tree.begin({ id: 'candles', seconds: 20 });
  assert.deepEqual(tree.seen(), ['candles', 30]);
  tree.begin({ id: 'candles', seconds: 20 });
  assert.deepEqual(tree.seen(), ['candles', 30], 'nor does a second one');
  tree.pass(21);
  assert.deepEqual([...tree.seen(), tree.scheduler.state().by], [null, 90, 'timetable']);
  party(tree);
  assert.equal(tree.show.get().id, null, 'as bright as somebody says');
});

test('the turn of a group stands still, unless only the brightness is another one', t => {
  const tree = made(t);
  tree.selection.rotate(true, 'favourites');
  const { id } = tree.show.get();
  const left = tree.scheduler.state().next_s;
  tree.begin({ id: 'disco', seconds: 600 });
  tree.pass(599);
  assert.equal(tree.scheduler.state().next_s, left);
  tree.pass(2);
  assert.equal(tree.show.get().id, id);
  assert.ok(Math.abs(tree.scheduler.state().next_s - left) <= 1, 'it gets the rest of its turn');
  tree.begin({ brightness: 10, seconds: 600 });
  tree.pass(300);
  assert.notEqual(tree.show.get().id, id, 'under another brightness they go on');
  assert.equal(tree.seen()[1], 10);
});

test('a moment that comes and goes under a light show does not end its rest, nor the other way round', t => {
  const tree = made(t), { scheduler } = tree;
  tree.selection.rotate(true, 'favourites');
  const { id } = tree.show.get(), left = scheduler.state().next_s;
  scheduler.pauseTurns('light show', true);
  tree.pass(100);
  tree.begin(PARTY);
  tree.pass(200);
  assert.deepEqual([tree.show.get().id, scheduler.state().next_s], [id, left], 'the moment is over, the light show is not');
  tree.begin({ ...PARTY, seconds: 300 });
  scheduler.pauseTurns('light show', false);
  tree.pass(290);
  assert.equal(scheduler.state().next_s, left);
  tree.pass(11);
  assert.ok(Math.abs(scheduler.state().next_s - left) <= 1, 'the rest of its turn');
  tree.pass(left + 1);
  assert.notEqual(tree.show.get().id, id);
});

test('a slot that begins under a light show is on below it, and its group begins with a full turn afterwards', t => {
  const slots = cleanSlots([slot('evening', '16:00', { show: 'aurora' }, 80), slot('late', '20:00', { group: 'favourites' }, 40)]);
  const tree = made(t, { files: { timetable: { slots } }, when: '2026-12-22T19:59:50' }), { scheduler } = tree;
  scheduler.pauseTurns('light show', true);
  tree.pass(600);
  const { id, brightness } = { id: tree.show.get().id, brightness: tree.seen()[1] };
  assert.ok(['candles', 'aurora', 'snow', 'galaxy'].includes(id));
  assert.equal(brightness, 40, 'also what covers it is as bright as the slot says');
  const left = scheduler.state().next_s;
  assert.ok(left >= 0.8 * 180 - 1);
  scheduler.pauseTurns('light show', false);
  tree.pass(left - 3);
  assert.equal(tree.show.get().id, id);
  tree.pass(5);
  assert.notEqual(tree.show.get().id, id);
});

test('a slot that begins meanwhile is what comes after it', t => {
  const files = { timetable: { slots: EVENING }, settings: { brightness: 60 } };
  const tree = made(t, { files, when: '2026-12-22T21:59:50' });
  assert.deepEqual(tree.seen(), ['aurora', 60]);
  party(tree);
  assert.deepEqual([tree.seen()[0], tree.scheduler.state().by], [null, 'timetable'], 'the lights go off at ten');
  tree.close();
  t.mock.timers.reset();
  const early = made(t, { files: { timetable: { slots: EVENING } }, when: '2026-12-22T15:59:50' });
  early.begin(PARTY);
  early.pass(15);
  assert.deepEqual(early.seen(), ['disco', 100], 'and it does not end the moment');
  early.pass(6);
  assert.deepEqual(early.seen(), ['aurora', 60]);
});

test('a slot that begins during a film is seen, dim, and afterwards as bright as it says', t => {
  const slots = cleanSlots([slot('evening', '16:00', { show: 'aurora' }, 80), slot('night', '22:00', { show: 'candles' }, 10)]);
  const tree = made(t, { files: { timetable: { slots } }, when: '2026-12-22T21:59:50' });
  tree.begin({ brightness: 15, seconds: 60 });
  assert.deepEqual(tree.seen(), ['aurora', 15]);
  tree.pass(20);
  assert.deepEqual(tree.seen(), ['candles', 15]);
  tree.pass(41);
  assert.deepEqual([...tree.seen(), tree.scheduler.state().timetable.by_hand], ['candles', 10, false]);
});

test('a second ring makes it longer, and what was before both comes back', t => {
  const tree = made(t);
  tree.put('sea');
  tree.begin(PARTY);
  const { start } = tree.show.forPlayers();
  tree.pass(15);
  tree.begin(PARTY);
  assert.equal(tree.show.forPlayers().start, start, 'the party goes on where it is');
  tree.pass(19);
  assert.deepEqual([tree.seen()[0], tree.moments.state().left_s], ['disco', 1]);
  tree.pass(2);
  assert.deepEqual(tree.seen(), ['sea', 30]);
});

test('a bell during a film: afterwards it is dark again, and after the film as before', t => {
  const tree = made(t);
  tree.put('sea');
  tree.begin({ brightness: 5, seconds: 100 });
  assert.deepEqual(tree.seen(), ['sea', 5]);
  tree.pass(10);
  tree.begin(PARTY);
  assert.deepEqual(tree.seen(), ['disco', 100]);
  tree.pass(21);
  assert.deepEqual(tree.seen(), ['sea', 5]);
  tree.pass(70);
  assert.deepEqual([...tree.seen(), tree.moments.state()], ['sea', 30, null]);
});

test('without an effect it is what is on, or in the dark what was on last', t => {
  const tree = made(t);
  assert.deepEqual(tree.moments.meant(), {});
  tree.put('sea', { pace: 2 });
  tree.selection.switchLights(false);
  const { id, params } = tree.moments.meant();
  assert.deepEqual([id, params], ['sea', { pace: 2 }]);
});

test('whoever chooses something meanwhile gets it, at once and for good', t => {
  const WAYS = {
    'an effect': [tree => tree.put('velvet'), 'velvet'],
    'lights off': [tree => tree.selection.switchLights(false), null],
    'the next one': [tree => tree.selection.next(), 'one of the group'],
    'a group': [tree => tree.selection.rotate(true, 'favourites'), 'one of the group'],
  };
  for (const [name, [choose, expected]] of Object.entries(WAYS)) {
    const tree = made(t);
    tree.put('sea');
    tree.selection.rotate(true, 'favourites');
    tree.begin(PARTY);
    tree.pass(3);
    choose(tree);
    const [id, brightness] = tree.seen();
    if (expected === 'one of the group') assert.ok(['candles', 'aurora', 'snow', 'galaxy'].includes(id), name);
    else assert.equal(id, expected, name);
    assert.deepEqual([brightness, tree.moments.state()], [30, null], name);
    tree.pass(30);
    assert.equal(tree.seen()[0], id, name);
    tree.close();
    t.mock.timers.reset();
  }
});

test('after "off" during a party, "on" brings what was on before it', t => {
  const tree = made(t);
  tree.put('sea', { pace: 1.5 });
  tree.begin(PARTY);
  tree.selection.switchLights(false);
  assert.equal(tree.seen()[0], null);
  tree.selection.switchLights(true);
  const { id, params } = tree.show.get();
  assert.deepEqual([id, params], ['sea', { pace: 1.5 }]);
});

test('switched on during a party in the dark: they stay on after it', t => {
  const tree = made(t);
  tree.put('sea');
  tree.selection.switchLights(false);
  tree.begin(PARTY);
  tree.selection.switchLights(true);
  assert.deepEqual(tree.seen(), ['disco', 100]);
  tree.pass(21);
  assert.deepEqual(tree.seen(), ['sea', 30]);
});

test('a brightness that somebody sets meanwhile holds, and the effect still goes back', t => {
  const tree = made(t);
  tree.put('sea');
  tree.begin(PARTY);
  tree.selection.setBrightness(50);
  assert.deepEqual(tree.seen(), ['disco', 50]);
  tree.pass(21);
  assert.deepEqual(tree.seen(), ['sea', 50]);
  tree.begin({ brightness: 5, seconds: 20 });
  tree.selection.setBrightness(70);
  assert.deepEqual([...tree.seen(), tree.moments.state()], ['sea', 70, null], 'nothing is left of that one');
});

test('a film stays dark, whatever effect somebody chooses, but not after "back to the timetable"', t => {
  const tree = made(t);
  tree.selection.setTimetable({ slots: EVENING });
  tree.begin({ brightness: 5, seconds: 600 });
  tree.put('sea');
  assert.deepEqual(tree.seen(), ['sea', 5]);
  tree.selection.followTimetable();
  assert.deepEqual(tree.seen(), ['aurora', 60]);
});

test('a choice that was still being checked comes after the moment, and a later one ends it', t => {
  const tree = made(t);
  const early = tree.selection.chooseShow();
  tree.begin(PARTY);
  early.put('sea', {}, {});
  assert.equal(tree.seen()[0], 'disco');
  tree.pass(21);
  assert.equal(tree.seen()[0], 'sea');
  // The other way round: the moment is still being checked when somebody chooses.
  const slow = tree.selection.chooseMoment();
  tree.put('velvet');
  assert.equal(slow.isLatest(), false);
  const first = tree.selection.chooseMoment();
  tree.selection.chooseMoment();
  assert.equal(first.isLatest(), false, 'of two that were asked for the newer one counts');
});

test('nothing lies over a pattern that is filmed', t => {
  const tree = made(t);
  tree.begin(PARTY);
  tree.show.set('scan', {});
  assert.deepEqual([...tree.seen(), tree.moments.state()], ['scan', 30, null]);
  assert.throws(() => tree.begin(PARTY), { status: 409, message: 'measuring' });
});

test('an effect that is gone, or may not be seen any more, is the end of its moment', t => {
  const tree = made(t);
  tree.put('sea');
  tree.begin({ brightness: 10, seconds: 60 });
  tree.begin(PARTY);
  tree.moments.check();
  assert.equal(tree.seen()[0], 'disco');
  tree.gone.add('disco');
  tree.moments.check();
  assert.deepEqual(tree.seen(), ['sea', 10], 'the one with a brightness alone goes on');
  tree.selection.endMoments();
  assert.deepEqual(tree.seen(), ['sea', 30], 'back now');
});

test('a restart in the middle of a party leaves nothing of it', t => {
  const files = {};
  const tree = made(t, { files });
  tree.put('sea', { pace: 1.5 });
  tree.begin(PARTY);
  tree.pass(3);
  tree.close();
  t.mock.timers.reset();
  const again = made(t, { files });
  assert.deepEqual(again.seen(), ['sea', 30]);
  assert.deepEqual(again.show.get().params, { pace: 1.5 });
});

test('it comes and goes softly, however slowly the show below came on', t => {
  const tree = made(t);
  tree.selection.setTimetable({ slots: cleanSlots([slot('evening', '16:00', { show: 'candles' }, 30)]) });
  tree.show.set('aurora', {}, 15);
  tree.begin(PARTY);
  assert.equal(tree.show.forPlayers().fade_s, 1);
  tree.pass(21);
  assert.deepEqual([tree.show.forPlayers().id, tree.show.forPlayers().fade_s], ['aurora', 1]);
  tree.show.set('candles', {}, 15);
  assert.equal(tree.show.forPlayers().fade_s, 15);
});
