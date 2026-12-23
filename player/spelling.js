/* Where a file has a spelling mistake. Node keeps that to itself, unless it is
 * asked this way. It only reads the text and runs none of it. */
import { execFile } from 'node:child_process';

/** Resolves to the line, or to undefined if Node can read it. */
export function lineOfMistake(text) {
  return new Promise(resolve => {
    const node = execFile(process.execPath, ['--input-type=module', '--check', '-'], (error, out, said) => {
      const [, line] = /^\[stdin\]:(\d+)/m.exec(said) ?? [];
      resolve(line && Number(line));
    });
    node.stdin.on('error', () => {});      // it had read enough
    node.stdin.end(text);
  });
}
