/* How a program is made to start with the computer: on Linux by systemd, on a Mac
 * by launchd, on Windows by a scheduled task. Nothing is done here: tools/install.js
 * writes the files and calls the commands.
 *
 * @typedef {object} Plan
 * @property {{file: string, text: string, encoding?: string}[]} files  to write
 * @property {string[][]} start  the commands that start it
 * @property {string[][]} stop  that stop it, and forget it
 * @property {string[][]} afterwards  to call once its files are gone
 * @property {string[][]} look  that show how it is
 * @property {string} log  where its log is
 * @property {string} when  it starts, in words
 * @property {boolean} [needsAdmin]
 * @property {string} [hint]  for whoever installed it
 */
import path from 'node:path';

export const NAME = 'magic-fairy-tree';
const TASK = 'Magic Fairy Tree';
const LABEL = 'io.github.henkosch.magic-fairy-tree';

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

/** What installing means on a `system`: 'linux', 'darwin' or 'win32'. The program is `node server ...args`, its
 * page at `port`, and `me` is who runs it: { user, uid, home, admin }.
 * @returns {Plan} */
export function planFor(system, settings) {
  const make = { linux, darwin: mac, win32: windows }[system];
  if (!make) throw new Error(`no idea how services work on ${system}`);
  return make(settings);
}
