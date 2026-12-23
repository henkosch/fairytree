/* What holds for every show, and is kept: the brightness, whether anything may flash. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import { openBrightness, openFlashingRule } from '../server/brightness.js';
import { openProgram } from '../server/program.js';
import { openShow } from '../server/show.js';
import { openStore } from '../server/store.js';
import { openBook } from '../web/shared/book.js';
import { find, isMeasuring, shows } from '../web/shared/catalogue.js';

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
  // Its owner starts afresh. What was forbidden is not allowed by that.
  const tool = path.join(import.meta.dirname, '..', 'tools', 'password.js');
  assert.equal(spawnSync(process.execPath, [tool, '--remove', '--data', folder]).status, 0);
  assert.deepEqual(openStore(folder).read('settings'), { flashing: false });
  assert.equal(openFlashingRule(openStore(folder)).allowed(), false);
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
  const show = openShow(store, find, { wall: () => clock.wall });
  const lights = openBrightness(store, { file: 'settings', mayFlash: () => true });
  const program = openProgram({ store, show, book, lights, find, isMeasuring, wall: () => clock.wall });
  opened.push(program, show, lights);
  return { store, clock, lights, program };
}
/** The power goes just now: the folder as it is on the disk. */
function cut(folder) {
  const left = fresh();
  fs.cpSync(folder, left, { recursive: true });
  return left;
}

test('a power cut just after a slot began: its brightness holds, and nobody has set it by hand', () => {
  const folder = fresh();
  const tree = treeOn(folder, '21:59');
  tree.program.setTimetable({ slots: [EVENING, NIGHT] });
  tree.clock.wall = at('22:00');
  const written = [];
  const { write } = tree.store;
  tree.store.write = (name, value) => {
    written.push(name);
    write(name, value);
  };
  tree.program.tick();
  assert.equal(tree.store.read('settings').brightness, 20, 'kept at once');
  assert.deepEqual(written.slice(0, 2), ['settings', 'timetable'], 'and before the slot is noted');
  const woken = treeOn(cut(folder), '22:05');
  assert.equal(woken.lights.brightness(), 20);
  assert.equal(woken.program.state().timetable.by_hand, false);
});

test('a power cut between the two files, or a disk that was full: the slot counts', () => {
  const folder = fresh();
  treeOn(folder, '22:30').program.setTimetable({ slots: [EVENING, NIGHT] });
  const left = cut(folder);
  fs.writeFileSync(path.join(left, 'settings.json'), '{ "brightness": 100 }');
  assert.equal(treeOn(left, '22:35').lights.brightness(), 20);
  // What somebody set since the slot began is theirs, also after a restart.
  const tree = treeOn(folder, '22:35');
  tree.program.setBrightness(60);
  tree.lights.close();
  const woken = treeOn(cut(folder), '22:40');
  assert.equal(woken.lights.brightness(), 60);
  assert.equal(woken.program.state().timetable.by_hand, true);
});

test('switched on at night while the timetable has them off: dim, also if the power goes right then', () => {
  const folder = fresh();
  treeOn(folder, '18:00').program.setTimetable({ slots: [EVENING, OFF] });
  const tree = treeOn(folder, '23:00');
  tree.program.switchOn();
  assert.equal(tree.lights.brightness(), 30);
  assert.equal(treeOn(cut(folder), '23:05').lights.brightness(), 30);
});
