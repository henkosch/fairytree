/* Drives a hidden Chrome, for the tools that take pictures and for the tests of
 * the page: with a server of its own that touches no lights, if none is given.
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
export const hasChrome = fs.existsSync(CHROME);
export const FFMPEG = process.env.FFMPEG || 'ffmpeg';
const SERVER = path.join(import.meta.dirname, '..', '..', 'server.js');
/** Always the same profile: making a new one costs a hundred thousand small files,
 * and on a slow disk everything else on the computer waits for them. */
const PROFILE = path.join(os.tmpdir(), 'magic-fairy-tree-chrome');
/** Nothing a picture needs. */
const QUIET = [
  '--disable-background-networking',
  '--disable-component-update',
  '--disable-extensions',
  '--disable-sync',
  '--disable-default-apps',
];

const FORGETS_SOON = '--enable-features=IntensiveWakeUpThrottling:grace_period_seconds/10';

export const sleep = ms => new Promise(done => setTimeout(done, ms));
/** Asks until the answer is truthy, and returns it. */
async function waitFor(what, ask, { every_ms, longest_s }) {
  for (const end = Date.now() + 1000 * longest_s; Date.now() < end; await sleep(every_ms)) {
    const answer = await ask();
    if (answer) return answer;
  }
  throw new Error(`waited ${longest_s} s in vain: ${what}`);
}

/** Ends the tool with a plain word if one of its helpers is missing. */
export function needHelpers() {
  if (spawnSync(FFMPEG, ['-version']).error) {
    stop('ffmpeg is needed for the pictures: install it, or name its place in FFMPEG');
  }
  if (!hasChrome) stop('Chrome is needed for the pictures: install it, or name its place in CHROME');
}
function stop(why) {
  console.error(why);
  process.exit(1);
}

/** Opens Chrome and hands `work` what it needs: open(address, how) gives a page (openPage), its address
 * counted from `home`, that of a server. Our own is started with `env` (see whereItIs).
 * `microphone` is a sound file that Chrome pretends to hear, over and over again;
 * 'refused' means that the person says no to it. `forgetsSoon`: after ten seconds, and not five minutes, Chrome lets the
 * timers of a page that nobody looks at wait for up to a minute. */
export async function withChrome(work, { home = process.env.TREE_URL, env = process.env, microphone, forgetsSoon = false } = {}) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-pictures-'));
  const started = [];
  try {
    const base = home || (await startServer(path.join(folder, 'data'), started, env));
    const more = [...hearing(microphone), ...(forgetsSoon ? [FORGETS_SOON] : [])];
    const port = await startChrome(started, more);
    await work((address, how) => openPage(port, new URL(address, base).href, how));
  } finally {
    for (const child of started) child.kill();
    await sleep(1000);
    try {
      fs.rmSync(folder, { recursive: true, force: true });
    } catch (e) {
      /* the server still holds a file: the system cleans it up */
    }
  }
}
/** Returns its address. */
async function startServer(data, started, env) {
  const args = [SERVER, '--no-players', '--film', '--port', '0', '--data', data];
  const server = spawn(process.execPath, args, { env });
  started.push(server);
  let said = '';
  for (const output of [server.stdout, server.stderr]) {
    output.on('data', text => {
      said += text;
    });
  }
  const addressSaid = () => /http:\/\/localhost:\d+/.exec(said)?.[0];
  return waitFor('the server listens', addressSaid, { every_ms: 100, longest_s: 60 });
}
/** The `env` of a server in a time zone where it is this hour just now. The zones of Etc count the other way round: GMT-3
 * is three hours ahead. */
export function whereItIs(hour) {
  const ahead = ((hour - new Date().getUTCHours() + 36) % 24) - 12;
  return { ...process.env, TZ: `Etc/GMT${ahead > 0 ? '-' : '+'}${Math.abs(ahead)}` };
}
/** What makes Chrome hear a file, or have no permission to hear anything. Without either it asks, and nobody answers. */
function hearing(microphone) {
  if (!microphone) return [];
  if (microphone === 'refused') return ['--use-fake-device-for-media-stream', '--deny-permission-prompts'];
  const file = `--use-file-for-fake-audio-capture=${microphone}`;
  return ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', file];
}
/** Returns the port at which it takes orders. */
async function startChrome(started, more) {
  // With port 0 Chrome picks a free one and writes it into its profile folder.
  const portFile = path.join(PROFILE, 'DevToolsActivePort');
  fs.rmSync(portFile, { force: true });
  const graphics = process.platform === 'win32' ? ['--use-angle=d3d11'] : [];
  const options = [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${PROFILE}`,
    '--mute-audio', // nobody at home wants to hear a test
    '--hide-scrollbars',
    '--no-first-run',
    ...QUIET,
    ...graphics,
    ...more,
  ];
  const chrome = spawn(CHROME, [...options, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  started.push(chrome);
  let said = '';
  chrome.stderr.on('data', text => {
    said = (said + text).slice(-2000);
  });
  const portWritten = () => {
    // Nobody has to wait a minute for one that has given up.
    if (chrome.exitCode) throw new Error(`Chrome ended with ${chrome.exitCode}: ${said}`);
    try {
      return fs.readFileSync(portFile, 'utf8').split('\n')[0];
    } catch (e) {
      return null; // not yet
    }
  };
  return waitFor('Chrome starts', portWritten, { every_ms: 200, longest_s: 60 });
}

/** A conversation with one tab, in Chrome's own protocol: ask(method, params) resolves to what it answers,
 * and tell(method, params) hears what it says by itself. */
async function talkTo(port, tell) {
  const tab = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const socket = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  const waiting = new Map(); // number of the question -> who hears the answer
  let asked = 0;
  socket.onmessage = ({ data }) => {
    const answer = JSON.parse(data);
    if (!answer.id) return tell(answer.method, answer.params);
    waiting.get(answer.id)?.(answer);
    waiting.delete(answer.id);
  };
  const ask = (method, params) =>
    new Promise((resolve, reject) => {
      const id = ++asked;
      waiting.set(id, ({ error, result }) => (error ? reject(new Error(error.message)) : resolve(result)));
      socket.send(JSON.stringify({ id, method, params }));
    });
  const closed = new Promise(resolve => {
    socket.onclose = resolve;
  });
  return { ask, closed };
}

/** The text of a message, if it says that something went wrong. */
function errorIn(method, params) {
  if (method === 'Runtime.exceptionThrown') {
    const { exception, text } = params.exceptionDetails;
    return exception?.description ?? text;
  }
  if (method === 'Runtime.consoleAPICalled' && params.type === 'error') {
    return params.args.map(({ description, value }) => description ?? value).join(' ');
  }
  // What the browser itself says: a file that is not there, or was not allowed. Now and then it asks for this one by
  // itself, before it has read which icon the page has.
  if (method !== 'Log.entryAdded' || params.entry.level !== 'error') return null;
  const { text, url } = params.entry;
  return url?.endsWith('/favicon.ico') ? null : `${text} ${url}`;
}

/** The keys of a keyboard that a page is walked through with, as Chrome wants them: Enter and Space also write. */
const KEYS = {
  Tab: { code: 'Tab', windowsVirtualKeyCode: 9 },
  Enter: { code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' },
  Escape: { code: 'Escape', windowsVirtualKeyCode: 27 },
  ' ': { code: 'Space', windowsVirtualKeyCode: 32, text: ' ' },
  ArrowDown: { code: 'ArrowDown', windowsVirtualKeyCode: 40 },
  ArrowRight: { code: 'ArrowRight', windowsVirtualKeyCode: 39 },
};
const SHIFT = 8; // Input.dispatchKeyEvent, `modifiers`

/**
 * A page of so many pixels: { errors, run, wait, press, mouse, touch, shot, close }. `errors` are those of its console so far.
 * `sharp` is how many pixels of the picture make one of the page, `before` a script that runs before its own. `staysSeen`:
 * also behind another one it goes on as if somebody looked at it, like windows beside each other.
 */
async function openPage(port, address, how = {}) {
  const { width = 700, height = 900, sharp = 1, phone = false, language = 'en', before = '', staysSeen = false } = how;
  const errors = [];
  const { ask, closed } = await talkTo(port, (method, params) => {
    const error = errorIn(method, params);
    if (error) errors.push(error);
  });
  await ask('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: sharp, mobile: phone });
  for (const part of ['Page', 'Runtime', 'Log']) await ask(`${part}.enable`);
  // What an earlier page kept is not in this picture.
  const fresh = `try {
    localStorage.setItem('magic-fairy-tree', '{"language":"${language}"}');
    localStorage.removeItem('magic-fairy-tree-demo');
  } catch (e) {}`;
  if (staysSeen) await ask('Emulation.setFocusEmulationEnabled', { enabled: true });
  await ask('Page.addScriptToEvaluateOnNewDocument', { source: `${fresh}\n${before}` });
  await ask('Page.navigate', { url: address });
  await ask('Page.bringToFront'); // a tab behind another one draws nothing

  /** What a script in the page comes to. */
  async function run(expression) {
    const question = { expression, awaitPromise: true, returnByValue: true };
    const { result, exceptionDetails: mistake } = await ask('Runtime.evaluate', question);
    if (mistake) throw new Error(mistake.exception?.description || 'page error');
    return result.value;
  }
  return {
    errors,
    run,
    async wait(expression) {
      try {
        await waitFor(expression, () => run(expression), { every_ms: 250, longest_s: 60 });
      } catch (e) {
        throw new Error([e.message, ...errors].join('\n'));
      }
    },
    /** Presses a key as somebody at a keyboard does, down and up: one of KEYS. The browser does the rest, such as
     * moving the focus. */
    async press(key, { shift = false } = {}) {
      const { text, ...rest } = KEYS[key];
      const stroke = { key, ...rest, modifiers: shift ? SHIFT : 0 };
      await ask('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', ...stroke, ...(text && { text }) });
      await ask('Input.dispatchKeyEvent', { type: 'keyUp', ...stroke });
    },
    /** The mouse with its button held: `what` is 'Pressed', 'Moved' or 'Released', at that place of the window. */
    mouse: (what, x, y) => ask('Input.dispatchMouseEvent', { type: `mouse${what}`, x, y, button: 'left', buttons: 1, clickCount: 1 }),
    /** A finger: `what` is 'Start', 'Move' or 'End', at that place of the window; the end is where it was last. */
    touch: (what, x, y) => ask('Input.dispatchTouchEvent', { type: `touch${what}`, touchPoints: what === 'End' ? [] : [{ x, y }] }),
    /** `isSeeThrough`: where the page has no background, the picture has none either. */
    async shot(file, { isSeeThrough = false } = {}) {
      const nothing = { r: 0, g: 0, b: 0, a: 0 };
      await ask('Emulation.setDefaultBackgroundColorOverride', isSeeThrough ? { color: nothing } : {});
      const { data } = await ask('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(file, Buffer.from(data, 'base64'));
    },
    // A tab that closes may be gone before it answers.
    close: () => Promise.race([ask('Page.close'), closed]),
  };
}
