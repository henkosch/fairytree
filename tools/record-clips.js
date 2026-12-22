#!/usr/bin/env node
/* Records the cards' short videos of the built-in effects: opens the page in a
 * hidden Chrome and lets it film them. Needs Chrome and ffmpeg, and a graphics
 * card that is not busy. The tree goes on undisturbed.
 *
 *   npm run clips                           all of them: about ten seconds each
 *   npm run clips -- NAME[@SECOND] ...      only these, from that second of the effect (4 if not given)
 *   npm run clips -- --missing
 *
 * It starts a server of its own that touches no lights. TREE_URL names a
 * running one instead, CHROME the place of Chrome.
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { shows } from '../web/app/catalogue.js';

const PLACES = ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'];
const CHROME = process.env.CHROME || PLACES.find(place => fs.existsSync(place)) || '(nowhere)';
const CLIPS = path.join(import.meta.dirname, '..', 'web', 'clips');
const sleep = ms => new Promise(r => setTimeout(r, ms));

const args = process.argv.slice(2), ids = shows().filter(show => show.id === show.effect.id).map(show => show.id);
const jobs = args.includes('--missing') ? ids.filter(id => !fs.existsSync(path.join(CLIPS, id + '.mp4'))) : args.length ? args : ids;
const unknown = jobs.map(j => j.split('@')[0]).filter(id => !ids.includes(id));
if (!jobs.length || unknown.length) {
  console.error(unknown.length ? 'unknown: ' + unknown.join(', ') : 'every effect has its clip');
  process.exit(unknown.length ? 2 : 0);
}

const stop = why => { console.error(why); process.exit(1); };
if (!process.env.TREE_URL && spawnSync(process.env.FFMPEG || 'ffmpeg', ['-version']).error) stop('ffmpeg is needed for the videos: install it, or name its place in FFMPEG');
if (!fs.existsSync(CHROME)) stop('Chrome is needed for the videos: install it, or name its place in CHROME');

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-clips-'));
let server = null;
async function address() {
  if (process.env.TREE_URL) return process.env.TREE_URL;
  server = spawn(process.execPath, [path.join(import.meta.dirname, '..', 'server.js'), '--no-players', '--port', '0', '--data', path.join(profile, 'data')]);
  let said = '';
  for (const out of [server.stdout, server.stderr]) out.on('data', d => { said += d; });
  for (let i = 0; i < 100; i++) { await sleep(100); const at = /http:\/\/localhost:\d+/.exec(said); if (at) return at[0]; }
  server.kill();
  throw new Error('the server did not start: ' + said);
}
const PAGE = new URL('?record', await address()).href;
// Port 0: Chrome picks a free one and writes it into its profile folder.
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--window-size=700,900', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : []), '--no-first-run', PAGE], { stdio: 'ignore' });
try {
  let tab = null;
  for (let i = 0; i < 40 && !tab; i++) {
    await sleep(500);
    try {
      const port = fs.readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0];
      tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page' && t.url === PAGE);
    } catch (e) { /* not up yet */ }
  }
  if (!tab) throw new Error('Chrome did not open the page');
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let n = 0;
  const run = expression => new Promise((res, rej) => {
    const id = ++n;
    const on = ev => {
      const m = JSON.parse(ev.data);
      if (m.id !== id) return;
      ws.removeEventListener('message', on);
      if (m.result.exceptionDetails) rej(new Error(m.result.exceptionDetails.exception?.description || 'page error')); else res(m.result.result.value);
    };
    ws.addEventListener('message', on);
    ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
  });
  // The page is ready once it offers to record.
  for (let i = 0; i < 60 && !(await run('!!window.recordClip')); i++) await sleep(500);
  for (const job of jobs) {
    const [id, from] = job.split('@');
    const said = await run(`recordClip('${id}', ${parseFloat(from) || 4}, 7)`);
    console.log(id, said);
    if (said !== 'ok') process.exitCode = 1;
  }
  ws.close();
} finally {
  chrome.kill(); server?.kill();
  await sleep(1000);
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) { /* Chrome still holds a file: the system cleans it up */ }
}
