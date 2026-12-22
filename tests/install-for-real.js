/* Installs the tree on this computer for real, kills it, sees it come back, and
 * removes it. Only for GitHub's throw-away computers:
 * .github/workflows/install.yml. Run it as whoever should install.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

if (process.env.GITHUB_ACTIONS !== 'true' || !process.env.RUNNER_TEMP)
  throw new Error('not on a computer that somebody uses');

const PORT = '8765';
const WINDOWS = process.platform === 'win32';
const pause = ms => new Promise(r => setTimeout(r, ms));
const out = (program, ...args) => spawnSync(program, args, { encoding: 'utf8' }).stdout.trim();
let folder = process.cwd();
function tool(...args) {
  const done = spawnSync(process.execPath, ['tools/install.js', ...args], { encoding: 'utf8', cwd: folder });
  console.log(`--- ${args.join(' ')}: ${done.status}\n${done.stdout}${done.stderr}`);
  return done.status;
}
async function state() {
  try {
    return await (await fetch(`http://localhost:${PORT}/api/state`)).json();
  } catch (e) {
    return null;
  }
}
async function eventually(what, happens) {
  for (let i = 0; i < 120; i++) {
    if (await happens()) return console.log('ok:', what);
    await pause(500);
  }
  tool('status');
  assert.fail('waited in vain: ' + what);
}
const playing = async () => {
  const s = await state();
  return s?.strings.length === 2 && s.strings.every(x => x.playing);
};
/** The process ids of the server, or of its players. */
const running = file =>
  (WINDOWS
    ? out(
        'powershell',
        '-NoProfile',
        '-Command',
        `(Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -like '*${file}*' }).ProcessId`,
      )
    : out('pgrep', '-f', `node.*${file}`)
  )
    .split(/\s+/)
    .filter(Boolean)
    .map(Number);
const priority = pid =>
  WINDOWS
    ? out('powershell', '-NoProfile', '-Command', `(Get-Process -Id ${pid}).PriorityClass`)
    : out('ps', '-o', 'nice=', '-p', String(pid));

assert.equal(tool('install'), 0);
await eventually('it plays', playing);
const [server] = running('server.js');
console.log('priority of the server and the players:', [server, ...running('player.js')].map(priority).join(', '));
if (WINDOWS) assert.equal(priority(server), 'AboveNormal');
if (process.platform === 'linux') assert.equal(priority(server), '-5');

process.kill(server, 'SIGKILL');
await eventually(
  'it came back by itself',
  async () => running('server.js').some(pid => pid !== server) && (await playing()),
);
await eventually('and no old player stayed', () => running('player.js').length === 2);
assert.equal(tool('status'), 0);

assert.equal(tool('install'), 0, 'once more, as after an update');
await eventually('it plays', playing);
assert.equal(running('server.js').length, 1);

// An update from a zip is a new folder. The old one must not go on beside it. Several
// times, back and forth, because once it worked only when the old one ended in time.
const folders = [process.cwd(), path.join(process.env.RUNNER_TEMP, 'új mappa')];
fs.cpSync(folders[0], folders[1], { recursive: true, filter: f => !/[\\/]\.git$/.test(f) });
if (process.getuid?.() === 0) spawnSync('chown', ['-R', `${process.env.SUDO_UID}:${process.env.SUDO_GID}`, folders[1]]);
async function update(how) {
  const before = running('server.js');
  folder = folders[1 - folders.indexOf(folder)];
  assert.equal(tool('install'), 0, `from another folder, ${how}`);
  await eventually('it plays', playing);
  await eventually('only the new one', () => {
    const now = running('server.js');
    return (
      now.length === 1 &&
      !before.includes(now[0]) &&
      running('új mappa').length > 0 === (folder === folders[1]) &&
      running('player.js').length === 2
    );
  });
}
for (let k = 1; k <= (WINDOWS ? 5 : 2); k++) await update(`time ${k}`);
if (WINDOWS) {
  // What starts the server is gone, and the server goes on alone.
  out(
    'powershell',
    '-NoProfile',
    '-Command',
    'Get-CimInstance Win32_Process -Filter "Name=\'wscript.exe\'" | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }',
  );
  assert.equal(running('server.js').length, 1);
  await update('without its launcher');
}

assert.equal(tool('remove'), 0);
await eventually(
  'all is gone',
  async () => !running('server.js').length && !running('player.js').length && !(await state()),
);
await pause(5000);
assert.equal(await state(), null, 'and stays gone');
assert.equal(tool('status'), 1);
console.log('all well');
