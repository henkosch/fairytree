/* What must not get into the repository is found, also if it was taken out again, and what
 * was found is not told. The made-up secrets are put together here, or the tool would find
 * them in this file.
 */
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const TOOL = path.join(import.meta.dirname, '..', 'tools', 'privacy.js');
const filled = (start, length) => start + 'aB3dE5gH7j'.repeat(20).slice(0, length);
const SECRETS = {
  'token of GitHub': filled('ghp' + '_', 36),
  'token of another service': filled('AKIA', 0) + 'ABCDEFGHIJKLMNOP',
  'signed token (JWT)': ['eyJ' + filled('', 20), 'eyJ' + filled('', 30), filled('', 43)].join('.'),
  'private key': ['-----BEGIN', 'RSA', 'PRIVATE', 'KEY-----'].join(' '),
  'password in an address': 'mqtt:' + '//tree:' + 'Snowflake7' + '@broker.example.com',
  'home network address': ['192', '168', '7', '23'].join('.'),
  'private word in line 2': 'Őszi Ödön',
};

function repository(t) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'mft-privacy-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 }));
  const git = (...args) => execFileSync('git', ['-c', 'user.name=tree', '-c', 'user.email=tree@example.com', ...args], { cwd: folder });
  const write = (name, text) => fs.writeFileSync(path.join(folder, name), text);
  git('init', '-q');
  write('.gitignore', '.private-words\n');
  write('.private-words', 'Nobody Else\nőszi ödön\n');
  write('readme.md', 'A tree. mqtt://USER:PASSWORD@ADDRESS, http://192.0.2.1, tree@example.com\n');
  git('add', '-A');
  git('commit', '-qm', 'begin');
  const look = () => {
    const { stdout, stderr, status } = spawnSync(process.execPath, [TOOL, folder], { encoding: 'utf8' });
    return { status, said: stdout + stderr };
  };
  return { git, write, look, folder };
}

test('a clean repository has nothing private in it', t => {
  const { look } = repository(t);
  const { status, said } = look();
  assert.equal(status, 0, said);
  assert.match(said, /1 commits and 2 versions of files/);
});

test('the address of whoever wrote a commit is found before it is sent, and is theirs afterwards', t => {
  const { git, look } = repository(t);
  const of = name => `${name}@somewhere.net`;
  const commit = text => git('-c', `user.email=${of('somebody')}`, 'commit', '-q', '--allow-empty', '-m', text);
  commit(`a present\n\nSigned-off-by: Somebody <${of('somebody')}>`);
  assert.match(look().said, /commit \w{8}: e-mail address/);
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  assert.equal(look().status, 0);
  commit(`write to ${of('nobody')}`);
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  assert.equal(look().status, 1, 'what it says counts for ever');
});

test('each kind is found, also after it was taken out, and is not repeated', t => {
  const { git, write, look, folder } = repository(t);
  for (const [i, secret] of Object.values(SECRETS).entries()) {
    // Once written with its accents apart, as a Mac does.
    write(`note ${i}.txt`, `before ${secret.normalize('NFD')} after\n`);
  }
  git('add', '-A');
  git('commit', '-qm', 'secrets');
  for (const i of Object.keys(Object.values(SECRETS))) fs.rmSync(path.join(folder, `note ${i}.txt`));
  git('add', '-A');
  git('commit', '-qm', 'gone again');
  const { status, said } = look();
  assert.equal(status, 1);
  Object.entries(SECRETS).forEach(([what, secret], i) => {
    assert.ok(said.includes(`note ${i}.txt (version `), what);
    assert.ok(said.includes(`: ${what}: `), what);
    assert.ok(!said.includes(secret), `${what} is repeated`);
  });
});
