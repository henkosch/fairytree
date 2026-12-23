/* Drives a hidden Chrome for the tools that take pictures: it needs a server of
 * its own that touches no lights, a page, and something that cleans up after.
 *
 * CHROME names the place of Chrome, FFMPEG that of ffmpeg, TREE_URL a running
 * server to use instead (for clips started with --film).
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PLACES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
];
const CHROME = process.env.CHROME || PLACES.find(place => fs.existsSync(place)) || '(nowhere)';
/** Nothing a picture needs. */
const QUIET = [
  '--disable-background-networking',
  '--disable-component-update',
  '--disable-extensions',
  '--disable-sync',
  '--disable-default-apps',
];
export const FFMPEG = process.env.FFMPEG || 'ffmpeg';
export const sleep = ms => new Promise(r => setTimeout(r, ms));

/** Ends the tool with a plain word if one of its helpers is missing. */
export function needHelpers() {
  const stop = why => {
    console.error(why);
    process.exit(1);
  };
  if (spawnSync(FFMPEG, ['-version']).error)
    stop('ffmpeg is needed for the pictures: install it, or name its place in FFMPEG');
  if (!fs.existsSync(CHROME)) stop('Chrome is needed for the pictures: install it, or name its place in CHROME');
}

/** Opens Chrome and hands `work` what it needs: open(address, size) gives a page
 * with run(script), wait(script) until it is true, and shot(file). `size.before`
 * is a script that runs before the page's own. */
export async function withChrome(work) {
  // Always the same profile: making a new one costs a hundred thousand small
  // files, and on a slow disk everything else on the computer waits for them.
  const profile = path.join(os.tmpdir(), 'magic-fairy-tree-chrome');
  const portFile = path.join(profile, 'DevToolsActivePort');
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-pictures-'));
  const started = [];
  fs.rmSync(portFile, { force: true });
  try {
    let home = process.env.TREE_URL;
    if (!home) {
      const server = spawn(process.execPath, [
        path.join(import.meta.dirname, '..', '..', 'server.js'),
        '--no-players',
        '--film',
        '--port',
        '0',
        '--data',
        path.join(folder, 'data'),
      ]);
      started.push(server);
      let said = '';
      for (const out of [server.stdout, server.stderr])
        out.on('data', d => {
          said += d;
        });
      for (let i = 0; i < 300 && !home; i++) {
        await sleep(100);
        home = /http:\/\/localhost:\d+/.exec(said)?.[0];
      }
      if (!home) throw new Error('the server did not start: ' + said);
    }
    // Port 0: Chrome picks a free one and writes it into its profile folder.
    started.push(
      spawn(
        CHROME,
        [
          '--headless=new',
          '--remote-debugging-port=0',
          '--user-data-dir=' + profile,
          '--hide-scrollbars',
          ...QUIET,
          ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : []),
          '--no-first-run',
          'about:blank',
        ],
        { stdio: 'ignore' },
      ),
    );
    let port;
    for (let i = 0; i < 150 && !port; i++) {
      await sleep(200);
      try {
        port = fs.readFileSync(portFile, 'utf8').split('\n')[0];
      } catch (e) {
        /* not up yet */
      }
    }
    if (!port) throw new Error('Chrome did not start');
    await work((address, size) => openPage(port, new URL(address, home).href, size));
  } finally {
    for (const p of started) p.kill();
    await sleep(1000);
    try {
      fs.rmSync(folder, { recursive: true, force: true });
    } catch (e) {
      /* the server still holds a file: the system cleans it up */
    }
  }
}

async function openPage(
  port,
  address,
  { width = 700, height = 900, sharp = 1, phone = false, language = 'en', before = '' } = {},
) {
  const tab = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.onopen = res;
    ws.onerror = rej;
  });
  let n = 0;
  const waiting = new Map();
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    waiting.get(m.id)?.(m);
    waiting.delete(m.id);
  };
  const ask = (method, params) =>
    new Promise((res, rej) => {
      waiting.set(++n, m => (m.error ? rej(new Error(m.error.message)) : res(m.result)));
      ws.send(JSON.stringify({ id: n, method, params }));
    });
  await ask('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: sharp, mobile: phone });
  await ask('Page.enable');
  // What an earlier page kept is not in this picture.
  await ask('Page.addScriptToEvaluateOnNewDocument', {
    source: `try { localStorage.setItem('magic-fairy-tree', '{"language":"${language}"}'); localStorage.removeItem('magic-fairy-tree-demo') } catch (e) {}\n${before}`,
  });
  await ask('Page.navigate', { url: address });
  await ask('Page.bringToFront'); // a tab behind another one draws nothing
  const page = {
    async run(expression) {
      const { result, exceptionDetails } = await ask('Runtime.evaluate', {
        expression,
        awaitPromise: true,
        returnByValue: true,
      });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || 'page error');
      return result.value;
    },
    async wait(expression) {
      for (let i = 0; i < 240; i++) {
        if (await page.run(expression)) return;
        await sleep(250);
      }
      throw new Error('waited in vain for ' + expression);
    },
    async shot(file) {
      fs.writeFileSync(file, Buffer.from((await ask('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    },
    // A tab that closes may be gone before it answers.
    close: () =>
      Promise.race([
        ask('Page.close'),
        new Promise(res => {
          ws.onclose = res;
        }),
      ]),
  };
  return page;
}
