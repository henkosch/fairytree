/* Keeps the tree running: starts one player per string, starts a player again
 * that stops, and watches the lights.
 *
 * The lights are asked how they are every few seconds. Lights that come back
 * from a power cut or a Wi-Fi drop answer but do not show our frames; then they
 * are told to. Lights that do not answer are asked again after growing pauses,
 * and looked for at other addresses. Every string has its own watch, so a
 * missing one never holds up the others.
 */
import path from 'node:path';
import { fork } from 'node:child_process';
import { findDrivers } from '../drivers/index.js';
import { log } from '../server/log.js';
import { now } from './clock.js';

/** In seconds. The tests are less patient. */
const PACE = {
  check: 5,            // between two questions while all is well
  retry: 1,            // the first pause after something went wrong; it doubles
  longest: 10,         // up to this
  answer: 1,           // how long an answer may take
  hung: 20,            // a player silent for this long is stopped
};
const LOST_AFTER = 3;  // questions in a row without an answer before a string counts as gone
const GOODBYE_S = 2;   // for the players to give the lights back at the end

/** An id in the settings may be only the end of the real one, as in the old lamps.json. */
const sameId = (real, ours) => !!real && !!ours && String(real).toLowerCase().endsWith(String(ours).toLowerCase());

/** Starts playing `configs` (the entries of strings.json).
 * `show` is { id, params, start }; `save` is called with the entries when one changed. */
export async function keep(configs, { layout = null, show, save = () => {}, pace: ownPace = {} }) {
  const pace = { ...PACE, ...ownPace }, drivers = await findDrivers(undefined, log);
  let closing = false;
  const strings = configs.map((config, i) => ({
    n: i + 1, config, light: null, player: null, ready: false,
    ok: null, detail: '', seen: null, misses: 0, lost: 0, idle: 0, hold: false,
    wake: null, again: pace.retry,     // ends its pause; seconds before its next player
    stats: { fps: 0, late: 0, points: 0 }, silent: 0,
  }));
  const say = (s, ...what) => log(`[string ${s.n}]`, ...what);
  /** Only once a player has asked for everything: before that it would hear half of the story. */
  const tell = (s, news) => { if (s.ready && s.player?.connected) s.player.send(news, () => {}); };

  // ---------------------------------------------------------------- players
  function startPlayer(s) {
    if (closing) return;
    const child = fork(path.join(import.meta.dirname, 'player.js'), [String(s.n)], { stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
    const began = now();
    s.player = child; s.silent = 0; s.ready = false;
    for (const out of [child.stdout, child.stderr]) out.on('data', d => String(d).split(/\r?\n/).forEach(line => line.trim() && say(s, line)));
    child.on('error', e => say(s, 'player:', e.message));
    child.on('message', ({ ready, ...stats }) => {
      s.silent = 0;
      if (ready) { s.ready = true; tell(s, { layout, config: s.config, show, hold: s.hold }); }
      else s.stats = stats;
    });
    child.on('exit', (code, signal) => {
      s.player = null; s.stats = { ...s.stats, fps: 0 };
      if (closing) return;
      const pause = now() - began > 30 ? pace.retry : s.again;
      s.again = Math.min(pace.longest, pause * 2);
      say(s, `player stopped (${signal || code}), starting again in ${pause} s`);
      setTimeout(startPlayer, pause * 1000, s).unref();
    });
  }
  // Counted in reports missed, not in time passed: after the computer slept no
  // player has reported for hours, and nothing is wrong.
  const watchdog = setInterval(() => {
    for (const s of strings) if (s.player && ++s.silent > pace.hung) { say(s, 'player hangs'); s.silent = 0; s.player.kill('SIGKILL'); }
  }, 1000);
  // A player ends with this process by itself, unless it hangs.
  const killHung = () => { for (const s of strings) if (s.player && s.silent > 3) s.player.kill('SIGKILL'); };
  process.on('exit', killHung);

  // --------------------------------------------------------------- watching
  const driverOf = s => drivers.find(d => d.id === s.config.driver);
  function problem(s, detail) {
    if (s.ok !== false || s.detail !== detail) say(s, detail);
    s.ok = false; s.detail = detail;
  }
  function hold(s, on) { if (s.hold !== on) { s.hold = on; tell(s, { hold: on }); } }
  function change(s, settings) {
    s.config = { ...s.config, ...settings };
    configs = strings.map(other => other.config);
    save(configs);
  }

  /** Looks for a string that is not at its address any more. True if it moved. */
  async function search(s) {
    if (!s.config.id) return false;
    const found = (await driverOf(s).discover({ timeout: 2000 * pace.answer })).find(f => sameId(f.id, s.config.id));
    if (!found || found.address === s.config.address || closing) return false;
    say(s, 'found at a new address');
    s.light.close(); s.light = null;
    change(s, { address: found.address });
    tell(s, { config: s.config });
    return true;
  }
  /** Is it really this string? The router may have given its address to another. */
  async function isOurs(s) {
    const found = (await driverOf(s).discover({ timeout: 1000 * pace.answer, address: s.config.address })).find(f => f.address === s.config.address);
    if (!found?.id) return true;       // it cannot say
    if (!s.config.id) change(s, { id: found.id });
    return sameId(found.id, s.config.id);
  }

  /** One question to one string. Resolves to 'well', 'moved' or 'trouble'. */
  async function check(s) {
    if (!s.light) {
      try { s.light = await driverOf(s).open(s.config); }
      catch (e) {
        if (s.detail !== 'settings') say(s, driverOf(s) ? e.message : `no driver "${s.config.driver}"`);
        s.ok = false; s.detail = 'settings';
        return 'trouble';
      }
      if (!s.player) startPlayer(s);
    }
    const health = await s.light.health({ timeout: 1000 * pace.answer });
    if (!health.ok) {
      s.lost++; s.misses++;
      if (health.hold) hold(s, true);
      if (health.hold || s.misses >= LOST_AFTER) problem(s, health.detail || 'no answer');
      return s.ok === false && !health.hold && await search(s) ? 'moved' : 'trouble';
    }
    s.misses = 0;
    const returned = s.ok === false;
    if (s.ok !== true) {
      if (s.config.address && !await isOurs(s)) {
        problem(s, 'another string'); hold(s, true);
        return await search(s) ? 'moved' : 'trouble';
      }
      say(s, returned ? 'back' : 'answering');
    }
    s.ok = true; s.detail = health.detail || ''; s.seen = now();
    hold(s, false);
    // A player gets its lights ready itself when it begins, so this is only for one
    // that plays. Twice in a row, so one odd answer does not blank it.
    s.idle = health.ready === false && s.stats.fps > 0 ? s.idle + 1 : 0;
    if (!s.idle) return 'well';
    if (s.idle >= 2 || returned) {
      s.idle = 0;
      say(s, 'does not show our picture, starting it again');
      await s.light.start();
      tell(s, { start: true });
    }
    return 'trouble';
  }
  async function watch(s) {
    let pause = pace.retry;
    while (!closing) {
      let result = 'trouble';
      try { result = await check(s); } catch (e) { say(s, 'check failed:', e.message); }
      if (closing) break;
      if (result !== 'trouble') pause = pace.retry;
      const wait = { well: pace.check, moved: 0, trouble: pause }[result];
      if (result === 'trouble') pause = Math.min(pace.longest, pause * 2);
      await new Promise(resolve => {
        const timer = setTimeout(resolve, wait * 1000);
        s.wake = () => { clearTimeout(timer); resolve(); };
      });
    }
    s.light?.close();
  }
  const watches = strings.map(watch);

  return {
    setShow(next) { show = next; for (const s of strings) tell(s, { show }); },
    setLayout(next) { layout = next; for (const s of strings) tell(s, { layout }); },
    /** The players' process ids; null for one that is just being started again. */
    players: () => strings.map(s => s.player?.pid ?? null),
    /** For the page. */
    state: () => strings.map(s => ({
      name: s.config.name || '', driver: s.config.driver,
      leds: s.light?.leds ?? s.config.leds ?? 0, points: s.stats.points,
      ok: s.ok, detail: s.detail,
      playing: s.stats.fps > 0, fps: s.stats.fps, late: s.stats.late,
      lost: s.lost, seen_s: s.seen === null ? null : Math.round(now() - s.seen),
    })),
    /** Gives the lights back and ends the players. */
    async close() {
      closing = true;
      clearInterval(watchdog);
      process.off('exit', killHung);
      await Promise.all(strings.map(s => s.player && new Promise(gone => {
        const child = s.player, late = setTimeout(() => child.kill('SIGKILL'), GOODBYE_S * 1000);
        child.on('exit', () => { clearTimeout(late); gone(); });
        if (child.connected) child.disconnect();
      })));
      for (const s of strings) s.wake?.();
      await Promise.all(watches);
    },
  };
}
