/* What holds for every show, and is kept: the brightness, whether anything may flash. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import { openBrightness, openFlashingRule, openFrameRate } from '../server/playback/brightness-flashing-frame-rate.js';
import { openScheduler } from '../server/playback/scheduler.js';
import { endOldPattern } from '../server/scan/scan-pattern.js';
import { openCurrentShow } from '../server/playback/current-show.js';
import { NotSaved, openStore } from '../server/storage/store.js';
import { openBook } from '../effects/engine/catalogue/book.js';
import { find, isMeasuring, shows } from '../effects/engine/catalogue/catalogue.js';

const folders = [];
function fresh() {
  folders.push(fs.mkdtempSync(path.join(os.tmpdir(), 'tree-brightness-')));
  return folders.at(-1);
}
after(() => folders.forEach(folder => fs.rmSync(folder, { recursive: true, force: true })));

test('settings nobody can read never let anything flash, and stay as they are', () => {
  const folder = fresh();
  assert.equal(openFlashingRule(openStore(folder)).allowed(), true, 'a first start');
  openStore(folder).write('settings', { flashing: false, password: 'x' });
  assert.equal(openFlashingRule(openStore(folder)).allowed(), false);
  const files = ['settings.json', 'settings.json.bak'].map(name => path.join(folder, name));
  for (const file of files) fs.writeFileSync(file, '{"flashing": fal');
  assert.equal(openFlashingRule(openStore(folder)).allowed(), false, 'damaged');
  assert.deepEqual(fs.readdirSync(folder).sort(), ['settings.json', 'settings.json.bak']);
  for (const file of files) assert.equal(fs.readFileSync(file, 'utf8'), '{"flashing": fal');
});

const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7];
const EVENING = { id: 'evening', days: EVERY_DAY, start: '16:00', play: { show: 'snow' }, every_min: 0, brightness: 100 };
const NIGHT = { ...EVENING, id: 'night', start: '22:00', brightness: 20 };
const OFF = { ...EVENING, id: 'off', start: '22:00', play: null };
const at = time => new Date(`2026-12-22T${time}`).getTime();
const opened = [];
after(() => opened.forEach(part => part.close()));
/** What decides about one tree, at this time of the clock. */
function treeOn(folder, time) {
  const clock = { wall: at(time) };
  const store = openStore(folder);
  const book = openBook({ groups: store.read('favourites'), profiles: [] }, { find, shows, save: () => {} });
  const show = openCurrentShow(store, find, { wall: () => clock.wall });
  const lights = openBrightness(store, { file: 'settings', mayFlash: () => true });
  endOldPattern(store, show, find, () => clock.wall);
  const scheduler = openScheduler({ store, show, book, lights, find, isMeasuring, wall: () => clock.wall });
  opened.push(scheduler, show, lights);
  return { store, clock, show, lights, scheduler };
}
/** The power goes just now: the folder as it is on the disk. */
function cut(folder) {
  const left = fresh();
  fs.cpSync(folder, left, { recursive: true });
  return left;
}

/** Nothing can be written over a folder, just as on a full disk. */
const blocked = (folder, name) => path.join(folder, `${name}.json${name === 'settings' ? '.bak' : ''}.tmp`);
const block = (folder, name) => fs.mkdirSync(blocked(folder, name), { recursive: true });
const unblock = (folder, name) => fs.rmdirSync(blocked(folder, name));

test('a power cut just after a slot began: its brightness holds, and nobody has set it by hand', () => {
  const folder = fresh();
  const tree = treeOn(folder, '21:59');
  tree.scheduler.setTimetable({ slots: [EVENING, NIGHT] });
  tree.clock.wall = at('22:00');
  const written = [];
  const { write } = tree.store;
  tree.store.write = (name, value) => {
    written.push(name);
    write(name, value);
  };
  tree.scheduler.tick();
  assert.equal(tree.store.read('settings').brightness, 20, 'kept at once');
  assert.deepEqual(written.slice(0, 2), ['settings', 'timetable'], 'and before the slot is noted');
  const woken = treeOn(cut(folder), '22:05');
  assert.equal(woken.lights.brightness(), 20);
  assert.equal(woken.scheduler.state().timetable.by_hand, false);
});

test('a power cut between the two files, or a disk that was full: the slot counts', () => {
  const folder = fresh();
  treeOn(folder, '22:30').scheduler.setTimetable({ slots: [EVENING, NIGHT] });
  const left = cut(folder);
  fs.writeFileSync(path.join(left, 'settings.json'), '{ "brightness": 100 }');
  assert.equal(treeOn(left, '22:35').lights.brightness(), 20);
  // What somebody set since the slot began is theirs, also after a restart.
  const tree = treeOn(folder, '22:35');
  tree.scheduler.setBrightness(60);
  tree.lights.close();
  const woken = treeOn(cut(folder), '22:40');
  assert.equal(woken.lights.brightness(), 60);
  assert.equal(woken.scheduler.state().timetable.by_hand, true);
});

/** The evening has gone by, and the slot of 22:00 began while these files could not be written. */
function nightBegan(slot, ...held) {
  const folder = fresh();
  openStore(folder).write('favourites', { groups: [{ id: 'favourites', shows: ['snow'] }, { id: 'calm', shows: ['candles', 'aurora'] }] });
  const tree = treeOn(folder, '18:00');
  tree.scheduler.setTimetable({ slots: [EVENING, slot] });
  assert.equal(tree.show.get().id, 'snow');
  for (const name of held) block(folder, name);
  tree.clock.wall = at('22:00');
  tree.scheduler.tick();
  /** The power goes, and the lights are on again a little later. */
  const restart = time => {
    const left = cut(folder);
    for (const name of held) fs.rmSync(blocked(left, name), { recursive: true, force: true });
    return treeOn(left, time);
  };
  return { ...tree, folder, restart };
}
const NIGHTS = [
  ['lights off', OFF, [null]],
  ['a show', { ...NIGHT, play: { show: 'candles' } }, ['candles']],
  ['a group', { ...NIGHT, play: { group: 'calm' } }, ['candles', 'aurora']],
  ['a group that takes turns', { ...NIGHT, play: { group: 'calm' }, every_min: 20 }, ['candles', 'aurora']],
];

test('the slot of the night holds after a restart, whichever of the two files could not be saved', () => {
  for (const [what, slot, expected] of NIGHTS) {
    for (const held of [[], ['show'], ['timetable'], ['show', 'timetable']]) {
      const { show, scheduler } = nightBegan(slot, ...held).restart('23:30');
      assert.ok(expected.includes(show.get().id), `${what}, not saved: ${held}: ${show.get().id}`);
      assert.equal(scheduler.state().timetable.by_hand, false, `${what}, not saved: ${held}`);
    }
  }
});

test('the files of an older version do not say when they were written: the slot holds all the same', () => {
  const night = nightBegan(OFF, 'show');
  const { begun, ...timetable } = night.store.read('timetable');
  night.store.write('timetable', { ...timetable, begun: { at: begun.at, slot: begun.slot } });
  const { saved, ...shown } = night.store.read('show');
  assert.ok(saved < begun.since);
  fs.writeFileSync(path.join(night.folder, 'show.json'), JSON.stringify(shown));
  assert.equal(night.restart('23:30').show.get().id, null);
});

test('what somebody chose in the middle of a slot is still on after a restart', () => {
  for (const [what, slot] of NIGHTS) {
    // Also if only the show got to the disk, and not that somebody chose it.
    for (const held of [[], ['timetable']]) {
      const night = nightBegan(slot);
      for (const name of held) block(night.folder, name);
      night.clock.wall = at('22:30');
      night.scheduler.pick('storm', {});
      assert.equal(night.restart('23:30').show.get().id, 'storm', `${what}, not saved: ${held}`);
    }
  }
});

test('lights that somebody switched stay so after a restart, and it is known that it was by hand', () => {
  for (const [what, slot] of NIGHTS) {
    for (const held of [[], ['timetable']]) {
      const night = nightBegan(slot), message = `${what}, not saved: ${held}`;
      for (const name of held) block(night.folder, name);
      night.clock.wall = at('22:30');
      if (slot.play) night.scheduler.switchOff();
      else night.scheduler.switchOn();
      const woken = night.restart('23:30');
      assert.equal(woken.show.get().id === null, !!slot.play, message);
      assert.equal(woken.scheduler.state().timetable.by_hand, true, message);
      // On again: the group goes on, as if nothing had happened.
      woken.scheduler.switchOn();
      assert.equal(woken.scheduler.state().rotate, what === 'a group that takes turns', message);
    }
  }
});

test('what plays gets another name or other settings in the middle of a slot, and keeps them after a restart', () => {
  const folder = fresh(), tree = treeOn(folder, '18:00');
  tree.scheduler.pick('snow', {});
  tree.clock.wall = at('18:10');
  // The slot finds its show on already, so nothing is written then.
  tree.scheduler.setTimetable({ slots: [EVENING] });
  tree.clock.wall = at('18:20');
  tree.show.rename('aurora');
  assert.equal(treeOn(cut(folder), '18:30').show.get().id, 'aurora');
});

test('a scan that ends with the restart does not make the evening go on through the night', () => {
  const night = nightBegan(OFF, 'show');
  // The pattern was put on in the evening, when the snow was on.
  const store = openStore(night.folder);
  unblock(night.folder, 'show');
  store.write('show', { id: 'scan', params: {}, since: new Date(at('20:30')).toISOString(), saved: at('20:30') });
  store.write('scans/pattern', { before: { id: 'snow', params: {} } });
  assert.equal(night.restart('23:30').show.get().id, null);
});

test('switched on at night while the timetable has them off: dim, also if the power goes right then', () => {
  const folder = fresh();
  treeOn(folder, '18:00').scheduler.setTimetable({ slots: [EVENING, OFF] });
  const tree = treeOn(folder, '23:00');
  tree.scheduler.switchOn();
  assert.equal(tree.lights.brightness(), 30);
  assert.equal(treeOn(cut(folder), '23:05').lights.brightness(), 30);
});

test('what cannot be kept is an error, and nothing has changed but what is darker or calmer', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const folder = fresh();
  const tree = treeOn(folder, '18:00');
  const flashing = openFlashingRule(tree.store);
  const rate = openFrameRate(tree.store);
  tree.scheduler.setTimetable({ slots: [EVENING] });
  for (const name of ['settings', 'timetable']) block(folder, name);
  assert.throws(() => flashing.allow(false), NotSaved);
  assert.equal(flashing.allowed(), false, 'never is never, also on a full disk');
  assert.throws(() => flashing.allow(true), NotSaved);
  assert.equal(flashing.allowed(), false);
  assert.throws(() => rate.set(10), NotSaved);
  assert.equal(rate.fps(), 30);
  const before = JSON.stringify(tree.scheduler.state());
  for (const change of [{ slot: NIGHT }, { remove: 'evening' }, { on: false }, { slots: [] }])
    assert.throws(() => tree.scheduler.setTimetable(change), NotSaved, JSON.stringify(change));
  assert.equal(JSON.stringify(tree.scheduler.state()), before);
  // The brightness is in one file, and that it is somebody's in another one: both or none.
  for (const [name, other] of [['settings', 'timetable'], ['timetable', 'settings']]) {
    unblock(folder, other);
    const [dark, darker] = name === 'settings' ? [60, 50] : [40, 30];
    assert.throws(() => tree.scheduler.setBrightness(darker), NotSaved, name);
    assert.equal(tree.lights.brightness(), darker, 'one can dim the tree');
    assert.throws(() => tree.scheduler.setBrightness(dark), NotSaved, name);
    assert.equal(tree.lights.brightness(), darker, 'but not make it brighter');
    assert.equal(treeOn(cut(folder), '18:05').scheduler.state().timetable.by_hand, false);
    block(folder, other);
  }
  for (const name of ['settings', 'timetable']) unblock(folder, name);
  t.mock.timers.tick(1000);
  tree.scheduler.setBrightness(45);
  assert.equal(treeOn(cut(folder), '18:10').lights.brightness(), 45);
});

test('a brightness that could not be saved is said, and tried again until it is', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const said = t.mock.method(console, 'log', () => {});
  const linesAbout = text => said.mock.calls.filter(call => call.arguments.join(' ').includes(text)).length;
  const folder = fresh();
  const lights = openBrightness(openStore(folder), { file: 'settings', mayFlash: () => true });
  const kept = () => openStore(folder).read('settings').brightness;
  lights.setBrightness(75);
  block(folder, 'settings');
  // Both were answered with 200, the second one before anybody could know.
  lights.setBrightness(20);
  assert.equal(lights.isUnsaved(), false);
  t.mock.timers.tick(1000);
  assert.deepEqual([lights.brightness(), kept(), lights.isUnsaved()], [20, 75, true]);
  for (let i = 0; i < 20; i++) t.mock.timers.tick(60e3);
  assert.equal(linesAbout('settings.json'), 1, 'the log is not filled');
  unblock(folder, 'settings');
  t.mock.timers.tick(60e3);
  assert.deepEqual([lights.brightness(), kept(), lights.isUnsaved()], [20, 20, false]);
  // What is not kept does not stay if it is brighter. That is said, too, until something can be saved again.
  t.mock.timers.tick(1000);
  lights.setBrightness(30);
  block(folder, 'settings');
  lights.setBrightness(90);
  t.mock.timers.tick(1000);
  assert.deepEqual([lights.brightness(), lights.isUnsaved()], [30, true]);
  assert.throws(() => lights.setBrightness(10), NotSaved);
  lights.setBrightness(30);
  assert.equal(lights.isUnsaved(), false, 'back at the one that is on the disk');
  assert.throws(() => lights.setBrightness(10), NotSaved);
  assert.equal(lights.isUnsaved(), true, 'darker holds, and is not saved');
  unblock(folder, 'settings');
  lights.setBrightness(40);
  assert.deepEqual([kept(), lights.isUnsaved()], [40, false], 'gone as soon as a save works');
});

test('what the tree shows and what the timetable notes are saved as soon as that is possible again', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const night = nightBegan(OFF, 'show', 'timetable');
  assert.equal(night.show.isUnsaved(), true);
  assert.equal(night.store.read('show').id, 'snow');
  for (const name of ['show', 'timetable']) unblock(night.folder, name);
  t.mock.timers.tick(60e3);
  assert.equal(night.show.isUnsaved(), false);
  assert.equal(night.store.read('show').id, null);
  assert.equal(night.store.read('timetable').begun.slot.id, 'off');
  // The settings somebody is just changing are saved a second later, when nobody waits for the answer any more.
  night.scheduler.pick('snow', {});
  block(night.folder, 'show');
  night.scheduler.pick('snow', { speed: 2 });
  assert.equal(night.show.isUnsaved(), false);
  t.mock.timers.tick(1000);
  assert.equal(night.show.isUnsaved(), true);
  // The end is the last try.
  unblock(night.folder, 'show');
  night.show.close();
  assert.deepEqual(openStore(night.folder).read('show').params, { speed: 2 });
});

test('a slot begins also on a full disk', () => {
  const folder = fresh();
  const tree = treeOn(folder, '21:59');
  tree.scheduler.setTimetable({ slots: [EVENING, NIGHT] });
  for (const name of ['settings', 'timetable', 'show']) block(folder, name);
  tree.clock.wall = at('22:00');
  tree.scheduler.tick();
  assert.equal(tree.lights.brightness(), 20);
  assert.equal(tree.scheduler.state().timetable.now, 'night');
});

test('of a dragged slider the first and the last are kept, and of what cannot be kept only a darker one stays', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const folder = fresh();
  const store = openStore(folder);
  const lights = openBrightness(store, { file: 'settings', mayFlash: () => true });
  const written = t.mock.method(store, 'write');
  const kept = () => store.read('settings').brightness;
  for (let percent = 95; percent >= 50; percent -= 5) lights.setBrightness(percent);
  assert.equal(kept(), 95, 'at once, so that an error is told');
  t.mock.timers.tick(1000);
  assert.deepEqual([kept(), written.mock.callCount()], [50, 2]);
  lights.setBrightness(45);
  block(folder, 'settings');
  t.mock.timers.tick(1000);
  assert.equal(lights.brightness(), 45, 'the disk was full meanwhile, but darker holds');
  assert.throws(() => lights.setBrightness(30), NotSaved);
  assert.equal(lights.brightness(), 30);
  assert.throws(() => lights.setBrightness(30), NotSaved, 'it is still not kept');
  assert.throws(() => lights.setBrightness(80), NotSaved);
  assert.equal(lights.brightness(), 30);
  // What the program sets holds all the same.
  lights.setAtOnce(20, 0);
  t.mock.timers.tick(1000);
  assert.equal(lights.brightness(), 20);
});
