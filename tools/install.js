#!/usr/bin/env node
/* Makes the tree start with the computer, and start again after a crash.
 *
 *   node tools/install.js install [--port 8765] [--data FOLDER]
 *   node tools/install.js status
 *   node tools/install.js remove
 *
 * On Linux and Raspberry Pi: a systemd service (needs sudo). On Windows and Mac
 * it starts when you sign in; as administrator (sudo on a Mac) already when the
 * computer starts. Nothing is copied: the service runs the program where it is.
 * Before that it gets the packages the program needs (package.json), for which npm
 * asks the internet.
 *
 * --dry-run FOLDER writes the files there instead of into the system, and only
 * says which commands would follow.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { GET_PACKAGES, ROOT, arePackagesThere } from '../server/packages.js';
import { NAME, planFor } from './lib/services.js';

/** Whose tree it is: the owner of the program's folder, also when called with sudo. */
const whoAmI = () => (process.platform === 'win32' ? whoOnWindows() : whoOwnsTheFolder());
function whoOnWindows() {
  const admin = spawnSync('net', ['session'], { stdio: 'ignore' }).status === 0;
  // Not from the environment: a program started as somebody else still has the old
  // one. And not by name: Windows writes László in an old alphabet of its own.
  // The full path, because Git's shell has another program of that name.
  const whoami = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'whoami.exe');
  const { stdout } = spawnSync(whoami, ['/user', '/fo', 'csv', '/nh'], { encoding: 'latin1' });
  const [sid] = /S-1-[\d-]+/.exec(stdout) || [];
  if (!sid) throw new Error('Windows does not say who you are (whoami /user)');
  return { user: sid, home: os.userInfo().homedir, admin };
}
function whoOwnsTheFolder() {
  const { uid, gid } = fs.statSync(ROOT);
  const user = spawnSync('id', ['-un', String(uid)], { encoding: 'utf8' }).stdout.trim();
  const homes = process.platform === 'darwin' ? '/Users' : '/home';
  const home = process.getuid() === uid ? os.homedir() : `${homes}/${user}`;
  return { user, uid, gid, home, admin: process.getuid() === 0 };
}
/** Why it cannot be installed for this owner, or null. The tree runs as the owner
 * of its folder, and that must not be root: a folder made with sudo is root's. */
export function whyNot({ uid }, you = process.env.SUDO_USER) {
  if (uid !== 0) return null;
  const owner = you && you !== 'root' ? you : 'YOUR-NAME';
  return `This folder belongs to root, and the tree should not run as root. Make it yours, then try again:
  sudo chown -R ${owner} "${ROOT}"`;
}

/** Whether our server answers there, not just anybody. */
async function answers(port) {
  try {
    const answer = await fetch(`http://localhost:${port}/api/state`, { signal: AbortSignal.timeout(2000) });
    return answer.headers.get('server') === NAME;
  } catch (e) {
    return false;
  }
}
/** Whether any program has the port. */
const isTaken = port =>
  new Promise(resolve => {
    const socket = net.connect(Number(port), '127.0.0.1');
    const end = taken => {
      socket.destroy();
      resolve(taken);
    };
    socket.setTimeout(2000, () => end(false));
    socket.on('connect', () => end(true));
    socket.on('error', () => end(false));
  });

const pause = ms => new Promise(done => setTimeout(done, ms));
/** Waits until something is so, and says whether it came true. */
async function become(isSo, longest_s) {
  for (const end = Date.now() + 1000 * longest_s; ; await pause(500)) {
    if (await isSo()) return true;
    if (Date.now() > end) return false;
  }
}
const call = ([program, ...args]) => spawnSync(program, args, { encoding: 'utf8', windowsHide: true });
/** Calls a command that has to work. A Mac needs a moment to forget the service that was just removed. */
async function callForSure(command) {
  let done;
  for (let attempt = 0; attempt < 4; attempt++) {
    done = call(command);
    if (done.status === 0) return;
    await pause(1000);
  }
  throw new Error(`${command.join(' ')}\n${done.error?.message || (done.stderr || done.stdout).trim()}`);
}

// ------------------------------------------------------------- what it can do
// Each says what happened, and returns the exit code of the program.
const RIGHTS = process.platform === 'win32' ? 'as administrator' : 'with sudo';

function onlyWrite(plan, what, folder) {
  fs.mkdirSync(folder, { recursive: true });
  for (const { file, text, encoding } of plan.files) {
    const place = path.join(folder, path.basename(file));
    fs.writeFileSync(place, text, encoding);
    console.log(`${file}\n  written to ${place}`);
  }
  const commands = { install: plan.start, remove: [...plan.stop, ...plan.afterwards], status: plan.look }[what];
  for (const command of commands) console.log(command.join(' '));
  return 0;
}
async function status(plan, port) {
  for (const command of plan.look) {
    const { stdout, stderr } = call(command);
    console.log((stdout || stderr).trim());
  }
  const isWell = await answers(port);
  if (isWell) console.log(`\nThe tree answers: http://localhost:${port}`);
  else console.log(`\nNobody answers at port ${port}. The log: ${plan.log}`);
  return isWell ? 0 : 1;
}
async function remove(plan, port) {
  for (const command of plan.stop) call(command);
  for (const { file } of plan.files) fs.rmSync(file, { force: true });
  for (const command of plan.afterwards) call(command);
  // It takes a moment to give the lights back and end.
  const isGone = async () => call(plan.look[0]).status !== 0 && !(await answers(port));
  if (!(await become(isGone, 15))) {
    console.error(
      `It is still there. Was it installed ${RIGHTS}? Then remove it ${RIGHTS} too. Or it was started by hand.`,
    );
    return 1;
  }
  console.log('It does not start by itself any more. Your settings are still there.');
  return 0;
}
/** Only if they are missing, or others: npm takes away the old ones first, also if it cannot get the new ones. With sudo
 * they still belong to whoever the folder belongs to. */
export function getPackages({ uid, gid, home }) {
  if (arePackagesThere()) return true;
  console.log(`Getting the packages the program needs: ${GET_PACKAGES}`);
  const isOther = process.getuid?.() === 0 && uid;
  const PATH = [path.dirname(process.execPath), process.env.PATH].join(path.delimiter);         // npm is beside Node
  const env = { ...process.env, PATH, ...(isOther && { HOME: home }) };
  const done = spawnSync(GET_PACKAGES, { shell: true, cwd: ROOT, env, encoding: 'utf8', ...(isOther && { uid, gid }) });
  if (done.status === 0) return true;
  const [why] = (done.error?.message ?? done.stderr).split(/(?<=\n.*\n)/);
  console.error(`They could not be fetched from the internet:\n${why.trim()}`);
  return false;
}
async function install(plan, port, me) {
  if (!getPackages(me)) return 1;
  // An old one, perhaps from another folder, makes room.
  for (const command of plan.stop) call(command);
  if (!(await become(async () => !(await isTaken(port)), 20))) {
    console.error(await whoHasThePort(port));
    return 1;
  }
  for (const { file, text, encoding } of plan.files) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text, encoding);
  }
  for (const command of plan.start) await callForSure(command);
  if (!(await become(() => answers(port), 30))) {
    console.error(`It is installed, but does not answer. The log: ${plan.log}`);
    return 1;
  }
  console.log(`The tree is running, and starts ${plan.when}: http://localhost:${port}`);
  if (plan.hint) console.log(plan.hint);
  return 0;
}
async function whoHasThePort(port) {
  if (!(await answers(port))) return `Another program uses port ${port}. Choose another one with --port.`;
  return `The tree is running already at port ${port}, and it is not ours to end. Was it installed ${RIGHTS}?
Then do this ${RIGHTS} too. Or was it started by hand? Then end it first.`;
}

async function main() {
  const { positionals, values: options } = parseArgs({
    allowPositionals: true,
    options: {
      port: { type: 'string', default: '8765' },
      data: { type: 'string' },
      'dry-run': { type: 'string' },
    },
  });
  const [what] = positionals;
  const { port, data, 'dry-run': dryRun } = options;
  if (!['install', 'status', 'remove'].includes(what)) {
    console.error('node tools/install.js install | status | remove');
    return 2;
  }
  const me = whoAmI();
  const trouble = what === 'install' && whyNot(me);
  if (trouble) {
    console.error(trouble);
    return 1;
  }

  const args = ['--port', port];
  if (data) args.push('--data', path.resolve(data));
  if (process.platform === 'win32') args.push('--log', path.join(me.home, 'AppData', 'Local', NAME, 'log.txt'));
  const program = { node: process.execPath, server: path.join(ROOT, 'server.js'), args };
  const plan = planFor(process.platform, { ...program, me, port });

  if (dryRun) return onlyWrite(plan, what, dryRun);
  if (what === 'status') return status(plan, port);
  if (plan.needsAdmin && !me.admin) {
    console.error(`This needs sudo:\n  sudo "${process.execPath}" tools/install.js ${process.argv.slice(2).join(' ')}`);
    return 1;
  }
  return what === 'remove' ? remove(plan, port) : install(plan, port, me);
}

if (process.argv[1] === import.meta.filename) {
  try {
    process.exitCode = await main();
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
