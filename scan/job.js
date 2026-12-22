/* The heavy part of the scan, in a process of its own: the server and the
 * lights must not wait for it. It gives way to everything else on the computer,
 * and so does the ffmpeg it starts. It does one job and ends.
 *
 * It is told { what: 'decode', file, leds } or { what: 'solve', views, sizes, hints },
 * and says { progress } (0 to 1), and at the end { done } or { failed: word, detail }.
 */
import os from 'node:os';
import { decode } from './decode.js';
import { solve } from './solve.js';

try {
  os.setPriority(os.constants.priority.PRIORITY_LOW);
} catch (e) { /* then at the usual one */ }
process.on('disconnect', () => process.exit(1));

process.once('message', async ({ what, file, leds, views, sizes, hints }) => {
  let said = 0;
  const progress = part => {
    if (part - said < 0.02) return;
    said = part;
    process.send({ progress: part });
  };
  const end = message => process.send(message, () => process.exit(0));
  try {
    end({ done: what === 'decode' ? await decode(file, leds, progress) : solve(views, { sizes, hints, progress }) });
  } catch (e) {
    end({ failed: e.word || 'failed', detail: String(e.message).slice(0, 300) });
  }
});
