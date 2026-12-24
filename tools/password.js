#!/usr/bin/env node
/* Sets a password for the tree's page, or takes it away. It counts at once,
 * also while the server runs, and signs out every device.
 *
 *   node tools/password.js [--data FOLDER]
 *   node tools/password.js --remove [--data FOLDER]
 */
import path from 'node:path';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { parseArgs } from 'node:util';
import { setPassword } from '../server/api/password.js';
import { writeAs } from '../server/storage/atomic-files.js';
import { openStore } from '../server/storage/store.js';
import { SHORTEST } from '../shared/password.js';

const {
  values: { data, remove },
} = parseArgs({ options: { data: { type: 'string', default: process.env.TREE_DATA }, remove: { type: 'boolean' } } });
const folder = path.resolve(data || path.join(import.meta.dirname, '..', 'data'));
writeAs('password');
const store = openStore(folder);
console.error('The settings are in', folder);

/** Asks without showing what is typed. */
function ask(question) {
  process.stderr.write(question);
  const nowhere = new Writable({ write: (chunk, encoding, done) => done() });
  const lines = createInterface({ input: process.stdin, output: nowhere, terminal: process.stdin.isTTY });
  return new Promise(resolve => {
    lines.on('line', line => {
      process.stderr.write('\n');
      resolve(line);
      lines.close();
    });
    lines.on('close', () => resolve(''));
  });
}

/** What to begin with if nobody can read the settings. Otherwise nothing: they are read again when the password is
 * ready, for the server may have saved something meanwhile. */
function insteadOfDamaged() {
  try {
    store.read('settings');
    return null;
  } catch (e) {
    // Whether flashing was forbidden is lost with the rest: it is, until somebody allows it on the page.
    console.error('They were damaged, and start afresh. Nothing may flash now: that can be changed on the page.');
    return { flashing: false };
  }
}

const password = remove ? null : await ask(`New password, at least ${SHORTEST} characters: `);
if (password !== null && password.length < SHORTEST) {
  console.error('That is too short. Nothing was changed.');
  process.exitCode = 1;
} else {
  await setPassword(store, password, insteadOfDamaged());
  console.error(remove ? 'The password is gone.' : 'The password is set.');
}
