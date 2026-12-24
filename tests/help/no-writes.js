/* Loaded into the server before anything else (NODE_OPTIONS): nothing can be written into the folder NO_WRITES.
 * HOW_NOT is why: `full`, the disk is, so no file can grow and none be made; or `held`, another program has all files
 * that were there at the start, so none of them can be replaced or deleted. A folder without the right to write
 * would do as well, but not for root, who runs the tests in a container. */
import fs from 'node:fs';
import path from 'node:path';

const { NO_WRITES: folder, HOW_NOT: how } = process.env;
// Only the server itself writes there: its players and the sandbox are left alone.
delete process.env.NODE_OPTIONS;

const nameOf = file => path.relative(folder, path.resolve(String(file)));
const isInside = file => !nameOf(file).startsWith('..');
const isThere = file => fs.statSync(file, { throwIfNoEntry: false }) !== undefined;
const held = new Set(fs.readdirSync(folder, { recursive: true }));

/** `fails(...given)` returns the file for which it is an error, or nothing. */
function guard(name, code, fails) {
  const real = fs[name];
  fs[name] = (...given) => {
    const file = fails(...given);
    if (file === undefined || !isInside(file)) return real(...given);
    throw Object.assign(new Error(`${code}: no writes, ${name} '${file}'`), { code });
  };
}
const isPath = file => typeof file !== 'number';
if (how === 'full') {
  guard('openSync', 'ENOSPC', (file, flags = 'r') => (flags === 'r' ? undefined : file));
  for (const name of ['writeFileSync', 'appendFileSync']) guard(name, 'ENOSPC', file => (isPath(file) ? file : undefined));
  guard('mkdirSync', 'ENOSPC', file => (isThere(file) ? undefined : file));
  guard('copyFileSync', 'ENOSPC', (from, to) => to);
} else {
  const ifHeld = file => (isPath(file) && held.has(nameOf(file)) ? file : undefined);
  guard('openSync', 'EPERM', (file, flags = 'r') => (flags === 'r' ? undefined : ifHeld(file)));
  guard('renameSync', 'EPERM', (from, to) => ifHeld(from) ?? ifHeld(to));
  guard('rmSync', 'EPERM', ifHeld);
  guard('copyFileSync', 'EPERM', (from, to) => ifHeld(to));
}
