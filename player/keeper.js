/* Keeps the tree running: starts one player per string, restarts a player
 * that stops, and watches the strings over the network.
 *
 * Only this process listens for the strings' replies (port 4002), so it is
 * also the lock: a second server cannot start, and no player can run
 * without its server (a player ends when its server does).
 *
 * Every few seconds each string is asked whether DreamView is on. A string
 * that comes back from a power cut or a Wi-Fi drop is out of it and shows
 * its own colour; then its player is told to switch it on again.
 */
import dgram from 'node:dgram';
import path from 'node:path';
import { fork } from 'node:child_process';
import { LAMPS, REPLY_PORT, Lamp } from './lamp.js';
import { chosen } from './choice.js';

const CHECK_S = 5;            // how often each string is asked
const LOST_AFTER = 3;         // unanswered checks in a row before a string counts as gone
const RESTART_S = 3;          // pause before a stopped player is started again

const stamp = () => new Date().toLocaleTimeString();

/** Starts watching (and, with players, playing). Resolves once port 4002 is ours. */
async function keep({ players = true } = {}) {
  const sock = dgram.createSocket('udp4');
  await new Promise((res, rej) => {
    sock.once('error', e => rej(e.code === 'EADDRINUSE'
      ? new Error(`port ${REPLY_PORT} is taken: another server or an old player is already running`) : e));
    sock.bind(REPLY_PORT, res);
  });

  const strings = LAMPS.map(({ ip, id }, i) => ({
    n: i + 1, lamp: new Lamp(ip, id, sock), child: null,
    ok: null, seen: 0, misses: 0, dreamview: null, off: 0, identified: false,
  }));

  // ---------------------------------------------------------------- players
  function start(s) {
    if (!players) return;
    const child = fork(path.join(import.meta.dirname, 'player.js'), ['run', String(s.n)], { stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
    s.child = child;
    const prefix = line => line && console.log(stamp(), `[string ${s.n}]`, line);
    for (const out of [child.stdout, child.stderr]) out.on('data', d => String(d).split(/\r?\n/).forEach(prefix));
    child.on('exit', code => {
      s.child = null;
      if (stopping) return;
      console.log(stamp(), `[string ${s.n}] player stopped (${code}), starting again in ${RESTART_S} s`);
      setTimeout(() => { if (!stopping) start(s); }, RESTART_S * 1000);
    });
  }
  let stopping = false;
  const stopAll = () => { stopping = true; for (const s of strings) if (s.child) s.child.kill(); };
  process.on('exit', stopAll);
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { stopAll(); setTimeout(() => process.exit(0), 300); });
  strings.forEach(start);

  // --------------------------------------------------------------- watching
  async function check(s) {
    if (!s.identified) {
      // Once: is it really this string? A Wi-Fi change can swap the addresses.
      const info = await s.lamp.read('scan', { account_topic: 'reserve' });
      if (info) {
        s.identified = true;
        if (info.sku !== 'H80C4' || !(info.device || '').endsWith(s.lamp.suffix))
          console.log(stamp(), `[string ${s.n}] WARNING: ${s.lamp.ip} answers as ${info.sku} ${info.device}, not this string (check lamps.json)`);
      }
    }
    const on = await s.lamp.streaming();
    if (on === null) {
      if (++s.misses === LOST_AFTER && s.ok !== false) {
        s.ok = false;
        console.log(stamp(), `[string ${s.n}] not answering (Wi-Fi or power?)`);
      }
      return;
    }
    if (s.ok !== true) console.log(stamp(), `[string ${s.n}] ${s.ok === false ? 'back' : 'answering'}`);
    s.ok = true; s.misses = 0; s.seen = Date.now(); s.dreamview = on;
    // Out of DreamView while it should play: twice in a row, so one odd answer does not blank it.
    const playing = players && s.child && chosen() && chosen() !== 'stop';
    s.off = playing && on === 0 ? s.off + 1 : 0;
    if (s.off >= 2) {
      s.off = 0;
      const status = await s.lamp.read('devStatus');
      if (status && status.onOff === 0) { console.log(stamp(), `[string ${s.n}] was switched off, switching on`); s.lamp.send('turn', { value: 1 }); }
      console.log(stamp(), `[string ${s.n}] out of DreamView, switching it on again`);
      s.child.send('stream');
    }
  }
  (async function watch() {
    while (!stopping) {
      for (const s of strings) await check(s).catch(e => console.log(stamp(), `[string ${s.n}] check failed:`, e.message));
      await new Promise(r => setTimeout(r, CHECK_S * 1000));
    }
  })();

  return {
    /** For the pages: is each string answering, and since when not. */
    state: () => strings.map(s => ({ string: s.n, ok: s.ok, playing: !!s.child, seen_s: s.seen ? Math.round((Date.now() - s.seen) / 1000) : null })),
  };
}

export { keep };
