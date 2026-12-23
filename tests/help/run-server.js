/* Starts the whole program for a test: a free port, a data folder of its own. */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after } from 'node:test';
import './pretended-home.js';
import { eventually } from './wait.js';

const SERVER = path.join(import.meta.dirname, '..', '..', 'server.js');
const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-server-'));
/** The data folder of all servers this test file starts, one after the other. */
export const DATA = path.join(ROOT, 'data');
/** What is in one of its files: kept('strings'), kept('trees/2/look'). */
export const kept = name => JSON.parse(fs.readFileSync(path.join(DATA, name + '.json'), 'utf8'));

const running = [];
export async function stop(server) {
  if (server.exitCode !== null || server.signalCode) return;
  const ended = new Promise(done => server.once('exit', done));
  server.kill('SIGKILL');
  await ended;
}
after(async () => {
  await Promise.all(running.map(stop));
  fs.rmSync(ROOT, { recursive: true, force: true, maxRetries: 10 });
});

/** The server with these arguments besides, once it listens. */
export async function start(...args) {
  const server = spawn(process.execPath, [SERVER, '--port', '0', '--data', DATA, ...args]);
  running.push(server);
  let said = '';
  for (const output of [server.stdout, server.stderr]) {
    output.on('data', text => {
      said += text;
    });
  }
  const seen = () => said || '(the server said nothing)';
  const [, port] = await eventually('the server listens', () => /localhost:(\d+)/.exec(said), 60000, seen);
  return { server, said: () => said, ...requestsTo(Number(port), seen) };
}

function requestsTo(port, seen) {
  const url = `http://localhost:${port}/`;
  const addressOf = (what, tree) => `${url}api/${what}${tree ? `?tree=${tree}` : ''}`;
  /** What it answers: get('setup'), or of another tree get('setup', 2). */
  const get = async (what, tree) => (await fetch(addressOf(what, tree))).json();
  const state = tree => get('state', tree);

  return {
    port,
    url,
    get,
    state,
    /** The state, once every string plays. */
    playing: tree =>
      eventually(
        'every string plays',
        async () => {
          const now = await state(tree);
          return now.strings.length && now.strings.every(string => string.playing) && now;
        },
        60000,
        seen,
      ),
    /** The answer with its status. `body` may be a text: then it is sent as it is. */
    async post(what, body, tree) {
      const answer = await fetch(addressOf(what, tree), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: typeof body === 'string' ? body : JSON.stringify(body),
      });
      return { status: answer.status, ...(await answer.json()) };
    },
    raw: (method, address, headers, body) => raw(port, method, address, headers, body),
  };
}

/** A request exactly as written, also ones no browser would send: { status, headers, body }. */
function raw(port, method, address, headers = {}, body = '') {
  const saysLength = headers['content-length'] || headers['transfer-encoding'];
  const length = body && !saysLength ? { 'content-length': Buffer.byteLength(body) } : {};
  return new Promise((resolve, reject) => {
    const options = {
      port,
      host: '127.0.0.1',
      method,
      path: address,
      headers: { host: 'localhost', ...length, ...headers },
    };
    const request = http.request(options, answer => {
      let text = '';
      answer.on('data', piece => {
        text += piece;
      });
      answer.on('end', () => resolve({ status: answer.statusCode, headers: answer.headers, body: text }));
      answer.on('error', reject);
    });
    request.on('error', reject);
    request.end(body);
  });
}
