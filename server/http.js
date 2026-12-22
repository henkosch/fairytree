/* Small helpers for answering requests. */
import { open } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { log } from '../common/log.js';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json',
  '.mp4': 'video/mp4', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };

const LARGE = 1e6;

export function send(res, status, body, type = 'application/json') {
  if (res.headersSent) return;                   // it has its answer already, or gave up
  // Something large that was refused before anybody read it: nobody waits for the rest.
  const { headers, readableFlowing } = res.req;
  if (readableFlowing === null && Number(headers['content-length']) > LARGE) res.setHeader('Connection', 'close');
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
/** Whatever goes wrong with a request ends there: the tree goes on. */
export function failed(res, e) {
  if (res.destroyed) return;                     // whoever asked is gone
  log('request failed:', e.message);
  if (res.headersSent) res.destroy(); else send(res, 500, { error: 'failed' });
}

/** The whole body. Its size was checked before (guard.js). */
export async function wholeBody(req) {
  const parts = [];
  for await (const part of req) parts.push(part);
  return Buffer.concat(parts);
}
export const textBody = async req => (await wholeBody(req)).toString('utf8');
/** Reads a small JSON object, then calls back with it. No body at all is {}. */
export async function jsonBody(req, res, then) {
  try {
    const text = await textBody(req);
    let body;
    try { body = JSON.parse(text || '{}'); } catch (e) { /* refused below */ }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return send(res, 400, { error: 'the body must be a JSON object' });
    await then(body);
  } catch (e) { failed(res, e); }
}

/** Videos need byte ranges, or iPhones will not play them. A browser keeps what
 * it got and asks only whether it is still the same (ETag), so scrolling back
 * and forth loads each video once. */
export async function sendFile(req, res, name) {
  let file, size, tag;
  try {
    file = await open(name);
    const about = await file.stat();
    if (!about.isFile()) throw new Error('not a file');
    size = about.size;
    tag = `"${size.toString(36)}-${Math.round(about.mtimeMs).toString(36)}"`;
  } catch (e) {
    await file?.close();
    return send(res, 404, 'not found', 'text/plain');
  }
  const head = { 'Content-Type': TYPES[path.extname(name)] || 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache', ETag: tag };
  if ((req.headers['if-none-match'] || '').split(/\s*,\s*/).some(t => t.replace(/^W\//, '') === tag)) { await file.close(); res.writeHead(304, head); return res.end(); }
  let first = 0, last = size - 1, status = 200;
  // A part goes with the parts the browser has only if the file is still the same.
  const wanted = req.headers['if-range'] && req.headers['if-range'] !== tag ? '' : req.headers.range;
  const m = /^bytes=(\d*)-(\d*)$/.exec(wanted || '');
  if (m && (m[1] || m[2])) {
    first = m[1] ? +m[1] : Math.max(0, size - +m[2]);
    if (m[1] && m[2]) last = Math.min(+m[2], last);
    if (first > last) { await file.close(); res.writeHead(416, { 'Content-Range': `bytes */${size}` }); return res.end(); }
    status = 206;
    head['Content-Range'] = `bytes ${first}-${last}/${size}`;
  }
  res.writeHead(status, { ...head, 'Content-Length': last - first + 1 });
  if (!size) { await file.close(); return res.end(); }
  // Closes the file, also when whoever asked goes away halfway.
  try { await pipeline(file.createReadStream({ start: first, end: last }), res); } catch (e) { res.destroy(); }
}
