/* The optional password. With one set, nobody sees or changes anything before
 * signing in; the browser then keeps a signed cookie for a year.
 *
 * The password itself is never kept, only its scrypt hash, in settings.json.
 * That file is read at every request, so `node tools/password.js` works while
 * the server runs, and a new password signs out every device.
 */
import { createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { now } from '../common/clock.js';
import { send, textBody } from './http.js';
import { log } from '../common/log.js';

export const SHORTEST = 8;
const COOKIE = 'tree', YEAR_S = 365 * 24 * 3600;
const FREE_TRIES = 3, LONGEST_WAIT_S = 60, MOST_REMEMBERED = 1000;
const LOCALES = path.join(import.meta.dirname, '..', 'web', 'locales');

const hashOf = (password, salt) => promisify(scrypt)(password.normalize('NFC'), salt, 32, { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });

/** Sets the password, or removes it with null. */
export async function setPassword(store, password, { password: old, ...settings } = store.read('settings')) {
  if (password !== null) {
    const salt = randomBytes(16).toString('base64');
    settings.password = { salt, hash: (await hashOf(password, salt)).toString('base64'), key: randomBytes(32).toString('base64') };
  }
  store.write('settings', settings);
}

const sign = (until, key) => createHmac('sha256', key).update(String(until)).digest('base64url');
const same = (a, b) => a.length === b.length && timingSafeEqual(a, b);
/** The header that signs a browser in, or out without a password. `encrypted`: it
 * asked over https, and then the cookie never travels without. At home there is only http. */
export function cookieFor(password, encrypted = false) {
  const until = Math.floor(Date.now() / 1000) + YEAR_S;
  const value = password ? `${until}.${sign(until, password.key)}` : '';
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${password ? YEAR_S : 0}${encrypted ? '; Secure' : ''}`;
}
export function isSignedIn(req, password) {
  if (!password) return true;
  const value = (req.headers.cookie || '').split(/; */).find(c => c.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1) || '';
  const [until, signature = ''] = value.split('.');
  return Number(until) > Date.now() / 1000 && same(Buffer.from(signature), Buffer.from(sign(until, password.key)));
}

// ---------------------------------------------------------------- guessing
/** Who guesses wrong has to wait, longer every time. Kept per address; a home
 * network's IPv6 addresses count as one, because a device can have millions. */
const guesses = new Map();
const whoAsks = req => { const a = req.socket.remoteAddress || ''; return a.includes('.') ? a : a.split(':').slice(0, 4).join(':'); };
const waitFor = who => Math.ceil(Math.max(0, (guesses.get(who)?.until ?? 0) - now()));
function guessedWrong(who) {
  const wrong = (guesses.get(who)?.wrong ?? 0) + 1;
  const wait = wrong <= FREE_TRIES ? 0 : Math.min(LONGEST_WAIT_S, 2 ** (wrong - FREE_TRIES));
  guesses.delete(who);
  if (guesses.size >= MOST_REMEMBERED) guesses.delete(guesses.keys().next().value);
  guesses.set(who, { wrong, until: now() + wait });
}

let queue = Promise.resolve();
const waiting = new Set();
/** One at a time: every check takes a tenth of a second of the computer that
 * plays the tree. And one per address: many guessing at once only make the
 * others wait a little, they do not keep them out. */
async function check(given, password, who) {
  waiting.add(who);
  const mine = queue.then(async () => {
    if (waitFor(who)) return false;
    const right = same(await hashOf(given, password.salt), Buffer.from(password.hash, 'base64'));
    if (right) guesses.delete(who); else guessedWrong(who);
    return right;
  });
  queue = mine.catch(() => {});
  try { return await mine; } finally { waiting.delete(who); }
}

// -------------------------------------------------------------------- page
/** In the language chosen on the page, or else the first of the browser's that we have texts for. */
async function texts(req) {
  const ours = fs.readdirSync(LOCALES);
  const chosen = /(?:^|; *)language=(\w+)/.exec(req.headers.cookie || '')?.[1] || '';
  const wanted = [chosen, ...(req.headers['accept-language'] || '').split(',')].map(l => l.trim().slice(0, 2).toLowerCase());
  const language = wanted.find(l => ours.includes(l)) || 'en';
  return { language, t: (await import(`../web/locales/${language}/sign_in.js`)).default };
}
const head = language => `<!DOCTYPE html>
<html lang="${language}">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Magic Fairy Tree</title>
<link rel="icon" href="icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="sign-in.css">
`;
export async function signInPage(req, res, status = 401, trouble = '', values = {}) {
  const { language, t } = await texts(req);
  const note = trouble && t[trouble].replace(/\{(\w+)\}/g, (all, key) => values[key]);
  send(res, status, `${head(language)}<form method="post" action="sign-in">
  <h1>Magic Fairy Tree</h1>
  <p>${t.why}</p>
  <label for="password">${t.password}</label>
  <input id="password" name="password" type="password" autocomplete="current-password" required autofocus${note ? ' aria-describedby="note"' : ''}>
  <p id="note" role="alert">${note}</p>
  <button>${t.go}</button>
</form>
`, 'text/html; charset=utf-8');
}

/** When the settings cannot be read, and so nobody knows whether there is a password. */
export async function damagedPage(req, res) {
  const { language, t } = await texts(req);
  send(res, 503, `${head(language)}<form>
  <h1>Magic Fairy Tree</h1>
  <p>${t.damaged}</p>
  <p><code>node tools/password.js</code></p>
  <p>${t.damaged_open}</p>
  <p><code>node tools/password.js --remove</code></p>
</form>
`, 'text/html; charset=utf-8');
}

/** Answers the form of the sign-in page. */
export async function signIn(req, res, password, encrypted) {
  const who = whoAsks(req), given = new URLSearchParams(await textBody(req)).get('password') || '';
  if (password) {
    const busy = waiting.has(who), right = !busy && !waitFor(who) && await check(given, password, who);
    if (!right) {
      const n = waitFor(who) || (busy ? 1 : 0);
      log('sign-in refused');
      return signInPage(req, res, n ? 429 : 401, n ? 'wait' : 'wrong', { n });
    }
    res.setHeader('Set-Cookie', cookieFor(password, encrypted));
  }
  res.writeHead(303, { Location: './', 'Cache-Control': 'no-store' });
  res.end();
}
