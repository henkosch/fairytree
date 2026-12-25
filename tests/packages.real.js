/* The packages the server needs: what the program does without them, that they are only exchanged for whole ones, and that
 * there are no more of them than we know of. Npm is a pretended one here, for the tests need no internet. */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { USED } from '../server/packages.js';
import { eventually, pause } from './help/wait.js';

const ROOT = path.join(import.meta.dirname, '..'), WINDOWS = process.platform === 'win32';
const read = file => JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'));

/** A copy of the program, as far as it is needed to look for its packages; and an npm that does what NPM_DOES says. */
function copyOfIt(t, { isWhole = true } = {}) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-packages-')), at = (...names) => path.join(folder, ...names);
  t.after(() => fs.rmSync(folder, { recursive: true, force: true, maxRetries: 10 }));
  const files = ['server.js', 'package.json', 'package-lock.json', 'server', 'shared', ...(isWhole ? ['node_modules'] : [])];
  for (const file of files) fs.cpSync(path.join(ROOT, file), at('program', file), { recursive: true });
  fs.mkdirSync(at('bin'));
  fs.writeFileSync(at('bin', 'npm.mjs'), `
    import fs from 'node:fs';
    const what = process.env.NPM_DOES;
    if (what === 'bring') fs.cpSync(${JSON.stringify(path.join(ROOT, 'node_modules'))}, 'node_modules', { recursive: true });
    else if (what === 'half') fs.mkdirSync('node_modules/fastify', { recursive: true });
    else {
      console.error('npm error code ' + what + '\\nnpm error more about it');
      process.exit(1);
    }`);
  fs.writeFileSync(at('bin', 'npm.cmd'), `@"${process.execPath}" "%~dp0npm.mjs"\r\n`);
  fs.writeFileSync(at('bin', 'npm'), `#!/bin/sh\nexec "${process.execPath}" "${at('bin', 'npm.mjs')}"\n`, { mode: 0o755 });
  const { PATH, Path, ...others } = process.env;
  const how = does => ({
    cwd: at('program'), encoding: 'utf8',
    env: { ...others, NPM_DOES: does, PATH: [at('bin'), PATH ?? Path].join(path.delimiter) },
  });
  return {
    at: (...names) => at('program', ...names),
    start: (...args) => spawnSync(process.execPath, ['server.js', '--port', '0', ...args], how('')),
    begin: (does, args) => spawn(process.execPath, args, how(does)),
    /** What getPackages() says. */
    fetch(does) {
      const call = `import('./server/packages.js').then(m => m.getPackages()).then(why => console.log(why))`;
      return spawnSync(process.execPath, ['-e', call], how(does)).stdout.trim();
    },
    version: () => JSON.parse(fs.readFileSync(at('program', 'node_modules', 'fastify', 'package.json'), 'utf8')).version,
    beside: () => fs.readdirSync(at('program')).filter(name => name.startsWith('.packages-')),
  };
}
const makeOlder = ({ at }) => fs.writeFileSync(at('node_modules', 'fastify', 'package.json'), '{"version":"5.0.0"}');

test('without its packages, or with old or damaged ones, it says in one sentence what to do', t => {
  const copy = copyOfIt(t), { at } = copy, log = at('log.txt');
  const spoil = {
    'one is missing': () => fs.rmSync(at('node_modules', 'pino'), { recursive: true }),
    'a file of one is missing': () => fs.rmSync(at('node_modules', 'fastify', 'lib', 'reply.js')),
    'a file is empty': () => fs.writeFileSync(at('node_modules', 'ajv', 'dist', 'core.js'), ''),
    'one is older': () => makeOlder(copy),
    'all are missing': () => fs.rmSync(at('node_modules'), { recursive: true }),
  };
  for (const [what, act] of Object.entries(spoil)) {
    act();
    fs.rmSync(log, { force: true });
    const { status, stdout, stderr } = copy.start('--log', log);
    assert.equal(status, 1, what);
    const sentence = /^[^\n]*run "npm ci --omit=dev --ignore-scripts" in the folder of server\.js[^\n]*, then start again\r?\n$/;
    assert.match(stdout, sentence, what);
    assert.equal(stderr, '', what);
    assert.match(fs.readFileSync(log, 'utf8'), sentence, `${what}: in the log, too`);
    if (what !== 'all are missing' && what !== 'one is older') {
      // As a whole: Node 22 does not copy a link over one that is there.
      fs.rmSync(at('node_modules'), { recursive: true });
      fs.cpSync(path.join(ROOT, 'node_modules'), at('node_modules'), { recursive: true });
    }
  }
});

test('the ones in use are only exchanged for whole ones, and it says why that did not work', t => {
  const copy = copyOfIt(t), { at } = copy;
  makeOlder(copy);
  assert.equal(copy.fetch('ENOTFOUND'), 'the internet cannot be reached (ENOTFOUND)');
  assert.equal(copy.fetch('EACCES'), 'nothing may be written into the folders of npm (EACCES)');
  assert.equal(copy.fetch('E404'), 'npm said: npm error code E404 npm error more about it');
  assert.equal(copy.fetch('half'), 'npm did not bring all of them');
  assert.deepEqual([copy.version(), copy.beside()], ['5.0.0', []], 'the old ones are still there, and nothing else');
  assert.equal(copy.fetch('bring'), '');
  assert.deepEqual([copy.version(), copy.beside()], [read('package.json').dependencies.fastify, []]);
  fs.rmSync(at('node_modules'), { recursive: true });
  assert.equal(copy.fetch('bring'), '', 'there were none');
});

test('a folder that may not be written is not called a missing internet', { skip: process.getuid?.() === 0 && 'root may write everywhere' }, t => {
  const copy = copyOfIt(t, { isWhole: false });
  const rights = (...how) => assert.equal(spawnSync('icacls', [copy.at(), ...how]).status, 0);
  if (WINDOWS) rights('/deny', '*S-1-1-0:(WD,AD)');
  else fs.chmodSync(copy.at(), 0o555);
  const why = copy.fetch('bring');
  if (WINDOWS) rights('/remove:d', '*S-1-1-0');
  else fs.chmodSync(copy.at(), 0o755);
  assert.match(why, /^nothing may be written into the folder of the program \(E(?:PERM|ACCES)\)$/);
});

test('a service fetches them by itself; if it cannot, it says so once and goes on trying', { timeout: 60000 }, async t => {
  const copy = copyOfIt(t, { isWhole: false });
  /** What tools/install.js has made on Windows is known by its log; elsewhere the test says that it is one. */
  const asService = WINDOWS
    ? ['server.js', '--log', copy.at('magic-fairy-tree', 'log.txt')]
    : ['-e', `import('./server/missing-packages.js').then(m => m.handleMissingPackages(undefined, true))`];
  const run = does => {
    const child = copy.begin(does, asService), it = { child, said: '', code: undefined };
    child.stdout.on('data', text => {
      it.said += text;
    });
    child.on('exit', code => {
      it.code = code;
    });
    return it;
  };
  const offline = run('ENOTFOUND');
  await eventually('it says why', () => /the internet cannot be reached/.test(offline.said));
  await pause(3000);
  assert.equal(offline.code, undefined, 'it is still there: nobody has to start it every three seconds');
  assert.equal(offline.said.trim().split('\n').length, 2, offline.said);
  offline.child.kill();
  await eventually('it is gone', () => offline.code !== undefined);

  const online = run('bring');
  await eventually('it ends, to be started again', () => online.code !== undefined);
  assert.deepEqual([online.code, copy.version()], [0, read('package.json').dependencies.fastify]);
  assert.match(online.said, /starting again\s*$/);
});

test('they have exact versions, checksums and free licences, and none wants to run something', () => {
  const { dependencies, devDependencies = {} } = read('package.json'), { packages } = read('package-lock.json');
  for (const [name, version] of Object.entries({ ...dependencies, ...devDependencies })) assert.match(version, /^\d+\.\d+\.\d+$/, name);
  assert.deepEqual([packages[''].dependencies, packages[''].devDependencies], [dependencies, devDependencies]);
  assert.deepEqual(USED.map(name => name.split('/')[0]).sort(), Object.keys(dependencies).sort());
  const installed = Object.entries(packages).filter(([name, { dev }]) => name && !dev);
  assert.equal(installed.length, 48, 'what an installation gets: look at what came along, then change this number');
  for (const [name, { resolved, integrity, license, hasInstallScript, dev }] of Object.entries(packages)) {
    if (!name) continue;
    assert.match(resolved, /^https:\/\/registry\.npmjs\.org\//, name);
    assert.match(integrity, /^sha512-/, name);
    const licences = ['MIT', 'ISC', 'BSD-3-Clause', ...(dev ? ['BSD-2-Clause', 'Apache-2.0', 'BlueOak-1.0.0'] : [])];
    assert.ok(licences.includes(license), `${name}: ${license}`);
    assert.ok(!hasInstallScript, `${name} has a script for installing`);
  }
});
