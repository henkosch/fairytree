/* The packages of others that the server needs: package.json names them, and npm puts them into node_modules. This is asked
 * before the rest of the server is there, so nothing here can need one of them. */
import { execFile, exec } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { patiently } from './storage/atomic-files.js';

export const ROOT = path.join(import.meta.dirname, '..');
/** Gets just what package-lock.json says, and runs nothing of it. */
export const GET_PACKAGES = 'npm ci --omit=dev --ignore-scripts';
/** What the server imports. */
export const USED = ['ajv/dist/2020.js', 'fastify'];
const IN_USE = path.join(ROOT, 'node_modules');
/** Folders in which they are put together. One that is so old was left by somebody who was interrupted. */
const BESIDE = '.packages-', LEFT_MS = 3600e3;

const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
/** Whether all of them are in a folder, in just the versions of package-lock.json: with those this program was tried. */
function areAllIn(folder) {
  const { packages } = read(path.join(ROOT, 'package-lock.json'));
  return Object.entries(packages).every(([place, { version, dev, optional }]) => {
    if (!place || dev || optional) return true;
    try {
      return read(path.join(folder, place, 'package.json')).version === version;
    } catch (e) {
      return false;                      // it is not there, or only a part of it
    }
  });
}
/** Whether the server can use them. */
export async function arePackagesFine() {
  if (!areAllIn(ROOT)) return false;
  try {
    for (const name of USED) await import(name);
    return true;
  } catch (e) {
    return false;                        // something in them is damaged
  }
}
/** The same for those that came after this program had looked: it keeps what it has found once. */
const areNewOnesFine = () => {
  const ask = `import(${JSON.stringify(import.meta.url)}).then(({ arePackagesFine }) => arePackagesFine()).then(isFine => process.exit(isFine ? 0 : 1))`;
  return promisify(execFile)(process.execPath, ['-e', ask], { cwd: ROOT, windowsHide: true }).then(() => true, () => false);
};

const OFFLINE = /^(ENOTFOUND|EAI_AGAIN|ECONN\w+|ETIMEDOUT|ENETUNREACH|EHOSTUNREACH|ERR_SOCKET_TIMEOUT)$/;
const CLOSED = /^(EPERM|EACCES|EROFS)$/;
/** Why something did not work, for people. `where` could not be written into. */
function reasonFor(code, where, otherwise) {
  if (OFFLINE.test(code)) return `the internet cannot be reached (${code})`;
  if (CLOSED.test(code)) return `nothing may be written into ${where} (${code})`;
  return code === 'ENOSPC' ? 'the disk is full' : otherwise;
}
/** Resolves to why npm could not do it, or ''. */
async function callNpm(folder, { uid, gid, home }) {
  // It is usually beside Node, also where the way to it is not known, as in a service.
  const PATH = [process.env.PATH, path.dirname(process.execPath)].join(path.delimiter);
  const env = { ...process.env, PATH, ...(uid && { HOME: home }) };
  try {
    await promisify(exec)(`${GET_PACKAGES} --no-audit --no-fund --fetch-retries=1`, {
      cwd: folder, env, windowsHide: true, ...(uid && { uid, gid }),
    });
    return '';
  } catch ({ message, stderr = '' }) {
    const [, code] = /^npm \S+ code (\S+)/m.exec(stderr) ?? [];
    const said = (stderr || message).trim().split(/\r?\n/).slice(0, 3).join(' ');
    return reasonFor(code, "the folders of npm", `npm said: ${said}`);
  }
}
/** The new ones take the place of the old ones, or everything stays as it was. */
function exchange(fresh, aside) {
  const isThere = fs.existsSync(IN_USE);
  if (isThere) patiently(() => fs.renameSync(IN_USE, aside));
  try {
    patiently(() => fs.renameSync(fresh, IN_USE));
  } catch (e) {
    if (isThere) fs.renameSync(aside, IN_USE);
    throw e;
  }
}
function drop(folder) {
  try {
    fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
  } catch (e) { /* somebody still reads it: the next time */ }
}
function dropThoseLeft() {
  const all = fs.readdirSync(ROOT).filter(name => name.startsWith(BESIDE)).map(name => path.join(ROOT, name));
  all.filter(folder => Date.now() - fs.statSync(folder).mtimeMs > LEFT_MS).forEach(drop);
}

/** Fetches them from the internet, into a folder beside those in use: npm would take these away first, and without the
 * internet none would be left. `owner`, { uid, gid, home }, only if root does it for somebody else.
 * Resolves to why that did not work, or ''. */
export async function getPackages(owner = {}) {
  let beside = null;
  try {
    dropThoseLeft();
    beside = fs.mkdtempSync(path.join(ROOT, BESIDE));
    const needed = ['package.json', 'package-lock.json', '.npmrc'].filter(file => fs.existsSync(path.join(ROOT, file)));
    for (const file of needed) fs.copyFileSync(path.join(ROOT, file), path.join(beside, file));
    if (owner.uid) for (const file of ['.', ...needed]) fs.chownSync(path.join(beside, file), owner.uid, owner.gid);
    const why = await callNpm(beside, owner);
    if (why) return why;
    if (!areAllIn(beside)) return 'npm did not bring all of them';
    exchange(path.join(beside, 'node_modules'), path.join(beside, 'old'));
  } catch (e) {
    return reasonFor(e.code, 'the folder of the program', e.message);
  } finally {
    if (beside) drop(beside);
  }
  return await areNewOnesFine() ? '' : 'the new ones cannot be used either';
}
