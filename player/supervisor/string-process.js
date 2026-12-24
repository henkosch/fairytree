/* The process that plays on one string (string/string-program.js): starts it, starts it
 * again when it stops, ends one that hangs, and passes the news on.
 *
 * Times are in seconds. How patient it is comes with `pace`, see supervisor.js.
 */
import { fork } from 'node:child_process';
import path from 'node:path';
import { now, sleep } from '../../shared/node/clock.js';

const PROGRAM = path.join(import.meta.dirname, '..', 'string', 'string-program.js');
const GOODBYE_S = 2;                     // to give the lights back at the end
const PLAYED_WELL_S = 30;                // after so long a stop is a new one, and not the same trouble again
const IN_VAIN = 2;                       // stops in a row: one may be an accident
const STARTING = 3;                      // times as long a player may be silent while it is starting
/** Reports. When this process ends, a player ends by itself, unless it is silent for longer than this. */
const SILENT = 3;
const LOOK_MS = 20;                      // how often is looked whether it holds still

/**
 * n              the number of the string: 1, 2, ...
 * folder         with drivers of the owner's own, if there is one
 * say(...what)   writes into the log
 * greeting()     all a new player has to know: its first news
 * onMistake(what), onStuck(code)     about effects somebody wrote, see openSupervisor()
 * onSwitchedOff()                    it has just switched its lights off, because ours are off
 * onBegun()                          it has just told its lights to show our pictures from now on
 */
export function openStringProcess({ n, folder, pace, say, greeting, onMistake, onStuck, onSwitchedOff, onBegun }) {
  let child = null;
  let isReady = false;                   // it has asked for everything
  let ended = null;                      // a promise: this child has ended
  let silent = 0;                        // reports missed in a row
  let pause = pace.retry;                // before the next start
  let stops = 0;                         // in a row, without playing well in between
  let hasPlayed = false;                 // this child has said that its lights are ready
  let hasSaidGoodbye = false;            // the last child has ended by itself, and given the lights back
  let isWanted = true;
  let stats = { fps: 0, late: 0, points: 0, on: false, off: false, begun: 0, held: false };         // the last report
  let playedWell = 0;                    // reports since an effect hung
  let blamed = null;                     // the version of that effect

  // Before it is ready it would hear half of the story.
  function tell(news) {
    if (isReady && child?.connected) child.send(news, () => {});
  }

  function start() {
    if (!isWanted || child) return;
    const began = now();
    let started;
    try {
      started = fork(PROGRAM, [String(n), ...(folder ? [folder] : [])], { stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
    } catch (e) {
      startAgain(e.message, began);
      return;
    }
    child = started;
    isReady = false;
    hasPlayed = false;
    silent = 0;
    ended = new Promise(resolve => {
      const gone = why => {
        child = null;
        stats = { ...stats, fps: 0, on: false, begun: 0, held: false };
        hasSaidGoodbye = why === 0;
        resolve();
        if (isWanted) startAgain(why, began);
      };
      started.on('exit', (code, signal) => gone(signal || code));
      // One that could not even start says so here, and never exits.
      started.on('error', e => {
        say('player:', e.message);
        if (!started.pid) gone('not started');
      });
    });
    started.on('message', hear);
    for (const output of [started.stdout, started.stderr]) output.on('data', sayLines);
  }
  function startAgain(why, began) {
    const isNew = now() - began > PLAYED_WELL_S, wait = isNew ? pace.retry : pause;
    pause = Math.min(pace.longest, wait * 2);
    stops = isNew ? 1 : stops + 1;
    say(`player stopped (${why}), starting again in ${wait} s`);
    setTimeout(start, wait * 1000).unref();
  }
  function sayLines(text) {
    for (const line of String(text).split(/\r?\n/)) if (line.trim()) say(line);
  }

  /** What it tells: see string/string-program.js. */
  function hear({ ready, mistake, stuck, ...report }) {
    silent = 0;
    if (mistake) onMistake(mistake);
    else if (stuck) blame(stuck);
    else if (ready) {
      isReady = true;
      tell(greeting());
    } else {
      const before = stats;
      stats = report;
      if (report.off && !before.off) onSwitchedOff();
      if (report.on && report.begun !== before.begun) onBegun();
      hasPlayed ||= !report.starting;
      playedWell++;
      if (playedWell > pace.forgive) blamed = null;
    }
  }
  /** The process of an effect somebody wrote hung or ended. Once may be the computer. The second time it is
   * the effect: it would run into the same endless loop for ever. */
  function blame(code) {
    playedWell = 0;
    if (blamed === code.version) onStuck(code);
    blamed = code.version;
  }

  return {
    start, tell,
    isRunning: () => child !== null,
    /** It stops again and again, and does not play just now. The log says why. */
    isInVain: () => stops >= IN_VAIN && !(child && hasPlayed),
    pid: () => child?.pid ?? null,
    /** { fps, late, points, on, off, begun, held }, see string/string-program.js. */
    stats: () => stats,
    /** Once a second: it should have reported by now. Reports are counted, not the time that passed: after
     * the computer slept no player has reported for hours, and nothing is wrong. */
    expectReport() {
      if (!child) return;
      silent++;
      if (silent <= pace.hung * (isReady ? 1 : STARTING)) return;
      say('player hangs');
      silent = 0;
      child.kill('SIGKILL');
    },
    killIfSilent() {
      if (child && silent > SILENT) child.kill('SIGKILL');
    },
    /** Whether it hears what it is told: it may be gone, still starting, or hang. */
    isHearing: () => child !== null && isReady && silent <= SILENT,
    /** Ends it if it hangs. It is started again as ever. */
    async endIfHung() {
      if (!child || !isReady || silent <= SILENT) return;
      child.kill('SIGKILL');
      await ended;
    },
    /** After it was told to: resolves when it sends nothing to its lights any more, or is gone. One that does not say
     * so in time is ended, and started again as ever. */
    async holdsStill() {
      const isSending = () => child && isReady && !stats.held;
      for (const end = now() + SILENT; isSending() && now() < end;) await sleep(LOOK_MS);
      if (!isSending()) return;
      child.kill('SIGKILL');
      await ended;
    },
    hasSaidGoodbye: () => hasSaidGoodbye,
    /** From now on it is not started again. */
    retire() {
      isWanted = false;
    },
    /** It gives the lights back and ends. */
    async end() {
      if (!child) return;
      const ending = child, late = setTimeout(() => ending.kill('SIGKILL'), GOODBYE_S * 1000);
      if (ending.connected) ending.disconnect();
      await ended;
      clearTimeout(late);
    },
  };
}
