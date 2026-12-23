/* Imported by a test, this makes the clock of every player it starts jump an
 * hour every second, forward and back: nothing on the tree may show it. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after } from 'node:test';
import { pathToFileURL } from 'node:url';

const file = path.join(os.tmpdir(), `tree-wild-clock-${process.pid}.mjs`);
fs.writeFileSync(
  file,
  `const real = Date.now;
const began = real();
Date.now = () => {
  const now = real();
  const isOddSecond = Math.floor((now - began) / 1000) % 2;
  return isOddSecond ? now + 3600e3 : now;
};`,
);
process.env.NODE_OPTIONS = `--import=${pathToFileURL(file).href}`;
after(() => fs.rmSync(file, { force: true }));
