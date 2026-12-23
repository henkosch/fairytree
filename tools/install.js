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

const ROOT = path.join(import.meta.dirname, '..');
const NAME = 'magic-fairy-tree';
const TASK = 'Magic Fairy Tree';
const LABEL = 'io.github.henkosch.magic-fairy-tree';

// ------------------------------------------------------------- the systems
// Each returns what belongs to it: the files to write, the commands that start
// it, stop and remove it, and show how it is. `me` is who runs it:
// { user, uid, home, admin }.

const forXml = s =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function linux({ node, server, args, me }) {
  const file = `/etc/systemd/system/${NAME}.service`;
  // % and $ mean something to systemd.
  const word = s => '"' + String(s).replace(/[\\"]/g, '\\$&').replace(/[%$]/g, '$&$&') + '"';
  return {
    needsAdmin: true,
    files: [
      {
        file,
        text: `[Unit]
Description=Magic Fairy Tree, light effects for the Christmas tree
Wants=network-online.target
After=network-online.target
# Never give up, however often it fails.
StartLimitIntervalSec=0

[Service]
ExecStart=${[node, server, ...args].map(word).join(' ')}
WorkingDirectory=${path.posix.dirname(server).replace(/%/g, '%%')}
User=${me.uid}
# The frames must leave in time, whatever else this computer does.
Nice=-5
Restart=always
RestartSec=3
TimeoutStopSec=10

[Install]
WantedBy=multi-user.target
`,
      },
    ],
    start: [
      ['systemctl', 'daemon-reload'],
      ['systemctl', 'enable', NAME],
      ['systemctl', 'restart', NAME],
    ],
    stop: [['systemctl', 'disable', '--now', NAME]],
    afterwards: [['systemctl', 'daemon-reload']],
    look: [['systemctl', 'status', '--no-pager', '--lines=5', NAME]],
    log: `journalctl -u ${NAME}`,
    when: 'when the computer starts',
  };
}

function mac({ node, server, args, me }) {
  // As root it starts with the computer, but still runs as the program's owner.
  const domain = me.admin ? 'system' : `gui/${me.uid}`;
  const folder = me.admin ? '/Library/LaunchDaemons' : `${me.home}/Library/LaunchAgents`;
  const file = `${folder}/${LABEL}.plist`;
  const log = `${me.home}/Library/Logs/${NAME}.log`;
  return {
    files: [
      {
        file,
        text: `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${LABEL}</string>
  <key>ProgramArguments</key>
  <array>
${[node, server, ...args].map(s => `    <string>${forXml(s)}</string>`).join('\n')}
  </array>
  <key>WorkingDirectory</key><string>${forXml(path.posix.dirname(server))}</string>
${me.admin ? `  <key>UserName</key><string>${forXml(me.user)}</string>\n  <key>Nice</key><integer>-5</integer>\n` : ''}  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>3</integer>
  <!-- Otherwise a Mac slows down what has no window. -->
  <key>ProcessType</key><string>Interactive</string>
  <key>StandardOutPath</key><string>${forXml(log)}</string>
  <key>StandardErrorPath</key><string>${forXml(log)}</string>
</dict>
</plist>
`,
      },
    ],
    start: [
      ['launchctl', 'enable', `${domain}/${LABEL}`],
      ['launchctl', 'bootstrap', domain, file],
    ],
    stop: [['launchctl', 'bootout', `${domain}/${LABEL}`]],
    afterwards: [],
    look: [['launchctl', 'print', `${domain}/${LABEL}`]],
    log,
    when: me.admin ? 'when the computer starts' : 'when you sign in',
  };
}

function windows({ node, server, args, me, port }) {
  const program = path.win32.join(path.win32.dirname(server), 'tools', 'windows-start.wsf');
  const words = ['//B', '//Nologo', program, node, server, ...args]
    .map(s => (/^\/\//.test(s) ? s : `"${s}"`))
    .join(' ');
  const file = path.win32.join(me.home, 'AppData', 'Local', NAME, 'task.xml');
  const powershell = script => ['powershell', '-NoProfile', '-NonInteractive', '-Command', script];
  // What starts the server again, then the server itself. The players notice, give
  // the lights back and end. Each is known by its own command line, from whatever
  // folder it was installed: ending the task ends only the launcher, and then nobody
  // could tell any more whose child the server was. It goes on until none is left.
  const kill = [
    '$end = (Get-Date).AddSeconds(15)',
    'do {',
    `  $all = @(Get-CimInstance Win32_Process -Filter "Name='wscript.exe' OR Name='node.exe'" | Where-Object { $_.CommandLine -like '*\\tools\\windows-start.wsf*' -or $_.CommandLine -like '*\\${NAME}\\log.txt*' } | Sort-Object { $_.Name -ne 'wscript.exe' })`,
    '  $all | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }',
    '  if ($all) { Start-Sleep -Milliseconds 300 }',
    '} while ($all -and (Get-Date) -lt $end)',
  ].join('\n');
  // The lights answer from a port we never wrote to, so Windows would drop it. Only devices at home get in.
  const allow = [
    'netsh',
    'advfirewall',
    'firewall',
    'add',
    'rule',
    `name=${TASK}`,
    'dir=in',
    'action=allow',
    `program=${node}`,
    'profile=private,domain',
    'remoteip=localsubnet',
  ];
  const forbid = ['netsh', 'advfirewall', 'firewall', 'delete', 'rule', `name=${TASK}`];
  return {
    files: [
      {
        file,
        encoding: 'utf16le',
        text: `\uFEFF<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo>
    <Description>Light effects for the Christmas tree: http://localhost:${port}</Description>
  </RegistrationInfo>
  <Triggers>
    ${me.admin ? '<BootTrigger><Enabled>true</Enabled></BootTrigger>' : `<LogonTrigger><Enabled>true</Enabled><UserId>${forXml(me.user)}</UserId></LogonTrigger>`}
  </Triggers>
  <Principals>
    <Principal id="Author">
      <UserId>${forXml(me.user)}</UserId>
      <LogonType>${me.admin ? 'S4U' : 'InteractiveToken'}</LogonType>
      <RunLevel>LeastPrivilege</RunLevel>
    </Principal>
  </Principals>
  <Settings>
    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>
    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>
    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>
    <AllowHardTerminate>true</AllowHardTerminate>
    <StartWhenAvailable>true</StartWhenAvailable>
    <IdleSettings><StopOnIdleEnd>false</StopOnIdleEnd><RestartOnIdle>false</RestartOnIdle></IdleSettings>
    <AllowStartOnDemand>true</AllowStartOnDemand>
    <Enabled>true</Enabled>
    <ExecutionTimeLimit>PT0S</ExecutionTimeLimit>
    <!-- Normal. Tasks are below that if nothing is said, and frames would come late. -->
    <Priority>5</Priority>
    <RestartOnFailure><Interval>PT1M</Interval><Count>999</Count></RestartOnFailure>
  </Settings>
  <Actions Context="Author">
    <Exec>
      <Command>wscript.exe</Command>
      <Arguments>${forXml(words)}</Arguments>
      <WorkingDirectory>${forXml(path.win32.dirname(server))}</WorkingDirectory>
    </Exec>
  </Actions>
</Task>
`,
      },
    ],
    start: [
      ...(me.admin
        ? [
            [...allow, 'protocol=TCP', `localport=${port}`],
            [...allow, 'protocol=UDP'],
          ]
        : []),
      ['schtasks', '/create', '/tn', TASK, '/xml', file, '/f'],
      ['schtasks', '/run', '/tn', TASK],
    ],
    stop: [
      ['schtasks', '/end', '/tn', TASK],
      powershell(kill),
      ['schtasks', '/delete', '/tn', TASK, '/f'],
      ...(me.admin ? [forbid] : []),
    ],
    afterwards: [],
    look: [['schtasks', '/query', '/tn', TASK, '/v', '/fo', 'list']],
    log: args[args.indexOf('--log') + 1],
    when: me.admin ? 'when the computer starts' : 'when you sign in',
    hint: me.admin
      ? ''
      : 'If phones cannot open the page or the lights are not found, Windows\' firewall keeps them out: docs/install.md, "Windows".',
  };
}

/** What installing means on a system: 'linux', 'darwin' or 'win32'. */
export function planFor(system, settings) {
  const make = { linux, darwin: mac, win32: windows }[system];
  if (!make) throw new Error(`no idea how services work on ${system}`);
  return make(settings);
}

// ------------------------------------------------------------------ doing it
/** Whose tree it is: the owner of the program's folder, also when called with sudo. */
function whoAmI() {
  if (process.platform === 'win32') {
    const admin = spawnSync('net', ['session'], { stdio: 'ignore' }).status === 0;
    // Not from the environment: a program started as somebody else still has the old
    // one. And not by name: Windows writes László in an old alphabet of its own.
    // The full path, because Git's shell has another program of that name.
    const whoami = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'whoami.exe');
    const [sid] =
      /S-1-[\d-]+/.exec(spawnSync(whoami, ['/user', '/fo', 'csv', '/nh'], { encoding: 'latin1' }).stdout) || [];
    if (!sid) throw new Error('Windows does not say who you are (whoami /user)');
    return { user: sid, home: os.userInfo().homedir, admin };
  }
  const { uid } = fs.statSync(ROOT);
  const user = spawnSync('id', ['-un', String(uid)], { encoding: 'utf8' }).stdout.trim();
  const homes = process.platform === 'darwin' ? '/Users' : '/home';
  const home = process.getuid() === uid ? os.homedir() : `${homes}/${user}`;
  return { user, uid, home, admin: process.getuid() === 0 };
}
/** Why it cannot be installed for this owner, or null. The tree runs as the owner
 * of its folder, and that must not be root: a folder made with sudo is root's. */
export function whyNot({ uid }, you = process.env.SUDO_USER) {
  if (uid !== 0) return null;
  return `This folder belongs to root, and the tree should not run as root. Make it yours, then try again:\n  sudo chown -R ${you && you !== 'root' ? you : 'YOUR-NAME'} "${ROOT}"`;
}
/** Whether our server answers there, not just anybody. */
const answers = async port => {
  try {
    return (
      (await fetch(`http://localhost:${port}/api/state`, { signal: AbortSignal.timeout(2000) })).headers.get(
        'server',
      ) === NAME
    );
  } catch (e) {
    return false;
  }
};
/** Whether any program has the port. */
const isTaken = port =>
  new Promise(resolve => {
    const s = net.connect(Number(port), '127.0.0.1');
    s.setTimeout(2000, () => {
      s.destroy();
      resolve(false);
    });
    s.on('connect', () => {
      s.destroy();
      resolve(true);
    }).on('error', () => resolve(false));
  });
const quietly = command => spawnSync(command[0], command.slice(1), { encoding: 'utf8', windowsHide: true });
const pause = ms => new Promise(r => setTimeout(r, ms));
async function run(command) {
  let done;
  // A Mac needs a moment to forget the service that was just removed.
  for (let i = 0; i < 4; i++) {
    done = quietly(command);
    if (done.status === 0) return;
    await pause(1000);
  }
  throw new Error(`${command.join(' ')}\n${done.error?.message || (done.stderr || done.stdout).trim()}`);
}

/** Waits until something is so, and says whether it came true. */
async function become(isSo, seconds) {
  for (const end = Date.now() + 1000 * seconds; ; await pause(500)) {
    if (await isSo()) return true;
    if (Date.now() > end) return false;
  }
}

async function main() {
  const {
    positionals: [what],
    values: options,
  } = parseArgs({
    allowPositionals: true,
    options: {
      port: { type: 'string', default: '8765' },
      data: { type: 'string' },
      'dry-run': { type: 'string' },
    },
  });
  if (!['install', 'status', 'remove'].includes(what)) {
    console.error('node tools/install.js install | status | remove');
    return 2;
  }

  const { port } = options;
  const me = whoAmI();
  const system = process.platform;
  const trouble = what === 'install' && whyNot(me);
  if (trouble) {
    console.error(trouble);
    return 1;
  }
  const args = ['--port', port, ...(options.data ? ['--data', path.resolve(options.data)] : [])];
  if (system === 'win32') args.push('--log', path.join(me.home, 'AppData', 'Local', NAME, 'log.txt'));
  const plan = planFor(system, { node: process.execPath, server: path.join(ROOT, 'server.js'), args, me, port });

  if (options['dry-run']) {
    fs.mkdirSync(options['dry-run'], { recursive: true });
    for (const { file, text, encoding } of plan.files) {
      const place = path.join(options['dry-run'], path.basename(file));
      fs.writeFileSync(place, text, encoding);
      console.log(`${file}\n  written to ${place}`);
    }
    const commands = { install: plan.start, remove: [...plan.stop, ...plan.afterwards], status: plan.look }[what];
    for (const command of commands) console.log(command.join(' '));
    return 0;
  }
  if (what === 'status') {
    for (const command of plan.look) {
      const { stdout, stderr } = quietly(command);
      console.log((stdout || stderr).trim());
    }
    const well = await answers(port);
    console.log(
      well ? `\nThe tree answers: http://localhost:${port}` : `\nNobody answers at port ${port}. The log: ${plan.log}`,
    );
    return well ? 0 : 1;
  }
  if (plan.needsAdmin && !me.admin) {
    console.error(`This needs sudo:\n  sudo "${process.execPath}" tools/install.js ${process.argv.slice(2).join(' ')}`);
    return 1;
  }

  // Also before installing: an old one, perhaps from another folder, makes room.
  for (const command of plan.stop) quietly(command);
  if (what === 'remove') {
    for (const { file } of plan.files) fs.rmSync(file, { force: true });
    for (const command of plan.afterwards) quietly(command);
    // It takes a moment to give the lights back and end.
    if (!(await become(async () => quietly(plan.look[0]).status !== 0 && !(await answers(port)), 15))) {
      console.error(
        `It is still there. Was it installed ${system === 'win32' ? 'as administrator? Then remove it as administrator too' : 'with sudo? Then remove it with sudo too'}. Or it was started by hand.`,
      );
      return 1;
    }
    console.log('It does not start by itself any more. Your settings are still there.');
    return 0;
  }
  if (!(await become(async () => !(await isTaken(port)), 20))) {
    console.error(
      (await answers(port))
        ? `The tree is running already at port ${port}, and it is not ours to end. Was it installed ${system === 'win32' ? 'as administrator? Then do this as administrator too' : 'with sudo? Then use sudo now too'}. Or was it started by hand? Then end it first.`
        : `Another program uses port ${port}. Choose another one with --port.`,
    );
    return 1;
  }
  for (const { file, text, encoding } of plan.files) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text, encoding);
  }
  for (const command of plan.start) await run(command);
  if (!(await become(() => answers(port), 30))) {
    console.error(`It is installed, but does not answer. The log: ${plan.log}`);
    return 1;
  }
  console.log(`The tree is running, and starts ${plan.when}: http://localhost:${port}`);
  if (plan.hint) console.log(plan.hint);
  return 0;
}

if (process.argv[1] === import.meta.filename) {
  try {
    process.exitCode = await main();
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
