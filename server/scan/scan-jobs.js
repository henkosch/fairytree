/* The heavy work of the scan, in a process of its own (server/scan/worker/job.js): reading a
 * video, and working out the map. One job at a time for all trees of the home,
 * for each needs a processor and a lot of memory. Whoever has work joins, and is
 * called whenever there may be something to do.
 *
 * It also knows whether ffmpeg is there. While it is missing it is looked for
 * again and again, for somebody may be installing it just now; but only as long
 * as somebody wants to know: a page that shows the scan, or a video that waits.
 */
import { fork } from 'node:child_process';
import path from 'node:path';
import { haveFfmpeg } from '../lib/ffmpeg.js';

const PROGRAM = path.join(import.meta.dirname, 'worker', 'job.js');
/** Node clears up only when it has to; on a Raspberry Pi with 1 GB it has to early. */
const LITTLE_MEMORY = ['--max-old-space-size=256', '--max-semi-space-size=2'];
const LONGEST_MS = { decode: 20 * 60e3, solve: 15 * 60e3 };
const LOOK_MS = 10e3;

/** Runs server/scan/worker/job.js with what it is told. `done(answer)` gets what it says at the end, also when it
 * could not say anything; null if it was stopped. */
function runJob(message, done) {
  const options = { execArgv: LITTLE_MEMORY, stdio: ['ignore', 'ignore', 'pipe', 'ipc'], serialization: 'advanced' };
  const child = fork(PROGRAM, options);
  const tooLong = setTimeout(() => child.kill('SIGKILL'), LONGEST_MS[message.what]);
  let answer = null, said = '', isStopped = false;
  const ended = new Promise(resolve => {
    child.on('close', resolve);
  });
  const job = {
    progress: 0,
    /** Resolves when the process has ended and lets go of its files. */
    stop() {
      isStopped = true;
      child.kill('SIGKILL');
      return ended;
    },
  };
  child.stderr.on('data', text => {
    said = (said + text).slice(-500);
  });
  child.on('error', e => {
    said = e.message;
  });
  child.on('message', news => {
    if (news.progress) job.progress = news.progress;
    else answer = news;
  });
  child.on('close', () => {
    clearTimeout(tooLong);
    const detail = said.trim().split('\n').at(-1);
    done(isStopped ? null : answer ?? { failed: 'failed', detail });
  });
  child.send(message, () => {});
  return job;
}

/** For the whole home. `isThere()` looks for ffmpeg. */
export function openJobs({ isThere = haveFfmpeg } = {}) {
  const members = new Set();
  let running = null;
  let hasFfmpeg = null;                  // null: nobody has looked yet
  let looking = null;
  let isWanted = false;                  // somebody has asked since the last look

  function callAll() {
    for (const work of members) {
      setImmediate(() => {
        if (members.has(work)) work();
      });
    }
  }
  async function look() {
    isWanted = false;
    hasFfmpeg = await isThere();
    looking = null;
    if (hasFfmpeg) callAll();
  }
  const timer = setInterval(() => {
    if (isWanted && !hasFfmpeg) looking ??= look();
    if (!running) callAll();
  }, LOOK_MS);
  timer.unref();

  return {
    /** Null as long as nobody knows. */
    hasFfmpeg() {
      isWanted = true;
      if (hasFfmpeg === null) looking ??= look();
      return hasFfmpeg;
    },
    /** `work()` is called whenever there may be something to do. Returns how to leave. */
    join(work) {
      members.add(work);
      callAll();
      return () => members.delete(work);
    },
    isBusy: () => running !== null,
    /** Starts a job, see server/scan/worker/job.js for what it is told. `done(answer)` is not called if it was stopped.
     * Returns { progress: 0 to 1, stop() }. */
    start(message, done) {
      running = runJob(message, answer => {
        running = null;
        if (answer?.failed === 'no_ffmpeg') hasFfmpeg = false;
        if (answer) done(answer);
        callAll();
      });
      return running;
    },
    close: () => clearInterval(timer),
  };
}
