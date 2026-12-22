/* ffmpeg reads the videos for us. It comes from the FFMPEG environment
 * variable, else from the PATH.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

/** Asked for every time: it may have been installed since the program started.
 * Then the PATH we got at the start does not know of it, but winget always puts it here. */
export function ffmpeg() {
  const fromWinget = path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WinGet', 'Links', 'ffmpeg.exe');
  return process.env.FFMPEG || (process.platform === 'win32' && fs.existsSync(fromWinget) ? fromWinget : 'ffmpeg');
}

/** Whether it is there at all. */
export const haveFfmpeg = () => new Promise(resolve => {
  const ff = spawn(ffmpeg(), ['-version'], { stdio: 'ignore', windowsHide: true });
  ff.on('error', () => resolve(false));
  ff.on('close', code => resolve(code === 0));
});
