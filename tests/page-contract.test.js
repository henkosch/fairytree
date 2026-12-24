/* What the panels get of the page is what the document promises
 * (frontend/shell/panel-api.js, docs/contracts/page.md). */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.join(import.meta.dirname, '..');
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
const { openPanelApi } = await import('../frontend/shell/panel-api.js');

/** Something that has every member that is asked for: a function that returns nothing. */
const anything = () => new Proxy({}, { get: () => () => {} });
const PARTS = [
  'realTree',
  'picture',
  'current',
  'screenOwner',
  'sound',
  'navigation',
  'side',
  'sheet',
  'editing',
  'sharing',
  'links',
  'does',
];
const page = openPanelApi({
  ...Object.fromEntries(PARTS.map(name => [name, anything()])),
  codeOnTree() {},
  watchShow() {},
});

const isGroup = member => typeof member === 'object';
/** The names of all functions, those of a group with its name before them. */
function membersOf(object, before = '') {
  const names = [];
  for (const [name, member] of Object.entries(object)) {
    if (isGroup(member)) names.push(...membersOf(member, `${name}.`));
    else names.push(before + name);
  }
  return names;
}

test('every member of the page is in the table, and nothing else is', () => {
  const text = fs.readFileSync(path.join(ROOT, 'docs', 'contracts', 'page.md'), 'utf8');
  const [, table] = /\| `page\.` \|[^\n]*\n([^]*?)\n\s*\n/.exec(text);
  const rows = table.split('\n').map(row => row.split('|')[1]);
  const promised = rows.flatMap(cell => [...cell.matchAll(/`([\w.]+)\(/g)].map(([, name]) => name));
  assert.deepEqual(promised.toSorted(), membersOf(page).toSorted());
});

test('panels use only what there is', () => {
  const folder = path.join(ROOT, 'frontend');
  const known = new Set([...membersOf(page), ...Object.keys(page)]);
  const isKnown = name => known.has(name) || !isGroup(page[name.split('.')[0]] ?? {});
  const files = fs
    .readdirSync(folder, { recursive: true })
    .map(String)
    .filter(file => file.endsWith('.js') && !file.startsWith('vendor'));
  for (const file of files) {
    const code = fs.readFileSync(path.join(folder, file), 'utf8').replace(/\/\*[^]*?\*\/|\/\/.*$/gm, '');
    for (const [, name] of code.matchAll(/(?<![\w/-]|\w\.)page\.(\w+(?:\.\w+)?)/g)) {
      assert.ok(isKnown(name), `${file}: page.${name}`);
    }
  }
});
