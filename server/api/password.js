/* The optional password. It is never kept, only its scrypt hash, in settings.json.
 * That file is read at every request, so `node tools/password.js` works while the
 * server runs, and a new password signs out every device: the cookie of a browser
 * is signed with a key that is made with the password.
 */
import { createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { now } from '../../shared/node/clock.js';

const COOKIE = 'tree', YEAR_S = 365 * 24 * 3600;
/** A tenth of a second of work and 32 MB for every guess. */
const COST = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const HASH_BYTES = 32, SALT_BYTES = 16, KEY_BYTES = 32;
const FREE_TRIES = 3, LONGEST_WAIT_S = 60;
const MOST_REMEMBERED = 1000;            // addresses

const hashOf = (password, salt) => promisify(scrypt)(password.normalize('NFC'), salt, HASH_BYTES, COST);
const isEqual = (a, b) => a.length === b.length && timingSafeEqual(a, b);
const randomText = bytes => randomBytes(bytes).toString('base64');

async function keepable(password) {
  const salt = randomText(SALT_BYTES), hash = await hashOf(password, salt);
  return { salt, hash: hash.toString('base64'), key: randomText(KEY_BYTES) };
}
let asked = 0;
/** Sets the password, or removes it with null. If it is asked for once more while it is hashed, the later one
 * counts. `instead` are the settings to begin with if those in the store are damaged. */
export async function setPassword(store, password, instead) {
  const mine = ++asked, kept = password === null ? null : await keepable(password);
  if (mine !== asked) return;
  // Read only now: hashing takes a moment, and others save their settings in the same file.
  const { password: old, ...settings } = instead ?? store.read('settings');
  store.write('settings', kept ? { ...settings, password: kept } : settings);
}

const sign = (until, key) => createHmac('sha256', key).update(String(until)).digest('base64url');
/** The header that signs a browser in for a year, or out without a password. `encrypted`: it
 * asked over https, and then the cookie never travels without. At home there is only http. */
export function cookieFor(password, encrypted = false) {
  const until = Math.floor(Date.now() / 1000) + YEAR_S;
  const value = password ? `${until}.${sign(until, password.key)}` : '';
  const rules = ['Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${password ? YEAR_S : 0}`];
  return [`${COOKIE}=${value}`, ...rules, ...(encrypted ? ['Secure'] : [])].join('; ');
}
export function isSignedIn(req, password) {
  if (!password) return true;
  const cookies = (req.headers.cookie || '').split(/; */);
  const ours = cookies.find(cookie => cookie.startsWith(COOKIE + '='));
  const [until, signature = ''] = (ours ?? '').slice(COOKIE.length + 1).split('.');
  const isRight = isEqual(Buffer.from(signature), Buffer.from(sign(until, password.key)));
  return Number(until) > Date.now() / 1000 && isRight;
}

/** Checks guesses. Who guesses wrong has to wait, longer every time.
 *
 * Only one is checked at a time, for that takes a while on the computer that plays
 * the tree. And only one from each address: many guessing at once make the others
 * wait a little, they do not keep them out. */
export function openGuesses() {
  const guesses = new Map();             // address -> { wrong: how many, until: when it may try again }
  const waiting = new Set();             // addresses whose guess is being checked, or will be
  let queue = Promise.resolve();
  const waitOf = who => Math.ceil(Math.max(0, (guesses.get(who)?.until ?? 0) - now()));
  function noteWrong(who) {
    const wrong = (guesses.get(who)?.wrong ?? 0) + 1;
    const wait_s = wrong <= FREE_TRIES ? 0 : Math.min(LONGEST_WAIT_S, 2 ** (wrong - FREE_TRIES));
    guesses.delete(who);
    if (guesses.size >= MOST_REMEMBERED) guesses.delete(guesses.keys().next().value);
    guesses.set(who, { wrong, until: now() + wait_s });
  }
  async function check(given, password, who) {
    if (waitOf(who)) return false;
    const isRight = isEqual(await hashOf(given, password.salt), Buffer.from(password.hash, 'base64'));
    if (isRight) guesses.delete(who);
    else noteWrong(who);
    return isRight;
  }
  return {
    /** Resolves to { isRight, wait_s }: how long this address has to wait now. */
    async try(given, password, who) {
      if (waiting.has(who)) return { isRight: false, wait_s: waitOf(who) || 1 };
      if (waitOf(who)) return { isRight: false, wait_s: waitOf(who) };
      waiting.add(who);
      const mine = queue.then(() => check(given, password, who));
      queue = mine.catch(() => {});
      try {
        const isRight = await mine;
        return { isRight, wait_s: waitOf(who) };
      } finally {
        waiting.delete(who);
      }
    },
  };
}
