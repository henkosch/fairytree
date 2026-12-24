/* Which part may use which. A wrong import is found here
 * and not by somebody whose tree stays dark. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.join(import.meta.dirname, '..');
/** A folder, and the folders its files may import from besides itself: the table
 * "Who may use whom" in the document, so that there is only one. */
const MAY_USE = tableOf('docs/architecture.md', '## Who may use whom');
/** These run in the browser and in Node, so they may only use the language itself. */
const EVERYWHERE = ['shared', 'effects'];

function tableOf(file, heading) {
  const chapter = fs.readFileSync(path.join(ROOT, file), 'utf8').split(heading)[1].split(/^## /m)[0];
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
const withoutComments = text => text.replace(/\/\*[\s\S]*?\*\/|(?<=^|\s)\/\/.*$/gm, '');
function importsOf(file) {
  const text = withoutComments(fs.readFileSync(path.join(ROOT, file), 'utf8'));
  return [...text.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)'([^']+)'/g)].map(([, name]) => name);
}
/** The part a file belongs to: the innermost folder that has a line of its own. */
function folderOf(file) {
  const folders = Object.keys(MAY_USE).filter(folder => file.startsWith(folder + '/'));
  return folders.sort((a, b) => b.length - a.length)[0] ?? file.split('/').slice(0, 2).join('/');
}
const importedBy = file =>
  importsOf(file)
    .filter(name => name.startsWith('.'))
    .map(name => path.posix.join(path.posix.dirname(file), name));

test('the document has a line for every part', () => {
  const parts = [
    'effects',
    'effects/music',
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
    'player/drivers',
    'server',
    'server/scan',
    'shared',
    'shared/locales',
    'shared/node',
    'shared/trees',
  ];
  assert.deepEqual(Object.keys(MAY_USE).sort(), parts);
});

test('every part uses only what it may', () => {
  for (const [folder, others] of Object.entries(MAY_USE)) {
    for (const file of filesOf(folder).filter(one => folderOf(one) === folder)) {
      for (const imported of importedBy(file)) {
        const from = folderOf(imported);
        assert.ok(from === folder || others.includes(from), `${file}: ${folder} may not use ${imported}`);
      }
    }
  }
});

test('what is inside of a panel is known to panels only', () => {
  const inside = file => file.startsWith('frontend/panels/') && file !== 'frontend/panels/index.js';
  for (const file of filesOf('frontend').filter(one => !one.startsWith('frontend/panels/'))) {
    assert.deepEqual(importedBy(file).filter(inside), [], file);
  }
});

test('effects are built from below: helpers, then blocks, then recipes', () => {
  const MAY_USE_INSIDE = { lib: [], blocks: ['lib', 'helpers'], recipes: ['lib', 'helpers', 'blocks'] };
  for (const [folder, others] of Object.entries(MAY_USE_INSIDE)) {
    for (const file of filesOf(`effects/${folder}`)) {
      const inside = importsOf(file)
        .map(name => /^\.\.\/(?!\.)([\w-]+)/.exec(name)?.[1])
        .filter(Boolean);
      assert.deepEqual(
        inside.filter(name => !others.includes(name)),
        [],
        file,
      );
    }
  }
});

test('what the browser and Node share needs neither of them', () => {
  for (const file of EVERYWHERE.flatMap(filesOf).filter(one => folderOf(one) !== 'shared/node')) {
    assert.deepEqual(
      importsOf(file).filter(name => name.startsWith('node:')),
      [],
      file,
    );
    const text = withoutComments(fs.readFileSync(path.join(ROOT, file), 'utf8'));
    assert.doesNotMatch(text, /\b(?:document|window|localStorage|process)\s*[.[]/, file);
  }
});

test('what starts programs or listens at a port is a .real.js test, and does not run beside forty others', () => {
  const REAL =
    /child_process|node:dgram|node:net|help\/(?:run-server|made-up-tree|fake-(?:govee|wled|ddp|dmx)|pretended-lights|driver-contract)\.js|server\/own-effects\.js/;
  const quick = filesOf('tests').filter(file => file.endsWith('.test.js'));
  for (const file of quick) {
    const real = importsOf(file).filter(name => REAL.test(name));
    assert.deepEqual(real, [], `${file}: call it .real.js, or move these tests to one`);
  }
});
