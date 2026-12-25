#!/usr/bin/env node
/* Looks for home addresses, device names, keys and tokens in every file of the repository
 * and in its whole history, before anything is pushed: in every version of every file that
 * any branch or tag still leads to, pictures and videos too, and in what the commits say.
 *
 * Who wrote a commit counts until it is pushed. Those that others have sent have the address they chose.
 *
 *   npm run privacy                      this repository
 *   node tools/privacy.js FOLDER         another one
 *
 * Words of your own (names, hosts, ids), one per line in .private-words, are
 * looked for too. That file stays on your machine. What is found is not printed, only
 * where it is and how it begins: the output may be read by others.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(process.argv[2] ?? path.join(import.meta.dirname, '..'));
const MOST = 2 ** 31 - 1;
const gitBytes = (args, input) => execFileSync('git', args, { cwd: ROOT, maxBuffer: MOST, input });
const git = (...args) => gitBytes(args).toString('utf8');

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
  'place of a photograph': /Exif\0\0[^]{0,4000}GPS(?:Latitude|Longitude|Position)/,
  'private key': /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----/,
  'token of GitHub': /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_\w{50,})/,
  'token of another service': new RegExp([
    'AKIA[0-9A-Z]{16}', 'AIza[\\w-]{35}', 'glpat-[\\w-]{20,}', 'npm_[A-Za-z0-9]{36}', 'xox[abeoprs]-[\\w-]{10,}',
    'sk-(?:ant-|proj-)?[\\w-]{32,}', 'hf_[A-Za-z0-9]{30,}', 'dckr_pat_[\\w-]{20,}',
  ].map(one => `\\b${one}`).join('|')),
  // Home Assistant's tokens are of this kind.
  'signed token (JWT)': /\beyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{20,}/,
  'password in an address': /\b[a-z][a-z0-9+.-]*:\/\/(?!USER|NAME)[^\s/:@'"`<>{}$]+:(?!PASSWORD)[^\s/@'"`<>{}$]{3,}@/i,
};
const PRIVATE_WORDS = path.join(ROOT, '.private-words');
/** What others have written, with the addresses they chose to have in it. In older commits it is in web/. */
const VENDORS = ['frontend/vendor/', 'web/vendor/'];

function ownPatterns() {
  if (!fs.existsSync(PRIVATE_WORDS)) return {};
  const words = fs.readFileSync(PRIVATE_WORDS, 'utf8').split(/\r?\n/);
  const patternOf = word => {
    const literally = word.normalize('NFC').replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
    return new RegExp(`(?<![\\p{L}\\p{N}])${literally}(?![\\p{L}\\p{N}])`, 'iu');
  };
  return Object.fromEntries(
    words
      .map(word => word.trim())
      .filter(Boolean)
      .map((word, i) => [`private word in line ${i + 1}`, patternOf(word)]),
  );
}
const patterns = { ...PATTERNS, ...ownPatterns() };

let findings = 0;
/** So much of it that its owner knows what it is, and nobody else. */
const hidden = found => `${found.slice(0, 2)}… (${found.length} characters)`;
function look(where, text) {
  // An accent can be written in two ways.
  const normal = text.normalize('NFC');
  for (const [what, pattern] of Object.entries(patterns)) {
    const [found] = pattern.exec(normal) ?? [];
    if (!found) continue;
    findings++;
    console.error(`${where}: ${what}: ${hidden(found)}`);
  }
}
const isOurs = file => !VENDORS.some(folder => file.startsWith(folder));
function lookAtFiles() {
  for (const file of git('ls-files', '-z', '--cached', '--others', '--exclude-standard').split('\0').filter(Boolean)) {
    const place = path.join(ROOT, file);
    // One that was deleted a moment ago is still on the list.
    if (fs.existsSync(place) && isOurs(file)) look(file, fs.readFileSync(place, 'utf8'));
  }
}

/** Everything any branch or tag leads to: [{ id, file }], commits and folders without a file. */
function allObjects() {
  const lines = git('rev-list', '--objects', '--all').split('\n').filter(Boolean);
  return lines.map(line => ({ id: line.slice(0, 40), file: line.slice(41) }));
}
/** The commits that some other repository has already. */
const sent = new Set(git('rev-list', '--remotes').split('\n').filter(Boolean));
/** A commit without the lines that say who wrote it, signed it off or helped. */
const withoutPeople = text => text.replace(/^(?:author|committer|tagger|[\w-]+-by:) .*$/gim, '');
/** Calls each(object, type, bytes) for all of them, some hundred at a time. */
function readAll(objects, each) {
  for (let from = 0; from < objects.length; from += AT_ONCE) {
    const some = objects.slice(from, from + AT_ONCE);
    const bytes = gitBytes(['cat-file', '--batch'], some.map(({ id }) => id).join('\n') + '\n');
    let at = 0;
    for (const object of some) {
      const end = bytes.indexOf(10, at), [, type, size] = bytes.toString('latin1', at, end).split(' ');
      each(object, type, bytes.subarray(end + 1, end + 1 + Number(size)));
      at = end + 2 + Number(size);
    }
  }
}
const AT_ONCE = 200;

lookAtFiles();
const counted = { commit: 0, tag: 0, blob: 0 };
readAll(allObjects(), ({ id, file }, type, bytes) => {
  if (!(type in counted) || !isOurs(file)) return;
  counted[type]++;
  const text = bytes.toString('utf8');
  if (type === 'blob') look(`${file} (version ${id.slice(0, 8)})`, text);
  else look(`${type} ${id.slice(0, 8)}`, sent.has(id) ? withoutPeople(text) : text);
});
const all = `the files, ${counted.commit} commits and ${counted.blob} versions of files`;
console.log(findings ? `${findings} finding(s) in ${all}` : `nothing private in ${all}`);
process.exitCode = findings ? 1 : 0;
