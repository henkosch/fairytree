/* The settings, when the program is killed in the middle of saving them. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { openStore } from '../server/store.js';
import { pause } from './help/wait.js';

test('killed while saving, every time: the settings are whole', async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-store-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const size = 200000;
  const program = `import { openStore } from ${JSON.stringify(pathToFileURL(path.resolve('server/store.js')).href)};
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
