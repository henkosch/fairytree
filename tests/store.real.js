/* The settings, when the program is killed in the middle of saving them. */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { openStore } from '../server/storage/store.js';
import { pause } from './help/wait.js';

test('killed while saving, every time: the settings are whole', async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-store-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const size = 200000;
  const program = `import { openStore } from ${JSON.stringify(pathToFileURL(path.resolve('server/storage/store.js')).href)};
    const store = openStore(process.argv[1]);
    for (let i = 0; ; i++) { store.write('strings', [{ i, big: 'x'.repeat(${size}) }]); if (i === 1) console.log('writing'); }`;
  for (let k = 0; k < 5; k++) {
    const child = spawn(process.execPath, ['--input-type=module', '-e', program, folder]);
    await new Promise(r => child.stdout.once('data', r));
    await pause(7 * k);
    child.kill('SIGKILL');
    await new Promise(r => child.once('exit', r));
    const text = fs.readFileSync(path.join(folder, 'strings.json'), 'utf8');
    assert.equal(JSON.parse(text)[0].big.length, size);
    assert.equal(openStore(folder).read('strings')[0].big.length, size);
  }
});

test('a layout that another program holds for three seconds: saved, read, and in its place later', {
  skip: process.platform !== 'win32' && 'only Windows refuses to replace a file that is being read',
}, async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-store-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const layout = strings => ({ strings: Array.from({ length: strings }, (_, i) => ({ points: [[i, 0, 0]] })) });
  const store = openStore(folder);
  store.writeAll([store.asChange('strings', [{ id: 'a' }]), store.asChange('layout', layout(1))]);
  const file = path.join(folder, 'layout.json');
  const reading = `$file = [IO.File]::Open('${file}', 'Open', 'Read', 'ReadWrite'); 'held'; Start-Sleep 3; $file.Close()`;
  const reader = spawn('powershell.exe', ['-NoProfile', '-Command', reading]);
  await new Promise(resolve => reader.stdout.once('data', resolve));
  const ended = new Promise(resolve => reader.once('exit', resolve));
  store.writeAll([store.asChange('strings', [{ id: 'a' }, { id: 'b' }]), store.asChange('layout', layout(2))]);
  assert.ok(fs.existsSync(file + '.next'), 'it was really held');
  assert.deepEqual(store.read('layout'), layout(2));
  assert.deepEqual(openStore(folder).read('layout'), layout(2), 'after a restart, too');
  await ended;
  assert.deepEqual(store.read('layout'), layout(2));
  assert.deepEqual(fs.readdirSync(folder).sort(), ['layout.json', 'layout.json.bak', 'strings.json', 'strings.json.bak']);
});

/** Runs first in the tool: hashing takes a second there, and it says when it begins. */
const SLOW_HASHING = `
  import crypto from 'node:crypto';
  import { syncBuiltinESMExports } from 'node:module';
  const { scrypt } = crypto;
  crypto.scrypt = (...given) => {
    console.error('hashing');
    setTimeout(() => scrypt(...given), 1000);
  };
  syncBuiltinESMExports();`;

test('what the server saves while the tool sets a password is not lost', async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-store-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const store = openStore(folder);
  store.write('settings', { fps: 30 });
  // The server is writing just now.
  fs.writeFileSync(path.join(folder, 'settings.json.tmp'), 'half');
  const tool = path.join(import.meta.dirname, '..', 'tools', 'password.js');
  const first = 'data:text/javascript,' + encodeURIComponent(SLOW_HASHING);
  const child = spawn(process.execPath, ['--import', first, tool, '--data', folder]);
  const ended = new Promise(resolve => child.once('exit', resolve));
  child.stdin.end('long enough\n');
  await new Promise(resolve => child.stderr.on('data', said => String(said).includes('hashing') && resolve()));
  assert.equal(fs.readFileSync(path.join(folder, 'settings.json.tmp'), 'utf8'), 'half');
  store.write('settings', { fps: 10, flashing: false });
  assert.equal(await ended, 0);
  const { password, ...others } = store.read('settings');
  assert.deepEqual([typeof password.hash, others], ['string', { fps: 10, flashing: false }]);
  assert.deepEqual(fs.readdirSync(folder).filter(name => name.endsWith('.tmp')), []);
});

test('damaged settings start afresh with the tool, and what was forbidden is not allowed by that', t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-store-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  for (const name of ['settings.json', 'settings.json.bak']) fs.writeFileSync(path.join(folder, name), '{"flashing": fal');
  const tool = path.join(import.meta.dirname, '..', 'tools', 'password.js');
  assert.equal(spawnSync(process.execPath, [tool, '--remove', '--data', folder]).status, 0);
  assert.deepEqual(openStore(folder).read('settings'), { flashing: false });
});
