/* Which part may use which (docs/architecture.md). A wrong import is found here
 * and not by somebody whose tree stays dark. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.join(import.meta.dirname, '..');
/** A folder, and the folders its files may import from besides itself. */
const MAY_USE = {
  common: [],
  drivers: [],
  scan: ['common', 'web/shared', 'web/effects', 'web/trees'],
  player: ['common', 'drivers', 'web/shared', 'web/effects', 'web/trees'],
  server: ['common', 'drivers', 'player', 'scan', 'web/shared', 'web/effects', 'web/trees'],
  'web/trees': ['web/effects'],
  'web/effects': ['web/trees'],
  'web/shared': ['web/effects', 'web/trees', 'web/locales'],
  'web/locales': [],
  'web/app': ['web/shared', 'web/effects', 'web/trees', 'web/locales', 'web/vendor'],
};
/** These run in the browser and in Node, so they may only use the language itself. */
const EVERYWHERE = ['web/shared', 'web/effects', 'web/trees'];

const filesOf = folder => fs.readdirSync(path.join(ROOT, folder), { recursive: true })
  .map(file => `${folder}/${String(file).replaceAll('\\', '/')}`)
  .filter(file => file.endsWith('.js'));
const withoutComments = text => text.replace(/\/\*[\s\S]*?\*\/|(?<=^|\s)\/\/.*$/gm, '');
function importsOf(file) {
  const text = withoutComments(fs.readFileSync(path.join(ROOT, file), 'utf8'));
  return [...text.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)'([^']+)'/g)].map(([, name]) => name);
}
const folderOf = file => Object.keys(MAY_USE).find(folder => file.startsWith(folder + '/')) ?? file.split('/').slice(0, 2).join('/');

test('every part uses only what it may', () => {
  for (const [folder, others] of Object.entries(MAY_USE)) {
    for (const file of filesOf(folder)) {
      for (const name of importsOf(file).filter(one => one.startsWith('.'))) {
        const from = folderOf(path.posix.join(path.posix.dirname(file), name));
        assert.ok(from === folder || others.includes(from), `${file} imports ${name}: ${folder} may not use ${from}`);
      }
    }
  }
});

test('what the browser and Node share needs neither of them', () => {
  for (const file of EVERYWHERE.flatMap(filesOf)) {
    assert.deepEqual(importsOf(file).filter(name => name.startsWith('node:')), [], file);
    const text = withoutComments(fs.readFileSync(path.join(ROOT, file), 'utf8'));
    assert.doesNotMatch(text, /\b(?:document|window|localStorage|process)\s*[.[]/, file);
  }
});
