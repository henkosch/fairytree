/* The packages the server needs: what the program says without them, and that there are no more of them than we know of. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.join(import.meta.dirname, '..');
const read = file => JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'));

test('without its packages, or with those of another version, it says in one sentence what to do', t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-packages-')), log = path.join(folder, 'log.txt');
  t.after(() => fs.rmSync(folder, { recursive: true, force: true, maxRetries: 10 }));
  for (const file of ['server.js', 'package.json', 'package-lock.json', 'server', 'shared']) fs.cpSync(path.join(ROOT, file), path.join(folder, file), { recursive: true });
  const start = () => spawnSync(process.execPath, [path.join(folder, 'server.js'), '--port', '0', '--log', log], { encoding: 'utf8' });
  const isTold = ({ status, stdout, stderr }) => {
    assert.equal(status, 1);
    assert.match(stdout, /^[^\n]*run "npm ci --omit=dev --ignore-scripts" in the folder of server\.js, then start again\r?\n$/);
    assert.equal(stderr, '');
  };
  isTold(start());
  // As npm notes it, but one of them is an older one.
  const { packages } = read('package-lock.json');
  packages['node_modules/fastify'].version = '5.0.0';
  fs.mkdirSync(path.join(folder, 'node_modules'));
  fs.writeFileSync(path.join(folder, 'node_modules', '.package-lock.json'), JSON.stringify({ packages }));
  isTold(start());
  assert.equal(fs.readFileSync(log, 'utf8').match(/npm ci/g).length, 2, 'the log of a service has it, too');
});

test('they have exact versions, checksums and free licences, and none wants to run something', () => {
  const { dependencies, devDependencies = {} } = read('package.json'), { packages } = read('package-lock.json');
  for (const [name, version] of Object.entries({ ...dependencies, ...devDependencies })) assert.match(version, /^\d+\.\d+\.\d+$/, name);
  assert.deepEqual(packages[''].dependencies, dependencies);
  for (const [name, { resolved, integrity, license, hasInstallScript }] of Object.entries(packages)) {
    if (!name) continue;
    assert.match(resolved, /^https:\/\/registry\.npmjs\.org\//, name);
    assert.match(integrity, /^sha512-/, name);
    assert.ok(['MIT', 'ISC', 'BSD-3-Clause'].includes(license), `${name}: ${license}`);
    assert.ok(!hasInstallScript, `${name} has a script for installing`);
  }
});
