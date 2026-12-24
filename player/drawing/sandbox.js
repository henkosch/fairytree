/* A sandbox around code that did not come with the program: a file somebody put
 * into data/effects. Whatever it does, it can only make wrong pictures.
 *
 *   1. It runs in a process of its own (drawing/sandboxed/main.js), which can be ended.
 *   2. In there it has a world of its own (drawing/sandboxed/world.js) with nothing in it
 *      but the language: no files, no network, no Node.
 *   3. Node forbids that process everything (PERMISSIONS): it can read the
 *      folder it was started from, and nothing else.
 *   4. It has limits: memory, and time for an answer.
 *   5. Out of it come lines of text of a limited length. They are checked here,
 *      and made into colours, numbers and short texts (shared/sandbox-answers.js).
 *
 * This is a strong sandbox, not a proof: Node says itself that 2 and 3 are not
 * made to stop somebody who knows a mistake in Node. docs/security.md tells
 * people so.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { goAlong, goLast } from '../../shared/node/priority.js';
import { readEffect, readFrames, readProblem } from '../../shared/sandbox-answers.js';
import { HELPERS, EFFECT_HOST, readSandboxFiles } from '../../effects/engine/sandbox-files.js';
import { why } from '../../shared/reasons.js';
import { playPrefetched } from './prefetch.js';
import { openLineProtocol } from './line-protocol.js';
import { lineOfMistake } from './syntax-check.js';

const FOLDER = path.join(import.meta.dirname, 'sandboxed');
const ROOT = path.join(import.meta.dirname, '..', '..');
/** Node 25 and newer also forbid the network with these. Before, only wall 2 does. */
const PERMISSIONS = [
  '--permission',
  `--allow-fs-read=${FOLDER}${path.sep}`,
  `--allow-fs-read=${path.join(ROOT, 'package.json')}`,
  '--allow-worker',
];
/** Exported for the test that looks what is forbidden with them. */
export const FLAGS = [
  ...PERMISSIONS,
  '--disallow-code-generation-from-strings',
  '--unhandled-rejections=none',
  '--experimental-vm-modules', '--no-warnings',
];
const MEMORY_MB = 256;
const FPS = 30;
const LONGEST_TEXT = 60000;              // of an answer that is no picture: more than sandbox-answers.js takes
/** How long an answer may take. Who plays has pictures for a second only, and cannot wait long. */
const START_S = 20;
const FRAMES_S = 5;
const FRAMES_IN_BACKGROUND_S = 20;

const readOurs = name => fs.promises.readFile(path.join(ROOT, name), 'utf8');

/** It hears nothing of our own surroundings: they may hold names and passwords. */
function startProcess(background) {
  const child = spawn(process.execPath, [...FLAGS, path.join(FOLDER, 'main.js'), String(MEMORY_MB)], {
    cwd: FOLDER, env: { TZ: process.env.TZ ?? '' }, stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true,
  });
  if (child.pid && background) goLast(child.pid);
  if (child.pid && !background) goAlong(child.pid);
  return child;
}
/** An error that has what is wrong as its `problem`: { message, reason, values, file, line }. */
function failure({ message, ...problem }) {
  const known = problem.reason && why(problem.reason, problem.values);
  const words = message || known?.message || 'it does not work';
  return Object.assign(new Error(words), { problem: { ...problem, ...known, message: words } });
}
/** Why it ended, as the process or the questions say it, if that is one of the reasons that make sense here. */
function endOf(reason) {
  if (reason === 'closed') return { message: 'closed', closed: true };
  if (reason === 'memory') return { reason, values: { most: MEMORY_MB } };
  return { reason: ['endless', 'rules', 'untried', 'long'].includes(reason) ? reason : 'ended' };
}

/** Starts the code of an own effect, { id, file, files } (server/shows/own-effect-files.js), on the tree of this
 * layout. What it returns is a run (effect-run.js). `background`: it is only tried or measured, so everything else goes
 * first. */
export function openSandbox({ id, file, files }, layout, { background = false, patience_s } = {}) {
  const leds = layout.strings.map(string => string.points.length);
  const names = Object.keys(files);
  const framesTake_s = patience_s ?? (background ? FRAMES_IN_BACKGROUND_S : FRAMES_S);
  let over = null;                       // the error that says why there are no more pictures
  const questions = openLineProtocol(startProcess(background), reason => {
    over = failure({ file, ...endOf(reason) });
  });

  /** One question. Whatever is wrong comes as an error with a `problem`. */
  async function ask(question, { patience_s: longest_s, longest = LONGEST_TEXT }) {
    let answer;
    try {
      answer = await questions.ask(question, { patience_s: longest_s, longest });
    } catch (e) {
      throw over;
    }
    const { problem = null } = answer;
    if (problem === null) return answer;
    throw failure({ file, ...checked(() => readProblem(problem, names)) });
  }
  /** Nothing is wrong with the code if it breaks our own rules: it wanted to. */
  function checked(read) {
    try {
      return read();
    } catch (e) {
      if (e.known?.reason === 'rules') questions.end('rules');
      throw failure({ file, message: e.message, ...e.known });
    }
  }

  async function start() {
    const library = await readSandboxFiles(readOurs);
    const imports = { 'magic-fairy-tree': HELPERS, 'effect-host': EFFECT_HOST };
    try {
      await ask({ library, imports, layout, file, files }, { patience_s: START_S });
    } catch (e) {
      // It could not even be read.
      if (!e.problem.reason) e.problem.line = await lineOfMistake(files[e.problem.file]);
      throw e;
    }
    const { told } = await ask({ start: true }, { patience_s: START_S });
    return checked(() => readEffect(told, id));
  }
  const ready = start();
  ready.catch(() => {});                 // whoever wants to know asks for it

  const run = {
    leds,
    ready,
    async frames(from, count, params, { fps = FPS, string, to } = {}) {
      await ready;
      const bytes = 3 * count * (string ? leds[string - 1] ?? 0 : leds.reduce((sum, n) => sum + n, 0));
      const limits = { patience_s: framesTake_s, longest: 2 * bytes + LONGEST_TEXT };
      const { frames, spent_ms } = await ask({ from, count, params, fps, string, to }, limits);
      return checked(() => readFrames({ frames: bytesOf(frames), ms: spent_ms / count }, bytes));
    },
    play: how => playPrefetched(run, how),
    close: (reason = 'closed') => questions.end(reason),
    get closed() { return over; },
  };
  return run;
}
const bytesOf = base64 => Uint8Array.from(Buffer.from(String(base64), 'base64')).buffer;
