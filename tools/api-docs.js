#!/usr/bin/env node
/* Makes the description of the web API, docs/api/openapi.json, from the schemas (server/api/schemas), and shows it in a
 * browser, on this computer only. "Try it out" there sends real requests: this program hands them on to a running
 * server, because that one refuses those of every page that is not its own.
 *
 *   npm run api-docs                               to http://localhost:8765
 *   npm run api-docs -- http://ADDRESS:8765        to another one
 *   npm run api-docs -- --port 8800                shows it at another port than 8766
 *   npm run api-docs -- --write                    only writes the file
 */
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { openApiOf, written } from './lib/openapi.js';

const ROOT = path.join(import.meta.dirname, '..'), FOLDER = path.join(ROOT, 'docs', 'api');
const DOCUMENT = path.join(FOLDER, 'openapi.json');
const FILES = {
  '/': [path.join(FOLDER, 'index.html'), 'text/html; charset=utf-8'],
  '/openapi.json': [DOCUMENT, 'application/json'],
};
/** Nobody but this computer reaches it. */
const HERE = '127.0.0.1';
const isRequest = address => address.startsWith('/api/') || address === '/sign-in';

const { values, positionals } = parseArgs({
  options: { port: { type: 'string', default: '8766' }, write: { type: 'boolean' } },
  allowPositionals: true,
});
const tree = positionals[0] ?? 'http://localhost:8765';
if (!URL.canParse(tree) || !/^https?:$/.test(new URL(tree).protocol)) {
  console.error(`${tree} is no address of a server: it looks like http://localhost:8765`);
  process.exit(1);
}

function writeDocument() {
  const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const text = `${written(openApiOf(version))}\n`;
  if (fs.existsSync(DOCUMENT) && fs.readFileSync(DOCUMENT, 'utf8') === text) return;
  fs.writeFileSync(DOCUMENT, text);
  console.log('written anew: docs/api/openapi.json');
}

function refuse(res, status, error) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error }));
}
/** The server looks at who asks, and so does this: other websites must not get to the tree by way of it. */
function isFromHere({ headers }) {
  const { port } = server.address();
  const names = [`${HERE}:${port}`, `localhost:${port}`];
  return names.includes(headers.host) && (!headers.origin || names.includes(headers.origin.replace('http://', '')));
}
/** Hands a request on, and the answer back, piece by piece: one of them has no end. */
function handOn(req, res) {
  const url = new URL(req.url, tree);
  const { host, origin, referer, ...headers } = req.headers;
  const asked = (url.protocol === 'https:' ? https : http).request(url, { method: req.method, headers }, answer => {
    res.writeHead(answer.statusCode, answer.headers);
    answer.pipe(res);
  });
  asked.on('error', () => (res.headersSent ? res.destroy() : refuse(res, 502, `no server answers at ${tree}`)));
  res.on('close', () => asked.destroy());
  req.pipe(asked);
}

const server = http.createServer((req, res) => {
  if (!isFromHere(req)) return refuse(res, 403, 'asked from another website');
  const [address] = req.url.split('?');
  if (isRequest(address)) return handOn(req, res);
  if (!Object.hasOwn(FILES, address)) return refuse(res, 404, 'unknown');
  const [file, type] = FILES[address];
  res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  return res.end(fs.readFileSync(file));
});
server.on('error', e => {
  console.error(e.code === 'EADDRINUSE' ? `port ${values.port} is taken: choose another with --port` : e.message);
  process.exit(1);
});

writeDocument();
if (!values.write) {
  server.listen(Number(values.port), HERE, () => {
    console.log(`The web API: http://${HERE}:${server.address().port}`);
    console.log(`"Try it out" there sends real requests to ${tree}`);
  });
}
