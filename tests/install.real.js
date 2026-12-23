/* What tools/install.js would write and call. Nothing is installed here; that
 * is tried on GitHub's computers (.github/workflows/install.yml). */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { whyNot } from '../tools/install.js';
import { planFor } from '../tools/lib/services.js';
import { eventually } from './help/wait.js';

const posix = {
  node: '/usr/bin/node',
  server: '/home/pi/magic tree/server.js',
  args: ['--port', '8765'],
  port: '8765',
};

test('Linux: a service that starts after the network, ahead of others, and never gives up', () => {
  const plan = planFor('linux', {
    ...posix,
    args: ['--data', '/a "b" 5% $x\\'],
    me: { user: 'me', uid: 1000, admin: true },
  });
  const [{ file, text }] = plan.files;
  assert.equal(file, '/etc/systemd/system/magic-fairy-tree.service');
  for (const line of [
    'ExecStart="/usr/bin/node" "/home/pi/magic tree/server.js" "--data" "/a \\"b\\" 5%% $$x\\\\"',
    'WorkingDirectory=/home/pi/magic tree',
    'User=1000',
    'Nice=-5',
    'Restart=always',
    'After=network-online.target',
    'StartLimitIntervalSec=0',
    'WantedBy=multi-user.target',
  ]) {
    assert.ok(text.split('\n').includes(line), line);
  }
  assert.ok(plan.needsAdmin);
  assert.deepEqual(
    plan.start.map(c => c[1]),
    ['daemon-reload', 'enable', 'restart'],
  );
});

test('Mac: at sign-in for everybody, with the computer for root, always as the owner', () => {
  const mine = planFor('darwin', { ...posix, me: { user: 'me', uid: 501, home: '/Volumes/me', admin: false } });
  assert.equal(mine.files[0].file, '/Volumes/me/Library/LaunchAgents/io.github.henkosch.magic-fairy-tree.plist');
  assert.match(mine.files[0].text, /<string>\/home\/pi\/magic tree\/server\.js<\/string>/);
  assert.doesNotMatch(mine.files[0].text, /UserName/);
  assert.deepEqual(mine.start.at(-1).slice(0, 3), ['launchctl', 'bootstrap', 'gui/501']);
  const root = planFor('darwin', {
    ...posix,
    node: '/a&b/node',
    me: { user: 'me', uid: 501, home: '/Volumes/me', admin: true },
  });
  assert.match(root.files[0].file, /^\/Library\/LaunchDaemons\//);
  assert.match(root.files[0].text, /<key>UserName<\/key><string>me<\/string>[^]*<key>KeepAlive<\/key><true\/>/);
  assert.match(root.files[0].text, /<string>\/a&amp;b\/node<\/string>/);
});

test('Windows: a task without a time limit, at normal priority, also on battery', () => {
  const settings = {
    node: 'C:\\Program Files\\nodejs\\node.exe',
    server: 'C:\\Trees & lights\\server.js',
    args: ['--port', '8765', '--log', 'C:\\log.txt'],
    port: '8765',
  };
  const mine = planFor('win32', { ...settings, me: { user: 'PC\\me', home: 'C:\\Users\\me', admin: false } });
  const { text, encoding } = mine.files[0];
  assert.equal(encoding, 'utf16le');
  for (const part of [
    '<LogonTrigger>',
    '<UserId>PC\\me</UserId>',
    'InteractiveToken',
    '<ExecutionTimeLimit>PT0S<',
    '<Priority>5<',
    '<StopIfGoingOnBatteries>false<',
    '<Command>wscript.exe<',
    '&quot;C:\\Trees &amp; lights\\tools\\windows-start.wsf&quot; &quot;C:\\Program Files\\nodejs\\node.exe&quot; &quot;C:\\Trees &amp; lights\\server.js&quot;',
  ])
    assert.ok(text.includes(part), part);
  assert.ok(!mine.start.some(c => c[0] === 'netsh'), 'without administrator rights the firewall is left alone');
  assert.equal(mine.log, 'C:\\log.txt');
  const kill = mine.stop.find(c => c[0] === 'powershell').at(-1);
  assert.ok(kill.includes("-like '*\\tools\\windows-start.wsf*'"), 'the launcher, of any folder');
  assert.ok(
    kill.includes("-like '*\\magic-fairy-tree\\log.txt*'"),
    'and the server, also when its launcher is gone already',
  );

  const boot = planFor('win32', { ...settings, me: { user: 'PC\\me', home: 'C:\\Users\\me', admin: true } });
  assert.ok(boot.files[0].text.includes('<BootTrigger>'));
  assert.ok(boot.files[0].text.includes('S4U'));
  const rules = boot.start.filter(c => c[0] === 'netsh');
  assert.equal(rules.length, 2);
  for (const rule of rules) {
    assert.ok(rule.includes('remoteip=localsubnet'));
    assert.ok(rule.includes('profile=private,domain'));
  }
});

test('never as root: a folder that was made with sudo is refused, with what to do', () => {
  assert.equal(whyNot({ uid: 1000 }), null);
  assert.equal(whyNot({ user: 'S-1-5-18' }), null, 'Windows has no such numbers');
  assert.match(whyNot({ uid: 0 }, 'me'), /not run as root[^]*sudo chown -R me "/);
  assert.match(whyNot({ uid: 0 }, 'root'), /chown -R YOUR-NAME/);
});

const ofRoot = process.platform !== 'win32' && fs.statSync('.').uid === 0;
test('a dry run writes only into its folder', { skip: ofRoot && 'this folder belongs to root' }, () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-install-'));
  const done = spawnSync(process.execPath, [path.join('tools', 'install.js'), 'install', '--dry-run', folder], {
    encoding: 'utf8',
  });
  assert.equal(done.status, 0, done.stderr);
  assert.equal(fs.readdirSync(folder).length, 1);
  assert.match(done.stdout, /written to/);
  fs.rmSync(folder, { recursive: true });
  assert.equal(spawnSync(process.execPath, [path.join('tools', 'install.js'), 'nonsense']).status, 2);
});

test(
  'the launcher on Windows starts a program again whenever it ends',
  { skip: process.platform !== 'win32' && 'only Windows has it' },
  async () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'fák és fények '));
    const count = path.join(folder, 'count.txt');
    const program = path.join(folder, 'program.cjs');
    fs.writeFileSync(
      program,
      `require('fs').appendFileSync(${JSON.stringify(count)}, process.argv.slice(2).join('|') + '\\n');`,
    );
    const launcher = spawn(
      'wscript.exe',
      [
        '//B',
        '//Nologo',
        path.join(import.meta.dirname, '..', 'tools', 'windows-start.wsf'),
        process.execPath,
        program,
        'egy szó, ő',
        'x',
      ],
      { stdio: 'ignore' },
    );
    const lines = () => (fs.existsSync(count) ? fs.readFileSync(count, 'utf8').trim().split('\n') : []);
    try {
      await eventually('it was started twice', () => lines().length >= 2, 15000);
      assert.deepEqual(lines().slice(0, 2), ['egy szó, ő|x', 'egy szó, ő|x']);
    } finally {
      launcher.kill();
      await new Promise(r => launcher.once('exit', r));
      fs.rmSync(folder, { recursive: true, force: true });
    }
  },
);
