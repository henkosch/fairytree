/* Where a file has a spelling mistake. Node keeps that to itself, unless it is
 * asked this way. It only reads the text and runs none of it. */
import { execFile } from 'node:child_process';

const LONGEST_MS = 20000;                // a small computer needs a few seconds just to start Node

/** Resolves to the line, or to undefined if Node can read it, or does not come to an end. */
export function lineOfMistake(text) {
  return new Promise(resolve => {
    const node = execFile(process.execPath, ['--input-type=module', '--check', '-'], { timeout: LONGEST_MS, killSignal: 'SIGKILL', windowsHide: true }, (error, out, said) => {
      const [, line] = /^\[stdin\]:(\d+)/m.exec(said) ?? [];
      resolve(line && Number(line));
    });
    node.stdin.on('error', () => {});      // it had read enough
    node.stdin.end(text);
  });
}
