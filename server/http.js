/* Reading requests and answering them.
 *
 * Whoever handles a request of the page is a function of one object,
 * { body, req, res, url, ... }. What it returns is sent: an object as JSON, a
 * text or bytes as they are. If it cannot do what was asked it throws Refused. respond()
 * does all the rest, so no handler ever sends anything itself, but for what an
 * AnswerInPieces says.
 */
import { open, realpath } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { log } from '../shared/node/log.js';
import { NotSaved } from './store.js';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css',
  '.json': 'application/json',
  '.mp4': 'video/mp4',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};
const PLAIN_TEXT = 'text/plain; charset=utf-8', BYTES = 'application/octet-stream';
const LARGE = 1e6;

/** Thrown by whoever finds out that a request asks for something that cannot be.
 * `error` is for the page, in few words, and `more` goes into the answer beside it. */
export class Refused extends Error {
  constructor(status, error, more = {}) {
    super(error);
    Object.assign(this, { status, more });
  }
}
/** Returned by a handler whose answer has no end: `begin(res)` writes to it whenever there is something, until the page
 * goes away. Always bytes: a proxy such as that of Home Assistant hands each piece on at once, but would keep texts back to
 * make them smaller (should_compress in homeassistant/components/hassio/http.py). */
export class AnswerInPieces {
  constructor(begin) {
    this.begin = begin;
  }
}
/** Marks a handler that reads the body itself: a video, or the bytes of pictures. */
export const takesBytes = handler => Object.assign(handler, { takesBytes: true });
/** Marks a handler that has nothing to do with the trees, or opens the home anew itself (lasting-home.js). */
export const outsideHome = handler => Object.assign(handler, { outsideHome: true });

/** Has a request answered. `find()` resolves to { handler, about }: who answers it, and what they get to know besides the
 * request itself; or it throws Refused. */
export async function respond(req, res, find) {
  try {
    let { handler, about } = await find(), body;
    if (req.method !== 'GET' && !handler.takesBytes) {
      body = await jsonBody(req);
      // That may have taken a minute, and what was found before may be gone.
      ({ handler, about } = await find());
    }
    const answer = await handler({ ...about, req, res, body });
    if (answer instanceof AnswerInPieces) return sendInPieces(res, answer);
    send(res, 200, answer, typeOf(answer));
  } catch (e) {
    if (e instanceof Refused) refuse(res, e);
    else if (e instanceof NotSaved) notSaved(res, e);
    else failed(res, e);
  }
}
function typeOf(answer) {
  if (answer instanceof Uint8Array) return BYTES;
  return typeof answer === 'string' ? PLAIN_TEXT : TYPES['.json'];
}
function sendInPieces(res, { begin }) {
  if (res.destroyed) return;
  // The second is for nginx, which many have in front of it: by itself it waits until it has some thousand bytes.
  res.writeHead(200, { 'Content-Type': BYTES, 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
  begin(res);
}
function refuse(res, { status, message, more }) {
  if (!res.destroyed) send(res, status, { error: message, ...more });
}

/** Whoever set something hears that it did not work: it would be gone after a restart. */
function notSaved(res, e) {
  log(e.message);
  if (!res.destroyed) send(res, 507, { error: 'not saved' });
}

export function send(res, status, body, type = TYPES['.json']) {
  if (res.headersSent) return;                   // it has its answer already, or gave up
  // Something large that was refused before anybody read it: nobody waits for the rest.
  const { headers, readableFlowing } = res.req;
  if (readableFlowing === null && Number(headers['content-length']) > LARGE) res.setHeader('Connection', 'close');
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || body instanceof Uint8Array ? body : JSON.stringify(body));
}
/** Whatever goes wrong with a request ends there: the tree goes on. */
export function failed(res, e) {
  if (res.destroyed) return;                     // whoever asked is gone
  log('request failed:', e.message);
  if (res.headersSent) res.destroy();
  else send(res, 500, { error: 'failed' });
}

/** The whole body. Its size was checked before (guard.js). */
export async function wholeBody(req) {
  const parts = [];
  for await (const part of req) parts.push(part);
  return Buffer.concat(parts);
}
export const textBody = async req => (await wholeBody(req)).toString('utf8');
/** A small JSON object. No body at all is {}. */
async function jsonBody(req) {
  const text = await textBody(req);
  let body = null;
  try {
    body = JSON.parse(text || '{}');
  } catch (e) { /* refused below */ }
  if (body && typeof body === 'object' && !Array.isArray(body)) return body;
  throw new Refused(400, 'the body must be a JSON object');
}

/** Whether a file is there under just this name in its folder. Windows and Macs also find it with other capitals, and
 * Windows with a dot at the end: then the same file would have several addresses, and not all rules for it would
 * hold for each. */
export async function isNamedSo(folder, name) {
  try {
    return (await realpath(path.join(folder, name))).endsWith(path.join(path.sep, name));
  } catch (e) {
    return false;                                // there is none
  }
}
/** Videos need byte ranges, or iPhones will not play them. A browser keeps what
 * it got and asks only whether it is still the same (ETag), so scrolling back
 * and forth loads each video once. */
export async function sendFile(req, res, name) {
  const found = await openFile(name);
  if (!found) return send(res, 404, 'not found', 'text/plain');
  const { file, size, tag } = found;
  const head = {
    'Content-Type': TYPES[path.extname(name)] || 'application/octet-stream',
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-cache',
    ETag: tag,
  };
  const end = async (status, headers) => {
    await file.close();
    res.writeHead(status, headers);
    res.end();
  };
  if (isKnown(req, tag)) return end(304, head);
  const range = rangeOf(req, size, tag);
  if (range && range.first > range.last) return end(416, { 'Content-Range': `bytes */${size}` });
  if (!size) return end(200, { ...head, 'Content-Length': 0 });

  const { first, last } = range ?? { first: 0, last: size - 1 };
  res.writeHead(range ? 206 : 200, {
    ...head,
    ...(range && { 'Content-Range': `bytes ${first}-${last}/${size}` }),
    'Content-Length': last - first + 1,
  });
  try {
    await pipeline(file.createReadStream({ start: first, end: last }), res);
  } catch (e) {
    res.destroy();
  } finally {
    await file.close();                          // whoever asked may have gone before the first byte
  }
}
/** { file, size, tag }, or null if there is no such file. */
async function openFile(name) {
  let file = null;
  try {
    file = await open(name);
    const about = await file.stat();
    if (!about.isFile()) throw new Error('not a file');
    return { file, size: about.size, tag: `"${about.size.toString(36)}-${Math.round(about.mtimeMs).toString(36)}"` };
  } catch (e) {
    await file?.close();
    return null;
  }
}
/** Whether the browser has this very file already. */
function isKnown({ headers }, tag) {
  const known = (headers['if-none-match'] || '').split(/\s*,\s*/);
  return known.some(one => one.replace(/^W\//, '') === tag);
}
/** The part that is asked for, { first, last } with the last byte included, or null for all of it. */
function rangeOf({ headers }, size, tag) {
  // A part goes with the parts the browser has only if the file is still the same.
  if (headers['if-range'] && headers['if-range'] !== tag) return null;
  const [, from, to] = /^bytes=(\d*)-(\d*)$/.exec(headers.range || '') ?? [];
  if (from) return { first: Number(from), last: to ? Math.min(Number(to), size - 1) : size - 1 };
  // Only a second number: so many bytes from the end.
  return to ? { first: Math.max(0, size - Number(to)), last: size - 1 } : null;
}
