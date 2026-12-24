#!/usr/bin/env node
/* The site fairytree.app, the landing page and the online demo, as GitHub Pages gets it:
 *
 *   npm run site                   shows it on http://localhost:8790, straight from the files as they are now
 *   npm run site -- --port 9000    at another port
 *   node tools/site.js FOLDER      puts it into a new folder (.github/workflows/pages.yml)
 *
 * A film of the landing page can be started if it lies in landing/films/ (tools/landing.js); without it there is only
 * its picture. What the site has on YouTube, and what counts the visits, is in lib/online.js.
 *
 * The demo looks for a server first, as everywhere but on its own address. So here its address gets ?demo behind it:
 * nothing is asked, and the console stays empty as it does on fairytree.app.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { CHANGED_PAGES, DEMO, asPublished, fileAt, putTogether } from './lib/site.js';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.xml': 'application/xml',
  '.txt': 'text/plain; charset=utf-8',
  '.mp4': 'video/mp4',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

/** The bytes somebody asks for: films are fetched in pieces. `end` is the last one. */
function pieceOf(range, size) {
  const [, from, to] = /^bytes=(\d+)-(\d*)$/.exec(range) ?? [];
  if (!from || Number(from) >= size) return { start: 0, end: size - 1, status: 200 };
  return { start: Number(from), end: Math.min(Number(to || size - 1), size - 1), status: 206 };
}

function answer(request, response) {
  const { pathname, searchParams } = new URL(request.url, 'http://localhost');
  const address = decodeURIComponent(pathname).slice(1);
  if (address === `${DEMO}/` && !searchParams.has('demo')) {
    // The browser keeps what is behind the # by itself: the effect that a link of the landing page names.
    response.writeHead(302, { Location: `/${DEMO}/?demo` });
    response.end();
    return;
  }
  const file = path.posix.normalize(address).startsWith('..') ? '' : fileAt(address);
  if (!file) {
    // GitHub Pages leads from a folder to its address with a slash, too.
    const isFolder = fileAt(`${address}/`) !== '';
    response.writeHead(isFolder ? 301 : 404, isFolder ? { Location: `/${address}/` } : {});
    response.end();
    return;
  }
  const place = address === '' || address.endsWith('/') ? `${address}index.html` : address;
  if (CHANGED_PAGES.includes(place)) {
    response.writeHead(200, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-cache' });
    response.end(asPublished(place, fs.readFileSync(file, 'utf8')));
    return;
  }
  const { size } = fs.statSync(file);
  const { start, end, status } = pieceOf(request.headers.range ?? '', size);
  response.writeHead(status, {
    'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream',
    'Content-Length': end - start + 1,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-cache',
    ...(status === 206 && { 'Content-Range': `bytes ${start}-${end}/${size}` }),
  });
  if (request.method === 'HEAD') response.end();
  else fs.createReadStream(file, { start, end }).pipe(response);
}

const { values, positionals } = parseArgs({ options: { port: { type: 'string', default: '8790' } }, allowPositionals: true });
const [folder] = positionals;
if (folder) {
  putTogether(folder);
} else {
  const server = http.createServer(answer).listen(Number(values.port), '127.0.0.1', () => {
    const home = `http://localhost:${server.address().port}/`;
    console.log(`${home}\n${home}${DEMO}/?demo`);
  });
}
