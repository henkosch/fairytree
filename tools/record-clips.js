#!/usr/bin/env node
/* Records the cards' short videos: opens the page in a hidden Chrome and
 * lets it film the effects. A server started with --film must be
 * running; the tree goes on undisturbed.
 *
 *   node tools/record-clips.js NAME[@SECOND] ...     from that second of the effect (4 if not given)
 *   node tools/record-clips.js --all | --missing
 *
 * Chrome's place can be given in the CHROME environment variable, the page's
 * address in TREE_URL (http://localhost:8765/ if not given).
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { shows } from '../web/app/catalogue.js';

const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PAGE = new URL('?record', process.env.TREE_URL || 'http://localhost:8765/').href;
const CLIPS = path.join(import.meta.dirname, '..', 'web', 'clips');
const sleep = ms => new Promise(r => setTimeout(r, ms));

const args = process.argv.slice(2), ids = shows().map(show => show.id);
const jobs = args.includes('--all') ? ids : args.includes('--missing') ? ids.filter(id => !fs.existsSync(path.join(CLIPS, id + '.mp4'))) : args;
const unknown = jobs.map(j => j.split('@')[0]).filter(id => !ids.includes(id));
if (!jobs.length || unknown.length) {
  console.error(unknown.length ? 'unknown: ' + unknown.join(', ') : args.includes('--missing') ? 'every effect has its clip' : 'node tools/record-clips.js NAME[@SECOND] ... | --all | --missing');
  process.exit(unknown.length || !args.length ? 2 : 0);
}

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'treefx-chrome-'));
// Port 0: Chrome picks a free one and writes it into its profile folder.
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--window-size=700,900', '--use-angle=d3d11', '--no-first-run', PAGE], { stdio: 'ignore' });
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
    console.log(id, await run(`recordClip('${id}', ${parseFloat(from) || 4}, 7)`));
  }
  ws.close();
} finally {
  chrome.kill();
  await sleep(1000);
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) { /* Chrome still holds a file: the system cleans it up */ }
}
