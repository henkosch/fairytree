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
import { setPassword } from '../server/password.js';
import { openStore } from '../server/store.js';
import { SHORTEST } from '../web/shared/password.js';

const {
  values: { data, remove },
} = parseArgs({ options: { data: { type: 'string', default: process.env.TREE_DATA }, remove: { type: 'boolean' } } });
const folder = path.resolve(data || path.join(import.meta.dirname, '..', 'data'));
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

const password = remove ? null : await ask(`New password, at least ${SHORTEST} characters: `);
if (password !== null && password.length < SHORTEST) {
  console.error('That is too short. Nothing was changed.');
  process.exitCode = 1;
} else {
  let settings;
  try {
    settings = store.read('settings');
  } catch (e) {
    // Whether flashing was forbidden is lost with the rest: it is, until somebody allows it on the page.
    console.error('They were damaged, and start afresh. Nothing may flash now: that can be changed on the page.');
    settings = { flashing: false };
  }
  await setPassword(store, password, settings);
  console.error(remove ? 'The password is gone.' : 'The password is set.');
}
