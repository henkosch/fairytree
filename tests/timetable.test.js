/* The timetable and the scheduler, on a made-up clock. */
import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import { FIRST, find, isMeasuring, setOwn, shows } from '../effects/engine/catalogue/catalogue.js';
import { nextOf, openBook } from '../effects/engine/catalogue/book.js';
import { openScheduler, untouchedSlot } from '../server/playback/scheduler.js';
import { endOldPattern } from '../server/scan/scan-pattern.js';
import { openCurrentShow } from '../server/playback/current-show.js';
import { cleanSlots, meanwhile, slotAt } from '../server/playback/timetable.js';

// Budapest: summer time begins on 28 March 2027 at 2:00 and ends on 31 October 2027 at 3:00.
const zone = process.env.TZ;
process.env.TZ = 'Europe/Budapest';
after(() => {
  if (zone === undefined) delete process.env.TZ;
  else process.env.TZ = zone;
});

const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7];
const MINUTE = 60e3;
const HOUR = 60 * MINUTE;
const at = text => new Date(text).getTime();
const slot = (id, start, play = null, more = {}) => ({
  id,
  days: EVERY_DAY,
  start,
  play,
  every_min: 3,
  brightness: 100,
  ...more,
});
const day = cleanSlots([
  slot('morning', '07:00', { group: 'g-calm' }, { brightness: 60 }),
  slot('evening', '16:00', { group: 'favourites' }),
  slot('night', '22:30', { group: 'g-night' }, { brightness: 30, every_min: 20 }),
]);
const on = (slots, when) => slotAt(slots, at(when))?.slot.id;

test('a slot lasts until the next one, also over midnight', () => {
  assert.deepEqual(
    ['06:59', '07:00', '15:59', '16:00', '22:29', '22:30', '23:59'].map(t => on(day, `2026-12-22T${t}`)),
    ['night', 'morning', 'morning', 'evening', 'evening', 'night', 'night'],
  );
  assert.equal(on(day, '2026-12-23T00:00'), 'night');
  const now = slotAt(day, at('2026-12-23T03:00'));
  assert.equal(new Date(now.at).getHours(), 22);
  assert.equal(new Date(now.at).getDate(), 22);
  assert.equal(now.next.slot.id, 'morning');
  assert.equal(slotAt([], at('2026-12-22T12:00')), null);
});

test('days of the week: a single slot lasts a week', () => {
  const weekend = cleanSlots([
    slot('party', '18:00', null, { days: [6] }),
    slot('quiet', '09:00', null, { days: [1, 2, 3, 4, 5] }),
  ]);
  assert.equal(on(weekend, '2026-12-26T17:59'), 'quiet'); // Saturday
  assert.equal(on(weekend, '2026-12-26T18:00'), 'party');
  assert.equal(on(weekend, '2026-12-28T08:59'), 'party'); // Monday
  const once = cleanSlots([slot('only', '12:00', null, { days: [3] })]);
  const now = slotAt(once, at('2026-12-23T11:59'));
  assert.equal(new Date(now.at).getDate(), 16);
  assert.equal(new Date(now.next.at).getDate(), 23);
});

test('summer time begins and ends', () => {
  const early = cleanSlots([slot('late', '23:00'), slot('gap', '02:30'), slot('early', '06:00')]);
  // 2:30 does not exist on that night: it comes when the clock jumps from 2:00 to 3:00.
  const spring = m => slotAt(early, at('2027-03-28T01:00') + m * MINUTE);
  assert.deepEqual(
    [spring(0), spring(59), spring(60), spring(239), spring(240)].map(s => s.slot.id),
    ['late', 'late', 'gap', 'gap', 'early'],
  );
  // And it does not get in the way of what starts at 3:00.
  const three = cleanSlots([slot('gap', '02:30'), slot('three', '03:00')]);
  assert.deepEqual(
    [59, 60, 90, 120].map(m => slotAt(three, at('2027-03-28T01:00') + m * MINUTE).slot.id),
    ['three', 'three', 'three', 'three'],
  );
  // 2:30 comes twice: it starts at the first and does not start again.
  const autumn = m => slotAt(early, at('2027-10-31T01:00') + m * MINUTE);
  assert.deepEqual(
    [autumn(89), autumn(90), autumn(125), autumn(150), autumn(359), autumn(360)].map(s => s.slot.id),
    ['late', 'gap', 'gap', 'gap', 'gap', 'early'],
  );
  assert.equal(new Set([autumn(90), autumn(125), autumn(150), autumn(200)].map(s => s.at)).size, 1);
  // The day after, everything is at its usual time.
  assert.equal(new Date(slotAt(early, at('2027-03-29T07:00')).at).getHours(), 6);
});

test('slots that make no sense are refused', () => {
  const good = slot('a', '10:00');
  for (const bad of [
    { days: [] },
    { days: [0] },
    { days: [8] },
    { start: '24:00' },
    { start: '7:00' },
    { start: 7 },
    { play: {} },
    { play: 'candles' },
    { brightness: 0 },
    { every_min: -1 },
    { every_min: 1.5 },
  ])
    assert.equal(cleanSlots([{ ...good, ...bad }]), null, JSON.stringify(bad));
  assert.equal(cleanSlots([good, good]), null, 'the same id twice');
  assert.equal(cleanSlots([null]), null);
  assert.equal(cleanSlots('x'), null);
  assert.deepEqual(
    cleanSlots([slot('b', '12:00'), good]).map(s => s.id),
    ['a', 'b'],
  );
});

// ----------------------------------------------------------- the scheduler
/** A scheduler on a clock that only moves when told. `files` is its data folder. */
function made(files = {}, when = '2026-12-22T17:00') {
  const time = { wall: at(when), clock: 1000 };
  const store = {
    read: name =>
      structuredClone(
        files[name] ??
          {
            favourites: { groups: [{ id: 'favourites', shows: ['candles', 'aurora', 'snow', 'galaxy'] }] },
            timetable: { slots: [] },
            show: null,
          }[name],
      ),
    write: (name, value) => {
      files[name] = structuredClone(value);
    },
  };
  const book = openBook(
    { groups: store.read('favourites'), profiles: [] },
    { find, shows, save: () => store.write('favourites', book.kept()) },
  );
  const show = openCurrentShow(store, find, { wall: () => time.wall });
  const lights = {
    percent: 100,
    allowed: true,
    glide: 0,
    brightness: () => lights.percent,
    flashing: () => lights.allowed,
    setBrightness(v, s) {
      lights.percent = v;
      lights.glide = s;
    },
    setAtOnce: (v, s) => lights.setBrightness(v, s),
  };
  const scheduler = openScheduler({
    store,
    show,
    book,
    lights,
    find,
    isMeasuring,
    wall: () => time.wall,
    clock: () => time.clock,
  });
  open.push(scheduler);
  return {
    files,
    time,
    book,
    show,
    lights,
    scheduler,
    id: () => show.get().id,
    by: () => scheduler.state().timetable,
    in: group => book.group(group).shows.includes(show.get().id),
    pass(ms) {
      for (const end = time.wall + ms; time.wall < end;) {
        const step = Math.min(10e3, end - time.wall);
        time.wall += step;
        time.clock += step / 1000;
        scheduler.tick();
      }
    },
    goTo(text) {
      this.pass(at(text) - time.wall);
    },
  };
}
const open = [];
after(() => open.forEach(p => p.close()));

test('without a timetable the favourites take turns as ever, and do not repeat the last ones', () => {
  const tree = made();
  tree.show.set('candles');
  assert.equal(tree.scheduler.state().rotate, false);
  tree.pass(HOUR);
  assert.equal(tree.id(), 'candles');
  tree.scheduler.setRotation(true);
  const seen = [];
  tree.show.onChange(() => seen.push(tree.id()));
  tree.pass(2 * HOUR);
  assert.ok(seen.length >= 38 && seen.length <= 62, `${seen.length} in two hours`);
  seen.forEach((id, i) => assert.ok(!seen.slice(Math.max(0, i - 2), i).includes(id), 'one of the last two again'));
  const last = tree.id();
  tree.scheduler.switchOff();
  tree.pass(HOUR);
  assert.equal(tree.id(), null, 'off means off');
  tree.scheduler.switchOn();
  assert.equal(tree.id(), last);
  assert.equal(tree.by().by_hand, false);
});

test('"next" takes the next one of the group at once, with a full turn', () => {
  const tree = made();
  const first = tree.id();
  assert.equal(tree.scheduler.next(), false, 'nobody takes turns');
  assert.equal(tree.id(), first);
  tree.scheduler.setRotation(true);
  tree.pass(100e3);
  const seen = [tree.id()];
  for (let i = 0; i < 6; i++) {
    assert.ok(tree.scheduler.next());
    assert.ok(tree.in('favourites'));
    assert.ok(!seen.slice(-2).includes(tree.id()));
    seen.push(tree.id());
  }
  const { next_s: left, by_timetable: planned } = tree.scheduler.state();
  assert.ok(left >= 120);
  assert.ok(!planned);
  tree.pass(110e3);
  assert.equal(tree.id(), seen.at(-1));
  tree.scheduler.switchOff();
  tree.scheduler.next();
  assert.notEqual(tree.id(), null, 'who asks for the next one wants to see it');
});

test('the time left is that of the timetable if its next slot comes first, and nothing without another one', () => {
  const tree = made({}, '2026-12-22T22:28');
  tree.scheduler.setTimetable({ slots: day });
  const left = tree.scheduler.state().next_s;
  assert.ok(left > 100 && left <= 120, `${left}`);
  tree.book.saveGroup({ id: 'favourites', shows: [tree.id()] });
  assert.equal(tree.scheduler.state().next_s, null);
  assert.equal(tree.scheduler.state().rotate, true);
  tree.book.saveGroup({ id: 'favourites', shows: [] });
  assert.equal(tree.scheduler.state().next_s, null);
});

test('one step back while a group takes turns: it gets a full turn, then the group goes on', () => {
  const tree = made();
  tree.scheduler.setTimetable({ slots: day });
  assert.ok(tree.scheduler.state().by_timetable);
  tree.scheduler.pick('storm', {}, { goOn: true });
  assert.equal(tree.id(), 'storm');
  assert.equal(tree.by().by_hand, false);
  assert.equal(tree.scheduler.state().rotate, true);
  tree.pass(5 * MINUTE);
  assert.ok(tree.in('favourites'), 'the slot goes on');
  tree.scheduler.next();
  assert.ok(tree.in('favourites'));
  assert.ok(!tree.by().by_hand);
  // Chosen by hand it stays, as ever, and then there is no group to go on.
  tree.scheduler.pick('storm', {});
  tree.scheduler.pick('snow', {}, { goOn: true });
  tree.pass(HOUR);
  assert.equal(tree.id(), 'snow');
  assert.equal(tree.by().by_hand, true);
  assert.equal(tree.scheduler.state().by_timetable, false);
  tree.scheduler.setRotation(true, 'g-calm');
  assert.equal(tree.scheduler.state().rotate, true);
  assert.equal(tree.scheduler.state().by_timetable, false);
});

test('whose turn is next', () => {
  assert.equal(nextOf([], []), null);
  assert.equal(nextOf(['a'], ['a']), 'a');
  assert.equal(nextOf(['a', 'b'], ['b', 'a']), 'b');
  const ten = [...'abcdefghij'];
  for (let i = 0; i < 100; i++) assert.ok('fghij'.includes(nextOf(ten, [...'xabcde'])));
});

test('a day by the timetable: groups, brightness, and soft changes', () => {
  const tree = made();
  assert.ok(tree.scheduler.setTimetable({ slots: day }));
  assert.equal(tree.by().now, 'evening');
  assert.ok(tree.in('favourites'));
  tree.goTo('2026-12-22T22:31');
  assert.equal(tree.by().now, 'night');
  assert.equal(tree.lights.percent, 30);
  assert.equal(tree.in('g-night'), true);
  assert.equal(tree.by().by_hand, false);
  assert.equal(tree.show.get().fade_s, 15);
  const seen = new Set();
  tree.show.onChange(() => {
    seen.add(tree.id());
    assert.equal(tree.show.get().fade_s, 15, 'softly at night');
  });
  tree.goTo('2026-12-23T06:59');
  assert.ok(seen.size >= 4, 'night lights take turns');
  for (const id of seen) assert.ok(tree.book.group('g-night').shows.includes(id));
  assert.equal(tree.by().next.start, '07:00');
  assert.equal(tree.by().next.day, 3);
  tree.goTo('2026-12-23T07:01');
  assert.ok(tree.in('g-calm'));
  assert.equal(tree.lights.percent, 60);
});

/** A dark tree whose settings were restored just now, with these slots; `snow` was on last. */
function restoredInTheDark(slots, when) {
  const timetable = { on: true, slots }, off = { id: null, params: {}, last: { id: 'snow', params: {} } };
  const since = new Date(at(when)).toISOString();
  const files = { timetable: { ...timetable, ...untouchedSlot(timetable, at(when)) }, show: { ...off, since, saved: at(when) } };
  return made(files, when);
}
test('restored in the dark, and switched on by hand: that is what is said, and one can go back to the timetable', () => {
  for (const [slots, isDarkAfterwards] of [[[slot('off', '16:00')], true], [day, false]]) {
    const tree = restoredInTheDark(slots, '2026-12-22T17:00');
    assert.deepEqual([tree.id(), tree.by().by_hand], [null, true], 'the slot of now does not switch it on');
    tree.scheduler.switchOn();
    const { by } = tree.scheduler.state();
    assert.deepEqual([tree.id(), by, tree.by().by_hand], ['snow', 'hand', true]);
    tree.pass(HOUR);
    assert.equal(tree.id(), 'snow', 'it stays until the next slot');
    tree.scheduler.follow();
    assert.deepEqual([tree.id() === null, tree.scheduler.state().by, tree.by().by_hand], [isDarkAfterwards, 'timetable', false]);
  }
});

test('restored in the dark at night, from a file of a bright afternoon: whoever switches it on is not dazzled', () => {
  // Nobody has set the brightness since the slot began, so that of the slot holds, as on a tree that is on.
  const night = restoredInTheDark(day, '2026-12-22T23:00');
  assert.equal(night.lights.percent, 30);
  const off = restoredInTheDark([...day.slice(0, 2), slot('off', '22:30')], '2026-12-22T23:00');
  assert.equal(off.lights.percent, 100, 'a slot with lights off says nothing about it');
  off.scheduler.switchOn();
  assert.equal(off.lights.percent, 30);
});

test('what is chosen by hand stays until the next slot, or until they go back', () => {
  const tree = made();
  tree.scheduler.setTimetable({ slots: day });
  tree.scheduler.pick('storm', {});
  tree.pass(HOUR);
  assert.equal(tree.id(), 'storm');
  assert.equal(tree.by().by_hand, true);
  assert.equal(tree.scheduler.state().rotate, false);
  tree.scheduler.follow();
  assert.ok(tree.in('favourites'));
  assert.ok(!tree.by().by_hand);
  assert.ok(tree.scheduler.state().rotate);
  tree.lights.setBrightness(50);
  assert.ok(tree.by().by_hand, 'another brightness, too');
  tree.scheduler.pick('storm', {});
  tree.goTo('2026-12-22T22:31');
  assert.ok(tree.in('g-night'));
  assert.ok(!tree.by().by_hand);
  assert.equal(tree.lights.percent, 30);
  // Another group takes turns by hand.
  tree.scheduler.setRotation(true, 'g-calm');
  tree.pass(HOUR);
  assert.ok(tree.in('g-calm'));
  assert.ok(tree.by().by_hand);
  tree.goTo('2026-12-23T07:01');
  assert.equal(tree.by().by_hand, false);
});

test('who decided what is on', () => {
  const tree = made();
  const by = () => tree.scheduler.state().by;
  tree.scheduler.pick('sea', {});
  assert.equal(by(), 'hand');
  tree.scheduler.setRotation(true, 'favourites');
  assert.equal(by(), 'group');
  tree.scheduler.pick('sea', {});
  assert.equal(by(), 'hand', 'it is none of the group, though that goes on after it');
  tree.scheduler.next();
  assert.equal(by(), 'group');
  tree.scheduler.switchOff();
  assert.equal(by(), 'hand', 'nothing takes turns in the dark');
  tree.scheduler.setTimetable({ slots: day });
  assert.equal(by(), 'timetable');
  tree.scheduler.next();
  assert.equal(by(), 'timetable', 'the next one of its group is still its choice');
  tree.scheduler.setRotation(true, 'g-night');
  assert.equal(by(), 'group');
  tree.scheduler.setTimetable({ slots: [slot('dark', '00:00')] });
  assert.deepEqual([tree.id(), by()], [null, 'timetable']);
});

test('tuning what the timetable shows is not a choice of another', () => {
  const tree = made();
  tree.scheduler.setTimetable({ slots: day });
  tree.scheduler.pick(tree.id(), { seed: 3 });
  assert.equal(tree.by().by_hand, false);
  tree.scheduler.pick(tree.id(), { seed: 3 });
  assert.equal(tree.by().by_hand, true, 'tapping it is');
});

test('switched off by hand, and on again', () => {
  const tree = made();
  tree.scheduler.setTimetable({ slots: day });
  const id = tree.id();
  tree.scheduler.switchOff();
  tree.pass(HOUR);
  assert.equal(tree.id(), null);
  assert.equal(tree.by().by_hand, true);
  tree.scheduler.switchOn();
  // The timetable goes on.
  assert.equal(tree.id(), id);
  assert.equal(tree.by().by_hand, false);
  tree.pass(HOUR);
  assert.ok(tree.in('favourites'));
  tree.scheduler.switchOff();
  tree.goTo('2026-12-22T22:31');
  assert.ok(tree.in('g-night'), 'the next slot switches them on');
});

test('lights off by the timetable, and somebody who wants them on', () => {
  const tree = made({}, '2026-12-22T23:00');
  tree.scheduler.setTimetable({ slots: [slot('dark', '23:30'), slot('show', '08:00', { show: 'aurora' })] });
  assert.equal(tree.id(), 'aurora');
  tree.goTo('2026-12-22T23:31');
  assert.equal(tree.id(), null);
  assert.equal(tree.by().by_hand, false);
  tree.scheduler.switchOn();
  tree.pass(5 * MINUTE);
  assert.equal(tree.id(), 'aurora');
  assert.equal(tree.by().by_hand, true);
  tree.scheduler.follow();
  assert.equal(tree.id(), null);
  tree.goTo('2026-12-23T08:00');
  assert.equal(tree.id(), 'aurora');
});

test('lights off leaves the brightness alone, so nobody is dazzled at night', () => {
  const tree = made({}, '2026-12-22T22:40');
  const bright = [];
  const set = tree.lights.setBrightness;
  tree.lights.setBrightness = (v, s) => {
    bright.push(v);
    set(v, s);
  };
  tree.scheduler.setTimetable({ slots: [...day, slot('off', '23:30', null, { brightness: 100 })] });
  tree.goTo('2026-12-23T03:00');
  assert.equal(tree.id(), null);
  assert.deepEqual(bright, [30]);
  assert.equal(tree.by().by_hand, false);
  tree.scheduler.switchOn();
  assert.equal(tree.in('g-night'), true);
  assert.equal(tree.lights.percent, 30);
});

test('the clock is wrong after a start: everything waits until it is right', () => {
  const first = made({}, '2026-12-22T22:40');
  first.scheduler.setTimetable({ slots: day });
  first.scheduler.pick('snow', {});
  for (const wrong of ['2026-12-22T21:30', '1970-01-01T00:00']) {
    const tree = made(structuredClone(first.files), wrong);
    tree.pass(5 * MINUTE);
    assert.equal(tree.id(), 'snow', wrong);
    assert.equal(tree.by().now, null, wrong);
    // It has nothing to say yet, but does as it is told.
    tree.scheduler.setTimetable({ slot: { ...day[0], brightness: 50 } });
    assert.equal(tree.id(), 'snow');
    tree.time.wall = at('2026-12-23T02:30');
    tree.scheduler.tick();
    // What was chosen by hand is not lost.
    assert.equal(tree.id(), 'snow');
    assert.equal(tree.by().now, 'night');
    assert.equal(tree.by().by_hand, true);
    tree.goTo('2026-12-23T07:01');
    assert.equal(tree.in('g-calm'), true);
    assert.equal(tree.lights.percent, 50);
  }
  // Perhaps it was wrong before, far in the future: it does not wait for ever, but never believes 1970.
  const late = made(structuredClone(first.files), '2026-12-22T17:00');
  late.pass(29 * MINUTE);
  assert.equal(late.id(), 'snow');
  late.pass(2 * MINUTE);
  assert.ok(late.in('favourites'));
  assert.equal(late.by().now, 'evening');
  const old = made(structuredClone(first.files), '1970-01-01T00:00');
  old.pass(3 * HOUR);
  assert.equal(old.id(), 'snow');
});

test('power is back at night: dim from the first moment', () => {
  const first = made();
  first.scheduler.setTimetable({ slots: day });
  const second = made(first.files, '2026-12-23T01:00'); // nothing has ticked yet
  assert.ok(second.in('g-night'));
  assert.equal(second.lights.percent, 30);
  assert.equal(second.lights.glide, 0);
  assert.equal(second.show.forPlayers().fade_s, 0);
});

test('a clock that was ahead does not stop the timetable at the next start', () => {
  const tree = made({}, '2027-06-10T17:00');
  tree.scheduler.setTimetable({ slots: [...day.slice(0, 1), slot('dark', '16:00')] });
  tree.scheduler.switchOn(); // the show has a start in June, too
  tree.time.wall = at('2026-12-22T17:00'); // corrected
  tree.scheduler.tick();
  const again = made(tree.files, '2026-12-22T17:05');
  assert.equal(again.by().now, 'dark');
  assert.equal(again.by().no_time, false);
  // An hour back, in the middle of a slot.
  tree.time.wall = at('2026-12-22T19:00');
  tree.scheduler.tick();
  tree.scheduler.switchOn();
  tree.scheduler.switchOff();
  tree.time.wall -= HOUR;
  tree.scheduler.tick();
  const third = made(tree.files, '2026-12-22T18:05');
  assert.equal(third.by().now, 'dark');
  assert.equal(third.by().no_time, false);
});

test('as long as nobody knows the time, that is said', () => {
  const first = made();
  first.scheduler.setTimetable({ slots: day });
  const tree = made(first.files, '1970-01-01T00:00');
  assert.equal(tree.by().no_time, true);
  assert.equal(tree.by().now, null);
  assert.ok(tree.scheduler.setTimetable({ slot: slot('new', '12:00') }));
  assert.equal(tree.by().slots.length, 4);
  tree.time.wall = at('2026-12-22T17:10');
  assert.equal(tree.by().no_time, false);
  assert.equal(made({}, '1970-01-01T00:00').by().no_time, false, 'without a timetable nobody needs to know');
});

test('the scan pattern after a restart: only while somebody may still be filming', () => {
  const evening = made({}, '2026-12-22T22:00');
  evening.scheduler.setTimetable({ slots: day });
  const before = evening.show.get();
  evening.show.set('scan', {});
  const files = { ...evening.files, 'scans/pattern': { before } };
  const startedAt = when => {
    const f = structuredClone(files);
    const store = {
      read: name => structuredClone(f[name] ?? null),
      write: (name, value) => {
        f[name] = value;
      },
    };
    const show = openCurrentShow(store, find, { wall: () => at(when) });
    endOldPattern(store, show, find, () => at(when));
    show.close();
    return [show.get().id, f];
  };
  assert.equal(startedAt('2026-12-22T22:10')[0], 'scan', 'a short restart');
  for (const when of ['2026-12-22T22:46', '2026-12-23T01:00', '2026-12-22T21:00', '1970-01-01T00:00'])
    assert.equal(startedAt(when)[0], before.id, when);
  // At night the scheduler then goes on with what is due, and nothing bright comes in between.
  const night = made(startedAt('2026-12-23T01:00')[1], '2026-12-23T01:00');
  assert.equal(night.in('g-night'), true);
  assert.equal(night.lights.percent, 30);
});

test('after a scan in the dark, "on" brings what was on before', () => {
  const tree = made();
  tree.show.set('snow');
  tree.scheduler.switchOff();
  tree.show.set('scan', {});
  tree.show.set(null);
  tree.scheduler.switchOn();
  assert.equal(tree.id(), 'snow');
});

test('switched on at night while the timetable has them off: dim, whatever the evening was', () => {
  const slots = [slot('evening', '18:00', { group: 'favourites' }), slot('off', '22:30')];
  for (const [wake, more, percent] of [
    ['2026-12-23T03:00', [], 30],
    ['2026-12-23T03:00', [slot('night', '21:30', { group: 'g-night' }, { brightness: 20 })], 20],
    ['2026-12-23T09:00', [], 100],
  ]) {
    for (const how of ['switchOn', 'pick']) {
      const tree = made({}, '2026-12-22T18:10');
      tree.scheduler.setTimetable({ slots: [...slots, ...more] });
      const { files } = tree;
      files.timetable.begun = { at: at('2026-12-22T22:30'), slot: files.timetable.slots.find(s => s.id === 'off') };
      files.show = { ...files.show, id: null, last: { id: 'snow', params: {} } };
      const woken = made(files, wake);
      woken.scheduler[how]('aurora', {});
      assert.equal(woken.id() !== null, true, `${wake} ${how}`);
      assert.equal(woken.lights.percent, percent, `${wake} ${how}`);
    }
  }
});

test('a group that switches the lights on does it as gently as a switch, and nobody else does', () => {
  const dark = cleanSlots([slot('evening', '16:00', { show: 'aurora' }), slot('dark', '23:00')]);
  const tree = made({ timetable: { slots: dark } }, '2026-12-23T03:00');
  tree.lights.percent = 100;
  tree.scheduler.setRotation(true, 'favourites');
  assert.equal(tree.id(), null, 'the page only says which group it will be');
  tree.scheduler.setRotation(true, 'favourites', undefined, { lightsOn: true });
  assert.ok(tree.in('favourites'));
  assert.equal(tree.lights.percent, 30, 'nobody is dazzled');
  assert.equal(tree.scheduler.state().by, 'group');
  tree.scheduler.switchOff();
  tree.scheduler.setRotation(false, 'favourites', undefined, { lightsOn: true });
  assert.equal(tree.id(), null, 'no group switches nothing on');
  tree.book.saveGroup({ name: 'Empty', shows: [] });
  const { id } = tree.book.groups().find(({ name }) => name === 'Empty');
  tree.scheduler.setRotation(true, id, undefined, { lightsOn: true });
  assert.notEqual(tree.id(), null, 'an empty one: what was on before');
});

test('switched on at night: what somebody set on purpose stays, also over off and on and a restart', () => {
  const evening = [slot('evening', '18:00', { group: 'favourites' }), slot('off', '22:30')];
  const night = () => {
    const tree = made({}, '2026-12-22T18:10');
    tree.scheduler.setTimetable({ slots: evening });
    tree.goTo('2026-12-23T03:00');
    assert.equal(tree.id(), null);
    return tree;
  };
  const one = night();
  one.scheduler.switchOn();
  assert.equal(one.lights.percent, 30);
  one.scheduler.setBrightness(100);
  one.scheduler.switchOff();
  one.scheduler.switchOn();
  assert.equal(one.lights.percent, 100);
  const two = night(); // set while they are off
  two.scheduler.setBrightness(80);
  two.scheduler.switchOn();
  assert.equal(two.lights.percent, 80);
  two.scheduler.switchOff();
  const three = made(two.files, '2026-12-23T03:05');
  three.lights.percent = 80;
  three.scheduler.switchOn();
  assert.equal(three.lights.percent, 80);
  // The next night begins anew.
  three.goTo('2026-12-24T03:00');
  three.scheduler.switchOn();
  assert.equal(three.lights.percent, 30);
});

test('dark since the night: dim until the next slot with lights, and until 8:00 at most', () => {
  const at620 = (dark, wake) => {
    const tree = made({}, '2026-12-22T18:10');
    tree.scheduler.setTimetable({
      slots: [slot('evening', '18:00', { group: 'favourites' }), ...dark.map((start, i) => slot('off' + i, start))],
    });
    tree.goTo(wake);
    tree.scheduler.switchOn();
    return tree.lights.percent;
  };
  assert.equal(at620(['22:30'], '2026-12-23T06:20'), 30);
  assert.equal(at620(['22:30'], '2026-12-23T07:59'), 30);
  assert.equal(at620(['22:30'], '2026-12-23T08:00'), 100);
  assert.equal(at620(['22:30', '06:30'], '2026-12-23T07:00'), 30, 'two dark slots in a row');
  assert.equal(at620(['06:10'], '2026-12-23T07:00'), 100, 'dark only since the morning');
});

test('a slot waits for a profile that is just being measured', () => {
  const mine = flashes =>
    setOwn({
      profiles: [{ id: 'p-new', name: 'New', effect: 'snow', params: {}, ...(flashes !== undefined && { flashes }) }],
    });
  for (const flashes of [false, true]) {
    mine();
    const tree = made();
    tree.lights.allowed = false;
    tree.scheduler.setTimetable({ slots: [slot('x', '00:00', { show: 'p-new' })] });
    tree.pass(MINUTE);
    assert.equal(tree.id(), FIRST);
    mine(flashes);
    tree.pass(MINUTE);
    assert.equal(tree.id(), flashes ? FIRST : 'p-new');
    // Once only: what is chosen or renamed later stays.
    tree.show.set('aurora');
    tree.pass(MINUTE);
    assert.equal(tree.id(), 'aurora');
  }
  setOwn({});
});

test('two people change the timetable at the same time', () => {
  const tree = made();
  tree.scheduler.setTimetable({ slots: day });
  const names = () => tree.by().slots.map(s => `${s.id} ${s.start}`);
  // Both opened their form on the same list.
  assert.ok(tree.scheduler.setTimetable({ slot: slot('noon', '12:00', { show: 'snow' }) }));
  assert.ok(tree.scheduler.setTimetable({ slot: { ...day.find(s => s.id === 'morning'), start: '08:00' } }));
  assert.deepEqual(names(), ['morning 08:00', 'noon 12:00', 'evening 16:00', 'night 22:30']);
  assert.ok(tree.scheduler.setTimetable({ remove: 'noon' }));
  const { id, ...fresh } = slot('', '13:00');
  assert.ok(tree.scheduler.setTimetable({ slot: fresh }));
  assert.deepEqual(
    names().map(n => n.slice(-5)),
    ['08:00', '13:00', '16:00', '22:30'],
  );
  assert.equal(tree.scheduler.setTimetable({ slot: null }), false);
  assert.equal(tree.by().slots.length, 4);
});

test('whether somebody else was faster: by how the slot was when it was opened', () => {
  const [morning, evening] = day;
  const changed = { ...morning, start: '06:00' };
  assert.equal(meanwhile(day, morning, changed), null, 'nobody was');
  assert.equal(meanwhile(day, { ...morning, junk: 1 }, changed), null, 'what is not of a slot does not count');
  assert.deepEqual(meanwhile([changed, evening], morning, { ...morning, brightness: 5 }), { now: changed });
  assert.deepEqual(meanwhile([evening], morning, changed), { now: null });
  assert.deepEqual(meanwhile([changed, evening], morning, undefined), { now: changed }, 'to remove it');
  // Already as they want it: two pressed the same, or the first answer was lost on its way.
  assert.equal(meanwhile([changed, evening], morning, changed), null);
  assert.equal(meanwhile([evening], morning, undefined), null);
});

test('a restart in the middle of a slot goes on, also with what was chosen by hand', () => {
  const first = made();
  first.scheduler.setTimetable({ slots: day });
  const id = first.id();
  const second = made(first.files, '2026-12-22T18:00');
  second.scheduler.tick();
  assert.equal(second.id(), id);
  assert.equal(second.by().by_hand, false);
  second.scheduler.pick('storm', {});
  const third = made(first.files, '2026-12-22T19:00');
  third.pass(MINUTE);
  assert.equal(third.id(), 'storm');
  assert.equal(third.by().by_hand, true);
  // Switched off over the change of slots: what is due now is put on.
  const fourth = made(first.files, '2026-12-23T01:00');
  fourth.scheduler.tick();
  assert.ok(fourth.in('g-night'));
  assert.ok(!fourth.by().by_hand);
});

test('the clock is corrected', () => {
  const tree = made({}, '2026-12-22T22:29:50');
  tree.scheduler.setTimetable({ slots: day });
  tree.pass(20e3);
  assert.equal(tree.by().now, 'night');
  tree.scheduler.pick('storm', {});
  tree.time.wall -= MINUTE; // back over the start
  tree.pass(30e3);
  assert.equal(tree.id(), 'storm');
  tree.time.wall -= 12 * HOUR; // it was completely wrong
  tree.scheduler.tick();
  assert.ok(tree.in('g-calm'));
  tree.time.wall += 12 * HOUR + MINUTE;
  tree.scheduler.tick();
  assert.ok(tree.in('g-night'));
});

test('an empty group, a missing one or a show that is gone: something stays on', () => {
  const tree = made();
  tree.book.saveGroup({ id: 'favourites', shows: [] });
  tree.scheduler.setTimetable({
    slots: [
      slot('a', '16:00', { group: 'favourites' }),
      slot('b', '18:00', { group: 'g-gone' }),
      slot('c', '19:00'),
      slot('d', '20:00', { show: 'p-gone' }, { brightness: 70 }),
    ],
  });
  assert.equal(tree.id(), FIRST);
  tree.goTo('2026-12-22T18:30');
  assert.equal(tree.id(), FIRST);
  tree.goTo('2026-12-22T19:01');
  assert.equal(tree.id(), null);
  tree.goTo('2026-12-22T20:01');
  assert.equal(tree.id(), FIRST);
  assert.equal(tree.lights.percent, 70);
});

test('a changed timetable counts at once, and none leaves everything as it is', () => {
  const tree = made();
  tree.scheduler.setTimetable({ slots: day });
  tree.scheduler.setTimetable({
    slots: day.map(s => (s.id === 'evening' ? { ...s, play: { show: 'snow' }, brightness: 80 } : s)),
  });
  assert.equal(tree.id(), 'snow');
  assert.equal(tree.lights.percent, 80);
  tree.scheduler.setTimetable({
    slots: [...day.filter(s => s.id !== 'evening'), slot('evening', '16:00', { show: 'snow' }, { brightness: 80 })],
  });
  tree.scheduler.setTimetable({ on: false });
  assert.equal(tree.id(), 'snow');
  assert.equal(tree.by().now, null);
  assert.equal(tree.by().by_hand, false);
  tree.goTo('2026-12-23T12:00');
  assert.equal(tree.id(), 'snow');
  tree.scheduler.setTimetable({ on: true });
  assert.ok(tree.in('g-calm'));
  assert.equal(tree.scheduler.setTimetable({ slots: [{}] }), false);
});

test('while somebody films the measuring pattern nothing comes between', () => {
  const tree = made({}, '2026-12-22T22:20');
  tree.scheduler.setTimetable({ slots: day });
  tree.show.set('scan');
  tree.goTo('2026-12-22T23:15');
  assert.equal(tree.id(), 'scan');
  tree.pass(10 * MINUTE);
  assert.notEqual(tree.id(), 'scan', 'forgotten');
});

test('nothing that flashes comes by itself when it is not wanted', () => {
  const tree = made();
  tree.lights.allowed = false;
  tree.scheduler.setRotation(true, 'g-party');
  const seen = new Set();
  tree.show.onChange(() => seen.add(tree.id()));
  tree.pass(2 * HOUR);
  for (const id of seen) assert.ok(!find(id).flashes, id);
  tree.scheduler.setTimetable({ slots: [slot('x', '00:00', { show: 'disco' })] });
  assert.notEqual(tree.id(), 'disco');
  // Not measured yet: it does not come by itself, but nobody takes it off either.
  setOwn({ profiles: [{ id: 'p-new', name: 'New', effect: 'disco', params: {} }] });
  tree.show.set('p-new');
  tree.scheduler.tick();
  assert.equal(tree.id(), 'p-new');
  setOwn({ profiles: [{ id: 'p-new', name: 'New', effect: 'disco', params: {}, flashes: true }] });
  tree.scheduler.tick();
  assert.notEqual(tree.id(), 'p-new');
  assert.equal(tree.scheduler.state().stopped, 'p-new', 'and it is said');
  tree.lights.allowed = true;
  assert.equal(tree.scheduler.state().stopped, null, 'but no longer than the rule is on');
  tree.lights.allowed = false;
  tree.scheduler.pick('snow', {});
  tree.scheduler.another();
  // What is gone did not flash.
  assert.equal(tree.id() !== 'snow', true);
  assert.equal(tree.scheduler.state().stopped, null);
  setOwn({});
  tree.lights.allowed = true;
  tree.scheduler.pick('disco', {});
  tree.lights.allowed = false;
  tree.scheduler.tick();
  assert.notEqual(tree.id(), 'disco');
});
