/* What holds for every show, and is kept: the brightness, whether anything may flash. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import { openFlashingRule } from '../server/brightness.js';
import { openStore } from '../server/store.js';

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
