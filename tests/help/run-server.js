/* Starts the whole program for a test: a free port, a data folder of its own. */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after } from 'node:test';
import { eventually } from './fake-govee.js';

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-server-'));
export const DATA = path.join(ROOT, 'data');
const running = [];
export const stop = async server => {
  if (server.exitCode === null && !server.signalCode) {
    server.kill('SIGKILL');
    await new Promise(r => server.once('exit', r));
  }
};
after(async () => {
  await Promise.all(running.map(stop));
  fs.rmSync(ROOT, { recursive: true, force: true });
});

export async function start(...args) {
  const server = spawn(process.execPath, [
    path.join(import.meta.dirname, '..', '..', 'server.js'),
    '--port',
    '0',
    '--data',
    DATA,
    ...args,
  ]);
  running.push(server);
  let said = '';
  server.stdout.on('data', d => {
    said += d;
  });
  server.stderr.on('data', d => {
    said += d;
  });
  await eventually('the server listens', () => /localhost:\d+/.test(said));
  const port = Number(/localhost:(\d+)/.exec(said)[1]);
  const url = `http://localhost:${port}/`;
  const state = async () => (await fetch(url + 'api/state')).json();
  return {
    server,
    port,
    url,
    state,
    said: () => said,
    async playing() {
      let s;
      do {
        await new Promise(r => setTimeout(r, 50));
        s = await state();
      } while (!s.strings.length || !s.strings.every(x => x.playing));
      return s;
    },
    async post(what, body) {
      const r = await fetch(url + 'api/' + what, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: typeof body === 'string' ? body : JSON.stringify(body),
      });
      return { status: r.status, ...(await r.json()) };
    },
    /** A request exactly as written, also ones no browser would send: { status, headers, body }. */
    raw: (method, address, headers = {}, body = '') =>
      new Promise((resolve, reject) => {
        const r = http.request(
          {
            port,
            host: '127.0.0.1',
            method,
            path: address,
            headers: {
              host: 'localhost',
              ...(body && !headers['content-length'] && !headers['transfer-encoding']
                ? { 'content-length': Buffer.byteLength(body) }
                : {}),
              ...headers,
            },
          },
          answer => {
            let text = '';
            answer.on('data', d => {
              text += d;
            });
            answer.on('end', () => resolve({ status: answer.statusCode, headers: answer.headers, body: text }));
            answer.on('error', reject);
          },
        );
        r.on('error', reject);
        r.end(body);
      }),
  };
}
