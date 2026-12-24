/* The documents: those for people who use the program are in English and in
 * Hungarian, built alike, and no link leads nowhere. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { forHomeAssistant } from '../tools/lib/changelog.js';

const ROOT = path.join(import.meta.dirname, '..');
const PARTS = ['effects', 'frontend', 'player', 'server', 'shared'];
/** For those who write code; English is enough. */
const FOR_PROGRAMMERS = [
  'CHANGELOG.md',
  'AGENTS.md',
  'CLAUDE.md',
  'docs/architecture.md',
  'docs/architecture/decisions.md',
  'docs/drivers.md',
  'docs/releasing.md',
  'tools/README.md',
  ...PARTS.map(folder => `${folder}/README.md`),
];
const CONTRACTS = 'docs/contracts';

const documentsIn = folder =>
  fs
    .readdirSync(path.join(ROOT, folder))
    .filter(name => name.endsWith('.md'))
    .map(name => path.posix.join(folder, name));
const documents = ['', 'docs', 'docs/architecture', CONTRACTS, 'tools', ...PARTS].flatMap(documentsIn);
const needsTwin = file => !FOR_PROGRAMMERS.includes(file) && !file.startsWith(CONTRACTS);
const read = file =>
  fs
    .readFileSync(path.join(ROOT, file), 'utf8')
    .replace(/^(```|~~~)[^]*?^\1/gm, '')
    .replace(/^(?: {4}|\t).*$/gm, '');
const twin = file => file.replace(/(\.hu)?\.md$/, (_, hu) => (hu ? '.md' : '.hu.md'));
const headings = file =>
  [...read(file).matchAll(/^(#+)\s+(.+?)\s*$/gm)].map(([, level, text]) => ({ level: level.length, text }));
/** As GitHub names them for links. */
const anchors = file =>
  headings(file).map(h =>
    h.text
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s_-]/gu, '')
      .replace(/\s/g, '-'),
  );
const links = file =>
  [
    ...read(file)
      .replace(/`[^`\n]*`/g, '')
      .matchAll(/\]\(<?([^)\s>]+)>?(?:\s+"[^"]*")?\)/g),
  ]
    .map(m => m[1])
    .filter(to => !/^[a-z]+:/i.test(to));

for (const file of documents) {
  if (needsTwin(file))
    test(`${file} has its twin in the other language`, () => {
      const other = twin(file);
      assert.ok(documents.includes(other), `${other} is missing`);
      assert.deepEqual(
        headings(other).map(h => h.level),
        headings(file).map(h => h.level),
        `not the same headings:\n${headings(file)
          .map(h => h.text)
          .join('\n')}\n---\n${headings(other)
          .map(h => h.text)
          .join('\n')}`,
      );
      assert.ok(links(file).includes(path.basename(other)), `no link to ${other}`);
    });

  test(`the links in ${file} lead somewhere`, () => {
    for (const link of links(file)) {
      const [to, anchor] = link.split('#');
      const target = to ? path.posix.join(path.posix.dirname(file), decodeURIComponent(to)) : file;
      assert.ok(fs.existsSync(path.join(ROOT, target)), link);
      if (anchor) assert.ok(anchors(target).includes(decodeURIComponent(anchor)), `${link}: there is no such heading`);
      // From a Hungarian text on to Hungarian ones; only the switch at the top leads across.
      if (file.endsWith('.hu.md') && target !== twin(file) && target.endsWith('.md') && !target.endsWith('.hu.md'))
        assert.ok(!documents.includes(twin(target)), `${link}: there is a Hungarian one`);
    }
  });
}

test('what a part of the program is can be read in a minute', () => {
  for (const folder of PARTS) {
    const text = fs.readFileSync(path.join(ROOT, folder, 'README.md'), 'utf8').trimEnd();
    assert.ok(text.split('\n').length <= 15, `${folder}/README.md`);
  }
});

test('the changelog begins with the version the program says it has, after what is not released yet', () => {
  const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.match(
    headings('CHANGELOG.md').find(h => h.level === 2 && h.text !== 'Unreleased').text,
    new RegExp(`^${version.replaceAll('.', '\\.')} `),
  );
});

test('Home Assistant shows the changes of every released version, as our changelog has them', () => {
  const shown = fs.readFileSync(path.join(ROOT, 'packaging/homeassistant/CHANGELOG.md'), 'utf8').replaceAll('\r\n', '\n');
  const ours = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8');
  assert.ok(shown === forHomeAssistant(ours), 'CHANGELOG.md is another one: npm run changelog');
  const example = forHomeAssistant(
    '# Changelog\n\n## 1.2.0 (not released yet)\n\n- Soon.\n\n## 1.1.0 (1 May 2027)\n\n- [New](docs/a.md#b), [out](https://x.org).\n\n## 1.0.0 (x)\n\n- Old.\n',
  );
  assert.ok(!example.includes('Soon'));
  assert.match(example, /\[New\]\(https:\/\/github\.com\/[\w/-]+\/docs\/a\.md#b\), \[out\]\(https:\/\/x\.org\)/);
  // How Home Assistant finds what is new for somebody who has 1.0.0.
  const [news] = /^#* 1\.1\.0\n(?:^(?!#* 1\.0\.0).*\n)*/m.exec(example);
  assert.ok(news.includes('New') && !news.includes('Old'));
});

test('the app for Home Assistant has the version of the program', () => {
  const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const app = fs.readFileSync(path.join(ROOT, 'packaging/homeassistant/config.yaml'), 'utf8');
  assert.match(app, new RegExp(`^version: "${version.replaceAll('.', '\\.')}"$`, 'm'));
});

test('the table of the tools has every one of them, and no other', () => {
  const { scripts } = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const text = fs.readFileSync(path.join(ROOT, 'tools/README.md'), 'utf8');
  const named = [...text.matchAll(/^\| `([^`]+)`/gm)].map(([, call]) => {
    const [, script] = /^npm run ([\w-]+)/.exec(call) ?? [];
    return path.basename((script ? scripts[script] : call).split(' ').at(-1));
  });
  const there = fs.readdirSync(path.join(ROOT, 'tools')).filter(name => /\.(?:js|wsf)$/.test(name));
  assert.deepEqual(named.sort(), there.sort());
});

test('in both languages the page on security says of the same port when it is open', () => {
  /** What is said under the heading with this number. */
  const under = (file, number) => read(file).split(/^## /m)[number];
  const inEnglish = read('docs/security.md').match(/^## .*$/gm);
  const other = inEnglish.indexOf('## Other light programs') + 1;
  const microphone = inEnglish.indexOf('## A separate microphone device') + 1;
  for (const [file, bars] of [['docs/security.md', /\bbars\b/], ['docs/security.hu.md', /\bsávok\b/]]) {
    assert.match(under(file, microphone), bars, file);
    assert.doesNotMatch(under(file, other), bars, file);
  }
});
