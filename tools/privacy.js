#!/usr/bin/env node
/* Looks for home addresses and device names in every file of the repository
 * and in its whole history, before anything is pushed.
 *
 *   npm run privacy
 *
 * Words of your own (names, hosts, ids), one per line in .private-words, are
 * looked for too. That file stays on your machine.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.join(import.meta.dirname, '..');
const git = (...args) => execFileSync('git', args, { cwd: ROOT, maxBuffer: 1 << 30 }).toString('latin1');

// Addresses for documents: 192.0.2.x, 198.51.100.x and 203.0.113.x belong to nobody.
const PATTERNS = {
  'home network address': /\b(?:192\.168|10\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}\b/,
  'device address (MAC)': /\b(?!(?:00:){5}00|(?:aa:bb:cc|11:22:33))(?:[0-9a-f]{2}:){5,7}[0-9a-f]{2}\b/i,
  'e-mail address':
    /\b[\w.+-]+@(?!users\.noreply\.github\.com|anthropic\.com|example\.(?:com|org))[\w-]+\.(?:[a-z]{2,6})\b/i,
  'user folder': /(?:[A-Z]:[\\/]Users[\\/]|\/home\/(?!node|pi|user|tree)|\/Users\/)[a-z]\w+/,
  'phone video name': /\bIMG_\d{4}\b/,
};
const own = path.join(ROOT, '.private-words');
if (fs.existsSync(own))
  for (const word of fs
    .readFileSync(own, 'utf8')
    .split(/\r?\n/)
    .map(w => w.trim())
    .filter(Boolean))
    PATTERNS[`private word "${word}"`] = new RegExp(
      `(?<![a-z0-9])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z0-9])`,
      'i',
    );

let found = 0;
const look = (where, text) => {
  for (const [what, pattern] of Object.entries(PATTERNS)) {
    const hit = pattern.exec(text);
    if (hit) {
      found++;
      console.error(`${where}: ${what}: ${hit[0]}`);
    }
  }
};
const SHIPPED = /^web\/vendor\//; // third-party files carry their authors' addresses
for (const file of git('ls-files', '--cached', '--others', '--exclude-standard').trim().split('\n'))
  if (fs.existsSync(path.join(ROOT, file)) && !SHIPPED.test(file))
    look(file, fs.readFileSync(path.join(ROOT, file), 'latin1'));

let commits = [];
try {
  commits = git('rev-list', '--all').trim().split('\n').filter(Boolean);
} catch (e) {
  /* no commit yet */
}
for (const c of commits) {
  look(`commit ${c.slice(0, 8)}`, git('show', '-s', '--format=%an <%ae> %cn <%ce>%n%B', c));
  const added = git('show', '--format=', '--unified=0', '--no-color', c, '--', '.', ':!web/vendor')
    .split('\n')
    .filter(l => l.startsWith('+'))
    .join('\n');
  look(`change ${c.slice(0, 8)}`, added);
}
console.log(found ? `${found} finding(s)` : `nothing private in the files and ${commits.length} commits`);
process.exitCode = found ? 1 : 0;
