/* The process in which code runs that nobody has to trust. drawing/sandbox.js starts
 * it, and says there which walls stand around it.
 *
 * It has two threads. The code runs in the other one (world.js). This one only
 * passes on questions and answers, each a line of JSON, so it notices at once
 * when nobody needs the process any more, whatever the code does.
 */
import { Worker } from 'node:worker_threads';

const MB = 1e6;
/** A computer fills some hundred MB in a tenth of a second; a look costs some millionths. */
const LOOK_MS = 20;
/** What the program itself takes, besides the memory the code may use. */
const OWN_MB = 120;
const memoryMb = Number(process.argv[2]);
let hasEnded = false;

const say = (answer, done) => process.stdout.write(JSON.stringify(answer) + '\n', done);
/** The last word: a `reason` as in shared/reasons.js. The code stops at once: whoever is to read that word may take a
 * while, and until then it would go on. */
function end(reason) {
  if (hasEnded) return;
  hasEnded = true;
  world.terminate();
  say({ end: reason }, () => process.exit());
}

const resourceLimits = { maxOldGenerationSizeMb: memoryMb };
const world = new Worker(new URL('./world.js', import.meta.url), { resourceLimits });
world.on('error', e => end(e?.code === 'ERR_WORKER_OUT_OF_MEMORY' ? 'memory' : 'ended'));
world.on('exit', () => end('ended'));

let spentBefore = 0;
/** In ms of the processor since the last answer: a busy computer is not the effect's fault. */
function spent() {
  const { user, system } = process.cpuUsage();
  const since = (user + system) / 1000 - spentBefore;
  spentBefore += since;
  return since;
}
world.on('message', answer => say({ ...answer, spent_ms: spent() }));

let begun = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', piece => {
  const lines = (begun + piece).split('\n');
  begun = lines.pop();
  for (const question of lines) world.postMessage(question);
});
process.stdin.on('close', () => process.exit());

// The limit above does not count lists of bytes, and those can eat up a computer as well.
setInterval(() => {
  if (process.memoryUsage.rss() > (memoryMb + OWN_MB) * MB) end('memory');
}, LOOK_MS);
