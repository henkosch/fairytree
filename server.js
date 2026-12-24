#!/usr/bin/env node
/* Starts the program: node server.js. It begins, and says what can be added here, in server/main.js. */
import path from 'node:path';
import { parseArgs } from 'node:util';
import { arePackagesFine } from './server/packages.js';
import { handleMissingPackages } from './server/missing-packages.js';
import { logTo } from './shared/node/log.js';

if (await arePackagesFine()) await import('./server/main.js');
else {
  const { log } = parseArgs({ options: { log: { type: 'string' } }, strict: false }).values;
  const logFile = typeof log === 'string' ? path.resolve(log) : null;
  if (logFile) logTo(logFile);
  await handleMissingPackages(logFile);
}
