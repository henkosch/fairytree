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

// Addresses for documents: 192.0.2.x, 198.51.100.x and 203.0.113.x belong to nobody. The names of the ranges
// kept for home networks (RFC 1918) say nothing about anybody's home either.
// 172.30.32.x and 172.30.33.x are the same inside every Home Assistant.
const PATTERNS = {
  'home network address': /\b(?!172\.30\.3[23]\.|(?:10\.0|172\.16|192\.168)\.0\.0\b)(?:192\.168|10\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}\b/,
  'device address (MAC)': /\b(?!(?:00:){5}00|(?:aa:bb:cc|11:22:33))(?:[0-9a-f]{2}:){5,7}[0-9a-f]{2}\b/i,
  'e-mail address':
    /\b[\w.+-]+@(?!users\.noreply\.github\.com|anthropic\.com|example\.(?:com|org))[\w-]+\.(?:[a-z]{2,6})\b/i,
  'user folder': /(?:[A-Z]:[\\/]Users[\\/]|\/home\/(?!node|pi|user|tree)|\/Users\/)[a-z]\w+/,
  'phone video name': /\bIMG_\d{4}\b/,
};
const PRIVATE_WORDS = path.join(ROOT, '.private-words');
/** What others have written, with the addresses they chose to have in it. */
const VENDOR = 'web/vendor';

function ownPatterns() {
  if (!fs.existsSync(PRIVATE_WORDS)) return {};
  const words = fs.readFileSync(PRIVATE_WORDS, 'utf8').split(/\r?\n/);
  const patternOf = word => {
    const literally = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?<![a-z0-9])${literally}(?![a-z0-9])`, 'i');
  };
  return Object.fromEntries(
    words
      .map(word => word.trim())
      .filter(Boolean)
      .map(word => [`private word "${word}"`, patternOf(word)]),
  );
}
const patterns = { ...PATTERNS, ...ownPatterns() };

let findings = 0;
function look(where, text) {
  for (const [what, pattern] of Object.entries(patterns)) {
    const [found] = pattern.exec(text) ?? [];
    if (!found) continue;
    findings++;
    console.error(`${where}: ${what}: ${found}`);
  }
}
function lookAtFiles() {
  for (const file of git('ls-files', '--cached', '--others', '--exclude-standard').trim().split('\n')) {
    const place = path.join(ROOT, file);
    // One that was deleted a moment ago is still on the list.
    if (fs.existsSync(place) && !file.startsWith(`${VENDOR}/`)) look(file, fs.readFileSync(place, 'latin1'));
  }
}
function allCommits() {
  try {
    return git('rev-list', '--all').trim().split('\n').filter(Boolean);
  } catch (e) {
    return []; // none yet
  }
}
function lookAtCommit(commit) {
  const short = commit.slice(0, 8);
  look(`commit ${short}`, git('show', '-s', '--format=%an <%ae> %cn <%ce>%n%B', commit));
  const change = git('show', '--format=', '--unified=0', '--no-color', commit, '--', '.', `:!${VENDOR}`);
  const added = change.split('\n').filter(line => line.startsWith('+'));
  look(`change ${short}`, added.join('\n'));
}

lookAtFiles();
const commits = allCommits();
commits.forEach(lookAtCommit);
console.log(findings ? `${findings} finding(s)` : `nothing private in the files and ${commits.length} commits`);
process.exitCode = findings ? 1 : 0;
