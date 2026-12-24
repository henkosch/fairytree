/* The packages of others that the server needs: package.json names them, and npm puts them into node_modules. Nothing in
 * this file needs one of them. */
import fs from 'node:fs';
import path from 'node:path';

export const ROOT = path.join(import.meta.dirname, '..');
/** Gets just what package-lock.json says, and runs nothing of it. */
export const GET_PACKAGES = 'npm ci --omit=dev --ignore-scripts';

function read(file) {
  try {
    return JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'));
  } catch (e) {
    return {};
  }
}
/** Whether all of them are there, in just the versions of package-lock.json: with those this program was tried. npm notes
 * what it has put there when it is done. */
export function arePackagesThere() {
  const wanted = Object.entries(read('package-lock.json').packages), { packages: there = {} } = read('node_modules/.package-lock.json');
  return wanted.every(([place, { version, dev, optional }]) => (
    !place || dev || optional || there[place]?.version === version
  ));
}
