/* Who may ask, and how. Any website open in a browser on the home network can
 * send requests here, so every request must come from our own page (or from a
 * program), under a name that can only mean this computer.
 */
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

export const HEADERS = {
  // Everything the page uses comes from here, and no script is written into it.
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self'",
    "img-src 'self' data: blob:",
    "media-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'self'",
  ].join('; '),
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  // Whoever sends a file says otherwise (lib/http.js).
  'Cache-Control': 'no-store',
  // So tools/install.js knows whom it reached.
  Server: 'magic-fairy-tree',
};

/** Where the code of the effect editor runs: a page that may do nothing but what
 * its own policy says, and that belongs to no website, however it is opened. */
export const SANDBOX = '/frontend/sandbox/frame.html';
const frame = fs.readFileSync(path.join(import.meta.dirname, '..', '..', SANDBOX), 'utf8');
const [, sandboxed] = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(frame);
export const SANDBOX_POLICY = `${sandboxed}; frame-ancestors 'self'; sandbox allow-scripts`;

/** The folders the page is made of. Of all that lies beside them, such as the settings in data/, nothing is
 * ever sent. They have the same places in the browser as on the disk, so an import means the same file in both;
 * and on GitHub Pages, too (.github/workflows/pages.yml). */
export const PAGE_FOLDERS = ['effects', 'frontend', 'shared'];
/** The page itself. It is at /, for its links begin there. */
export const PAGE = '/frontend/index.html';
/** What only Node can use. */
const NOT_FOR_BROWSERS = '/shared/node/';
/** Whether a file of the page may be there. Everybody may load it before signing in: it is the program itself, as it
 * is shipped. The folders are a list on purpose: nothing personal ever belongs into one of them.
 * `address`: the path of the request, from the first slash on. */
export function isPublic(address) {
  const [, first, ...rest] = address.split('/');
  return rest.length > 0 && PAGE_FOLDERS.includes(first) && address !== PAGE && !address.startsWith(NOT_FOR_BROWSERS);
}

const own = os.hostname().toLowerCase();
/** A page elsewhere can point its own name at our address and then read our
 * answers ("DNS rebinding"). Names that nobody on the internet can own are safe:
 * addresses, names without a dot, and the endings kept for home networks. */
function isOurs(name) {
  const isAddress = net.isIP(name.replace(/^\[|\]$/g, '')) !== 0;
  return isAddress || !name.includes('.') || /\.(local|localhost|lan|internal|home\.arpa)$/.test(name) || name === own;
}
/** From here Home Assistant asks, for people who have signed in there. Nobody else can have this address:
 * it is on the network inside that computer. (developers.home-assistant.io/docs/apps/presentation#ingress) */
const HOME_ASSISTANT = '172.30.32.2';
export const isFromHomeAssistant = ({ socket }) =>
  !!process.env.TREE_HOME_ASSISTANT && socket.remoteAddress === HOME_ASSISTANT;
const isOnlyThere = () => process.env.TREE_HOME_ASSISTANT === 'only';
/** Whether a connection is taken at all. As an app of Home Assistant the page is only there, unless
 * its owner has opened it to the home network. From the computer itself Docker asks whether all is well. */
export const mayConnect = ({ remoteAddress }) => !isOnlyThere() || [HOME_ASSISTANT, '127.0.0.1'].includes(remoteAddress);
/** Whether all is well, and not a word about the tree: for the HEALTHCHECK in the Dockerfile. */
export const HEALTH = '/api/health';
export const isAboutHealth = ({ method }, address) => method === 'GET' && address === HEALTH;
/** Everything else is refused there: the app shares the network of the computer, so every other app that does the
 * same comes from this computer, too, and nobody has looked at who that is. */
export const mayAskMore = req => !isOnlyThere() || isFromHomeAssistant(req);

const parse = address => (URL.canParse(address) ? new URL(address) : null);

/** The owner's own names for the tree, each as { name, origin }. Somebody may say just the name, or how the page is
 * opened, 'https://tree.example.com:8443': `origin` is that, null for just a name. */
function knownNames(names) {
  const all = [...(Array.isArray(names) ? names : []), ...(process.env.TREE_NAMES || '').split(',')];
  return all.map(one => String(one).trim().toLowerCase()).filter(Boolean).map(one => {
    const whole = /^https?:/.test(one) ? parse(one) : null;
    return { name: whole?.hostname ?? one, origin: whole?.origin ?? null };
  });
}
const isAmong = (known, name) => known.some(one => one.name === name);
/** Whether the page that asks is ours. A proxy may ask us under another name than the browser asked it. Behind other
 * ports of the same name there may be pages of other programs, so just a name means the usual ones only. */
function isOurPage(from, host, known) {
  const itsNames = known.filter(({ name }) => name === from.hostname);
  if (itsNames.some(({ origin }) => origin === from.origin)) return true;
  const isAnyWay = itsNames.length === 0 || itsNames.some(({ origin }) => origin === null);
  return isAnyWay && (from.host === host || (itsNames.length > 0 && from.port === ''));
}

/** Whether the browser asked over https, through the owner's reverse proxy: the
 * proxy says so, and one of its names was asked for. The proxy may ask us under another name. */
export function isEncrypted({ headers }, names) {
  if ((headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase() !== 'https') return false;
  const asked = [headers.host, headers['x-forwarded-host'], (headers.origin || '').replace(/^https:\/\//, '')];
  return asked.some(host => host && isAmong(knownNames(names), parse('http://' + host)?.hostname));
}

/** Why a request is refused before anything of its body is read, as [status, reason], or null if it is fine. `largest`: so
 * many bytes it may have. `names` are the owner's own names for the tree (knownNames), for example behind a reverse proxy.
 * TREE_NAMES has more of them, for Docker, where the settings are out of reach. */
export function refusal(req, largest, names = []) {
  // Home Assistant asks under its own names, and has looked at who asks it.
  const refused = isFromHomeAssistant(req) ? null : strangeness(req, names);
  if (refused) return refused;
  if (req.method !== 'GET' && req.method !== 'POST') return [405, 'method'];

  if (req.headers['transfer-encoding']) return [411, 'the length is missing'];
  return Number(req.headers['content-length'] || 0) > largest ? [413, 'too large'] : null;
}
/** Why the name that was asked for, or the page that asks, is not ours; null if both are. */
function strangeness(req, names) {
  const known = knownNames(names);
  const { host = '', origin = null } = req.headers;
  const here = /^[\w.:[\]-]+$/.test(host) && parse('http://' + host);
  if (!here) return [400, 'no proper host name'];
  const name = here.hostname.replace(/\.$/, '');
  if (!isOurs(name) && !isAmong(known, name)) {
    const advice = 'if it is yours, add it to "names" in data/settings.json, or to TREE_NAMES';
    return [403, `the name ${name} is not known here; ${advice}`];
  }
  // Only a page says where it is from.
  if (origin === null) return null;
  const from = parse(origin);
  if (from && isOurPage(from, here.host, known)) return null;
  const isAlmostKnown = from && isAmong(known, from.hostname);
  return [403, isAlmostKnown ? `asked from ${from.origin}; if it is yours, add exactly that to the names` : 'asked from another website'];
}
