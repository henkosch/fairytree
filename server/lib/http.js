/* What everybody needs who answers requests: how to say no, and how a file is sent.
 *
 * Whoever answers one returns what is sent, or throws Refused; api/api.js and api/web-server.js do the rest.
 */
import { open, realpath } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';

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
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.flac': 'audio/flac',
  '.ogg': 'audio/ogg',
};

/** Thrown by whoever finds out that a request asks for something that cannot be.
 * `error` is for the page, in few words, and `more` goes into the answer beside it. */
export class Refused extends Error {
  constructor(status, error, more = {}) {
    super(error);
    Object.assign(this, { status, more });
  }
}
export function need(isFine, status, error) {
  if (!isFine) throw new Refused(status, error);
}

/** Routes that read what is sent themselves, from request.raw, for it may be large: videos. */
export const withBytes = routes => async app => {
  // Whatever type it says it is: phones write some that Fastify does not take for one, as in codecs=avc1,mp4a.
  app.addHook('onRequest', async ({ raw }) => {
    delete raw.headers['content-type'];
  });
  app.removeAllContentTypeParsers();
  app.addContentTypeParser('*', (request, bytes, done) => done(null));
  routes(app);
};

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
  if (!found) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    return res.end('not found');
  }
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
