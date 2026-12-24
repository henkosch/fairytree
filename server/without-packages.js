/* What server.js does as long as the packages of the server are not there: after `git pull` they may be old, too. */
import path from 'node:path';
import { log } from '../shared/node/log.js';
import { GET_PACKAGES, getPackages } from './packages.js';

const WRONG = 'the packages of the server are missing, damaged or of another version';
const FIRST_WAIT_MIN = 1, LONGEST_WAIT_MIN = 60;

/** Whether nobody sits in front of it: what tools/install.js has made starts it again whenever it ends. `logFile` is where
 * that has it write on Windows; elsewhere the first program of the system is its parent. */
function isService(logFile) {
  if (process.platform === 'win32') return /[\\/]magic-fairy-tree[\\/]log\.txt$/i.test(logFile ?? '');
  return process.ppid === 1 && !process.stdin.isTTY;
}
const pause = minutes => new Promise(done => setTimeout(done, 60e3 * minutes));

/** A service (`isOne`) fetches them by itself, and then ends, to be started with them. Whoever sits in front of it is told how. */
export async function helpWithout(logFile, isOne = isService(logFile && path.resolve(logFile))) {
  if (!isOne) {
    log(`${WRONG}: run "${GET_PACKAGES}" in the folder of server.js, for which it needs the internet, then start again`);
    process.exitCode = 1;
    return;
  }
  log(`${WRONG}: fetching them from the internet`);
  let known = null;                      // what was said last: it is said once
  for (let wait_min = FIRST_WAIT_MIN; ; wait_min = Math.min(LONGEST_WAIT_MIN, 2 * wait_min)) {
    const why = await getPackages();
    if (!why) break;
    if (why !== known) log(`the tree stays dark, for they could not be fetched: ${why}. It tries again now and then`);
    known = why;
    await pause(wait_min);
  }
  log('they are there: starting again');
}
