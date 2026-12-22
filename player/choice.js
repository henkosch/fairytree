/* What the tree shows: one small file with an effect's name, or 'stop'.
 * The server writes it, the players read it. Its time is the effect's start,
 * the same for both strings.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CHOICE = path.join(os.tmpdir(), 'magic-fairy-tree-show.txt');

export const chosen = () => { try { return fs.readFileSync(CHOICE, 'utf8').trim(); } catch (e) { return ''; } };
/** When it was chosen, in seconds. */
export const chosenAt = () => { try { return fs.statSync(CHOICE).mtimeMs / 1000; } catch (e) { return Date.now() / 1000; } };

export function choose(name) {
  // Windows refuses to replace the file while a player is reading it: try
  // again a few times, then just write it in place.
  fs.writeFileSync(CHOICE + '.tmp', name);
  for (let tries = 0; tries < 20; tries++) {
    try { fs.renameSync(CHOICE + '.tmp', CHOICE); return; } catch (e) { const until = Date.now() + 10; while (Date.now() < until); }
  }
  fs.writeFileSync(CHOICE, name);
}
