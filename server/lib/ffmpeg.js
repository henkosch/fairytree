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

/** The arguments for reading a video somebody sent. Some kinds of files only
 * name other files or addresses to read; so only what phones and browsers write
 * is allowed, and nothing but the file itself. */
export const reading = file => [
  '-protocol_whitelist', 'file',
  '-format_whitelist', 'mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,avi',
  '-i', file,
];

const MOST_PIXELS = 3840 * 2160;
/** The same for a film that somebody made for a light show: the kinds that programs write, too, and single pictures. */
export const readingFilm = file => [
  '-max_pixels', String(MOST_PIXELS),
  '-protocol_whitelist', 'file',
  '-format_whitelist', 'mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,avi,gif,apng,png_pipe,jpeg_pipe',
  '-i', file,
];

/** Whether it is there at all. */
export const haveFfmpeg = () => new Promise(resolve => {
  const ff = spawn(ffmpeg(), ['-version'], { stdio: 'ignore', windowsHide: true });
  ff.on('error', () => resolve(false));
  ff.on('close', code => resolve(code === 0));
});
