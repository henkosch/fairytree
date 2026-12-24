/* For the tests: the program ends in the middle of its work with files. */
import fs from 'node:fs';

/** Runs `act`, but the program ends at the file operation with this number. Returns whether it came that far. */
export function endAt(number, act) {
  const names = ['renameSync', 'rmSync', 'openSync', 'writeFileSync', 'fsyncSync', 'closeSync', 'mkdirSync'];
  const real = Object.fromEntries(names.map(name => [name, fs[name]]));
  let done = 0;
  let last = '';
  for (const name of names) {
    fs[name] = (...args) => {
      // What is only tried again and again is one operation.
      const call = [name, ...args.slice(0, 2)].join();
      if (call !== last) done++;
      last = call;
      if (done >= number) throw Object.assign(new Error('ended'), { code: 'ENOENT' });
      return real[name](...args);
    };
  }
  try {
    act();
  } catch (e) {
    /* it ended */
  } finally {
    Object.assign(fs, real);
  }
  return done >= number;
}
