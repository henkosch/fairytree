/* Which part may use which. A wrong import is found here
 * and not by somebody whose tree stays dark. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { isBuiltin } from 'node:module';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.join(import.meta.dirname, '..');
/** A part of the program, and the parts it may import from: the tables of the document, so that there is only one. */
const PARTS = tableOf('docs/architecture.md', '## Who may use whom');
/** The same for the folders inside a part. */
const INSIDE = tableOf('docs/architecture.md', '### Inside a part');

function tableOf(file, heading) {
  const chapter = fs.readFileSync(path.join(ROOT, file), 'utf8').split(heading)[1].split(/^##/m)[0];
  const rows = chapter
    .split(/\r?\n/)
    .filter(line => line.startsWith('| `'))
    .map(line => line.split('|'));
  const namesIn = cell => [...cell.matchAll(/`([^`]+)`/g)].map(([, name]) => name);
  return Object.fromEntries(rows.map(([, folder, others]) => [namesIn(folder)[0], namesIn(others)]));
}

const filesOf = folder =>
  fs
    .readdirSync(path.join(ROOT, folder), { recursive: true })
    .map(file => `${folder}/${String(file).replaceAll('\\', '/')}`)
    .filter(file => file.endsWith('.js'));
/** Without comments. A text in quotes stays, whatever it looks like. */
const withoutComments = text =>
  text.replace(/('(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*")|\/\*[\s\S]*?\*\/|(?<=^|\s)\/\/.*$/gm, (_, quoted) => quoted ?? '');
function importsOf(file) {
  const text = withoutComments(fs.readFileSync(path.join(ROOT, file), 'utf8'));
  return [...text.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)(['"`])([^'"`]+)\1/g)].map(([, , name]) => name);
}
/** The line of a table that a file belongs to: the innermost folder that has one of its own. */
function lineOf(table, file) {
  const lines = Object.keys(table).filter(line => file === line || file.startsWith(line + '/'));
  return lines.sort((a, b) => b.length - a.length)[0];
}
const importedBy = file =>
  importsOf(file)
    .filter(name => name.startsWith('.'))
    .map(name => path.posix.join(path.posix.dirname(file), name));
const PROGRAM = ['shared', 'effects', 'player', 'server', 'frontend'].flatMap(filesOf);

test('the document has a line for every part', () => {
  assert.deepEqual(Object.keys(PARTS), ['shared', 'shared/node', 'effects', 'player', 'server', 'frontend']);
  const folders = [
    'effects',
    'effects/engine',
    'effects/engine/catalogue',
    'effects/engine/lib',
    'effects/helpers.js',
    'frontend',
    'frontend/data',
    'frontend/own',
    'frontend/panels',
    'frontend/sandbox',
    'frontend/shell',
    'frontend/tree3d',
    'frontend/ui',
    'frontend/vendor',
    'player',
    'player/drawing',
    'player/drivers',
    'player/string',
    'player/supervisor',
    'server',
    'server/api',
    'server/backup',
    'server/home-assistant',
    'server/inputs',
    'server/lib',
    'server/light-shows',
    'server/playback',
    'server/scan',
    'server/scan/worker',
    'server/shows',
    'server/storage',
    'server/trees',
    'shared',
    'shared/locales',
    'shared/math',
    'shared/trees',
  ];
  assert.deepEqual(Object.keys(INSIDE).sort(), folders);
});

test('every part uses only what it may', () => {
  for (const file of PROGRAM) {
    for (const imported of importedBy(file)) {
      const isInside = lineOf(PARTS, file) === lineOf(PARTS, imported);
      const table = isInside ? INSIDE : PARTS;
      const [folder, from] = [file, imported].map(one => lineOf(table, one));
      assert.ok(from === folder || table[folder].includes(from), `${file}: ${folder} may not use ${imported}`);
    }
  }
});

test('packages of others are for the server only, and package.json names each', () => {
  const { dependencies } = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  // These two are names of our own for whoever writes an effect, and in the sandbox (player/drawing/sandbox.js).
  const isOurs = name => ['magic-fairy-tree', 'effect-host'].includes(name);
  const packagesIn = file => {
    const imports = fs.readFileSync(path.join(ROOT, file), 'utf8').matchAll(/^import (?:[^'";]*from )?'([^']+)';$/gm);
    return [...imports].map(([, name]) => name).filter(name => !name.startsWith('.') && !isBuiltin(name) && !isOurs(name));
  };
  const used = new Set();
  for (const file of [...PROGRAM, ...filesOf('tools'), ...filesOf('packaging')]) {
    for (const name of packagesIn(file)) {
      assert.ok(file.startsWith('server/'), `${file} may not use ${name}`);
      used.add(/^(?:@[^/]+\/)?[^/]+/.exec(name)[0]);
    }
  }
  assert.deepEqual([...used].sort(), Object.keys(dependencies).sort());
});

test('every file that is imported is there', () => {
  // One that is put together while the program runs is not known here.
  const isThere = file => file.includes('${') || fs.existsSync(path.join(ROOT, file));
  for (const file of PROGRAM) {
    assert.deepEqual(importedBy(file).filter(imported => !isThere(imported)), [], file);
  }
});

/** The first circle among these, as a text; '' if there is none. `usedBy(one)` are those it needs. */
function circleIn(all, usedBy) {
  const isDone = new Set();
  function follow(one, way) {
    if (way.includes(one)) return [...way.slice(way.indexOf(one)), one].join(' > ');
    if (isDone.has(one)) return '';
    isDone.add(one);
    for (const next of usedBy(one)) {
      const circle = follow(next, [...way, one]);
      if (circle) return circle;
    }
    return '';
  }
  return all.map(one => follow(one, [])).find(Boolean) ?? '';
}
test('nothing goes in a circle: neither the parts nor the files', () => {
  for (const table of [PARTS, INSIDE]) assert.equal(circleIn(Object.keys(table), line => table[line]), '');
  const ours = new Set(PROGRAM);
  assert.equal(circleIn(PROGRAM, file => importedBy(file).filter(one => ours.has(one))), '');
  assert.equal(circleIn(['a', 'b', 'c'], one => ({ a: ['b'], b: ['c'], c: ['b'] })[one]), 'b > c > b', 'it finds one');
});

test('of the player the server knows the door only', () => {
  const inside = file => file.startsWith('player/') && file !== 'player/index.js';
  for (const file of filesOf('server')) assert.deepEqual(importedBy(file).filter(inside), [], file);
});

test('what comes to the page by itself comes by the event channel, and only the connection knows how', () => {
  const CHANNEL = 'frontend/data/event-channel.js';
  const others = filesOf('frontend').filter(file => file !== CHANNEL);
  assert.deepEqual(others.filter(file => importedBy(file).includes(CHANNEL)), ['frontend/data/connection.js']);
  const isAnotherWay = file => /\bstream(?:\?(?!\.)|\/here)|\b(?:EventSource|WebSocket)\b/.test(withoutComments(fs.readFileSync(path.join(ROOT, file), 'utf8')));
  assert.ok(isAnotherWay(CHANNEL), 'it would be found');
  assert.deepEqual(others.filter(isAnotherWay), []);
});

test('what is inside of a panel is known to panels only', () => {
  const inside = file => file.startsWith('frontend/panels/') && file !== 'frontend/panels/index.js';
  for (const file of filesOf('frontend').filter(one => !one.startsWith('frontend/panels/'))) {
    assert.deepEqual(importedBy(file).filter(inside), [], file);
  }
});

test('the engine of the effects is built from below: helpers, then blocks, then recipes', () => {
  const MAY_USE = { lib: [], blocks: ['lib'], recipes: ['lib', 'blocks'], hearing: [] };
  for (const [folder, others] of Object.entries(MAY_USE)) {
    for (const file of filesOf(`effects/engine/${folder}`)) {
      const used = importedBy(file).map(name => /^effects\/engine\/(\w+)\//.exec(name)?.[1]);
      assert.deepEqual(
        used.filter(name => name && name !== folder && !others.includes(name)),
        [],
        file,
      );
    }
  }
});

test('what the browser and Node share needs neither of them', () => {
  for (const file of PROGRAM.filter(one => ['shared', 'effects'].includes(lineOf(PARTS, one)))) {
    assert.deepEqual(
      importsOf(file).filter(isBuiltin),
      [],
      file,
    );
    const text = withoutComments(fs.readFileSync(path.join(ROOT, file), 'utf8'));
    assert.doesNotMatch(text, /\b(?:document|window|localStorage|process)\s*[.[]/, file);
  }
});

test('what starts programs or listens at a port is a .real.js test, and does not run beside forty others', () => {
  const REAL =
    /child_process|node:dgram|node:net|help\/(?:run-server|made-up-tree|fake-(?:govee|wled|ddp|dmx)|pretended-lights|driver-contract)\.js|server\/shows\/own-effects\.js/;
  const quick = filesOf('tests').filter(file => file.endsWith('.test.js'));
  for (const file of quick) {
    const real = importsOf(file).filter(name => REAL.test(name));
    assert.deepEqual(real, [], `${file}: call it .real.js, or move these tests to one`);
  }
});
