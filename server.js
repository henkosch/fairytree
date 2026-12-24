#!/usr/bin/env node
/* Starts the program: node server.js. It begins, and says what can be added here, in server/main.js. */
import path from 'node:path';
import { parseArgs } from 'node:util';
import { GET_PACKAGES, arePackagesThere } from './server/packages.js';
import { log, logTo } from './shared/node/log.js';

if (arePackagesThere()) await import('./server/main.js');
else {
  // Nobody sees the window of a service, so it has to be in its log, too.
  const { values } = parseArgs({ options: { log: { type: 'string' } }, strict: false });
  if (typeof values.log === 'string') logTo(path.resolve(values.log));
  log(`something is still missing: run "${GET_PACKAGES}" in the folder of server.js, then start again`);
  process.exitCode = 1;
}
