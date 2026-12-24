/* The first moments in a container that was started as root, with a pretended
 * root: what is handed over, and that it is given up before the server starts. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const PROGRAM = path.join(import.meta.dirname, '..', 'packaging', 'docker', 'start-in-container.js');
/** Loaded first: writes down what root would do, and ends where the server would start as an ordinary user. */
const PRETENDED_ROOT = `
  import fs from 'node:fs';
  const did = [], { statSync } = fs;
  fs.statSync = (name, ...more) => (name === '/home/node' ? { uid: 1000, gid: 1001 } : statSync(name, ...more));
  fs.lchownSync = (...what) => did.push(what);
  process.getuid = () => 0;
  process.initgroups = (...what) => did.push(['groups', ...what]);
  process.setgid = gid => did.push(['group', gid]);
  process.setuid = uid => {
    console.log(JSON.stringify([...did, ['user', uid]]));
    process.exit();
  };`;

test('root hands over the folder of the settings, not what a link in it leads to, and is no root any more', t => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-container-'));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const [data, elsewhere] = ['data', 'elsewhere'].map(name => path.join(home, name));
  fs.mkdirSync(path.join(data, 'effects'), { recursive: true });
  fs.mkdirSync(elsewhere);
  fs.writeFileSync(path.join(data, 'effects', 'mine.js'), '');
  fs.writeFileSync(path.join(elsewhere, 'passwd'), '');
  fs.symlinkSync(elsewhere, path.join(data, 'link'), 'junction');

  const env = { ...process.env, TREE_DATA: data, SUPERVISOR_TOKEN: '' };
  const first = 'data:text/javascript,' + encodeURIComponent(PRETENDED_ROOT);
  const did = JSON.parse(execFileSync(process.execPath, ['--import', first, PROGRAM], { env, encoding: 'utf8' }));
  const handedOver = [data, ...['effects', path.join('effects', 'mine.js'), 'link'].map(name => path.join(data, name))];
  assert.deepEqual(did, [
    ...handedOver.map(one => [one, 1000, 1001]),
    ['groups', 'node', 1001],
    ['group', 1001],
    ['user', 1000],
  ]);
});

test('a disk that takes no writes any more does not keep the program from starting', t => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-container-'));
  t.after(() => fs.rmSync(data, { recursive: true, force: true }));
  const isReadOnly = `fs.lchownSync = () => { throw Object.assign(new Error('read-only'), { code: 'EROFS' }); };`;
  const first = 'data:text/javascript,' + encodeURIComponent(`${PRETENDED_ROOT}\n${isReadOnly}`);
  const env = { ...process.env, TREE_DATA: data, SUPERVISOR_TOKEN: '' };
  const said = execFileSync(process.execPath, ['--import', first, PROGRAM], { env, encoding: 'utf8' });
  assert.match(said, /cannot hand over the settings: read-only/);
  assert.match(said, /"user",1000/, 'it is no root any more all the same');
});
