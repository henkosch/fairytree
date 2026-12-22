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
import { findDrivers, sameId } from '../drivers/index.js';
import { log } from '../common/log.js';
import { now } from '../common/clock.js';

/** In seconds. The tests are less patient. */
const PACE = {
  check: 5,            // between two questions while all is well
  retry: 1,            // the first pause after something went wrong; it doubles
  longest: 10,         // up to this
  answer: 1,           // how long an answer may take
  forgive: 300,        // a player that hung because of an effect, and then played well for so long, may hang once more
  hung: 20,            // a player silent for this long is stopped; one that is starting gets three times as long
};
const LOST_AFTER = 3;  // questions in a row without an answer before a string counts as gone
const IDENTIFY_EVERY = 12;   // of the questions, also ask who it is: about once a minute
const GOODBYE_S = 2;   // for the players to give the lights back at the end

/** Starts playing `configs` (the entries of strings.json).
 * `label` stands before the strings' numbers in the log, for a home with several trees.
 * `show` is { id, effect, params, start, fade_s } and `light` { level, over_s }, see player.js; `save` is called with the entries when one changed.
 * About effects somebody wrote (`show.code`): `mistake` is called with what a player says about one,
 * `stuck` with the code of one that brought the same string to a standstill twice. */
export async function keep(configs, { layout = null, show, light = { level: 1, over_s: 0 }, label = '', save = () => {}, mistake = () => {}, stuck = () => {}, pace: ownPace = {} }) {
  const pace = { ...PACE, ...ownPace }, drivers = await findDrivers(log);
  let closing = false;
  const unasked = () => ({
    ok: null, detail: '', seen: null, misses: 0, lost: 0, idle: 0, hold: false,
    known: false, doubts: 0, asked: 0,  // is it the string we think, and since when was that not checked
  });
  const newString = (config, i) => ({
    n: i + 1, config, light: null, session: undefined, player: null, ended: null, ready: false,
    ...unasked(),
    wake: null, again: pace.retry,     // ends its pause; seconds before its next player
    next: null, leaving: false,        // other lights take its place; it is not wanted any more
    stats: { fps: 0, late: 0, points: 0 }, silent: 0,
    well: 0, blamed: null,             // seconds of good play since it hung, and the version of the effect it hung with
  });
  let strings = configs.map(newString);
  let live;                              // while a browser's pictures cover the show: { start }
  const say = (s, ...what) => log(`[${label}string ${s.n}]`, ...what);
  /** Only once a player has asked for everything: before that it would hear half of the story. */
  const tell = (s, news) => { if (s.ready && s.player?.connected) s.player.send(news, () => {}); };

  // ---------------------------------------------------------------- players
  function startPlayer(s) {
    if (closing || s.leaving || s.player) return;
    const began = now();
    let child;
    try { child = fork(path.join(import.meta.dirname, '..', 'player', 'player.js'), [String(s.n)], { stdio: ['ignore', 'pipe', 'pipe', 'ipc'] }); }
    catch (e) { return startAgain(s, e.message, began); }
    s.player = child; s.silent = 0; s.ready = false;
    let over;
    s.ended = new Promise(resolve => { over = resolve; });
    for (const out of [child.stdout, child.stderr]) out.on('data', d => String(d).split(/\r?\n/).forEach(line => line.trim() && say(s, line)));
    // One that could not even start says so here, and never exits.
    child.on('error', e => { say(s, 'player:', e.message); if (!child.pid) gone('not started'); });
    child.on('message', ({ ready, mistake: made, ...stats }) => {
      s.silent = 0;
      if (made) return mistake(made);
      if (ready) { s.ready = true; tell(s, { layout, config: s.config, session: s.session, show, light: { ...light, over_s: 0 }, hold: s.hold, live }); }
      else { s.stats = stats; if (++s.well > pace.forgive) s.blamed = null; }
    });
    child.on('exit', (code, signal) => gone(signal || code));
    function gone(why) {
      s.player = null; s.stats = { ...s.stats, fps: 0 };
      over();
      if (!closing && !s.leaving) startAgain(s, why, began);
    }
  }
  function startAgain(s, why, began) {
    const pause = now() - began > 30 ? pace.retry : s.again;
    s.again = Math.min(pace.longest, pause * 2);
    say(s, `player stopped (${why}), starting again in ${pause} s`);
    setTimeout(startPlayer, pause * 1000, s).unref();
  }
  /** The player gives the lights back and ends. */
  async function endPlayer(s) {
    if (!s.player) return;
    const child = s.player, late = setTimeout(() => child.kill('SIGKILL'), GOODBYE_S * 1000);
    if (child.connected) child.disconnect();
    await s.ended;
    clearTimeout(late);
  }
  // Counted in reports missed, not in time passed: after the computer slept no
  // player has reported for hours, and nothing is wrong.
  const watchdog = setInterval(() => {
    for (const s of strings) if (s.player && ++s.silent > pace.hung * (s.ready ? 1 : 3)) {
      const { code } = show;               // stuck() puts another show in its place
      say(s, 'player hangs'); s.silent = 0; s.well = 0; s.player.kill('SIGKILL');
      if (!s.ready || !code) continue;
      // Once may be the computer, and then it is all strings at the same time. The
      // second time it is the effect: it would run into the same endless loop for ever.
      if (s.blamed === code.version) stuck(code);
      s.blamed = code.version;
    }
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
  /** The lights come first: a full disk only means that it is tried again later. */
  let unsaved = false;
  function saveConfigs() {
    // What was just set up counts, not the lights it is taking the place of.
    try { save(strings.map(s => s.next?.config ?? s.config)); unsaved = false; }
    catch (e) { if (!unsaved) log('strings.json not saved:', e.message); unsaved = true; }
  }
  /** What the lights gave us and only one process can hold goes on to the player. */
  function share(s, session) {
    if (JSON.stringify(session) === JSON.stringify(s.session)) return;
    s.session = session;
    tell(s, { session });
  }

  /** Looks for a string that does not answer, everywhere. Resolves to 'moved',
   * to 'there' if only an answer got lost, or to 'trouble'. */
  async function search(s) {
    if (!s.config.id) return 'trouble';
    const found = (await driverOf(s).discover({ timeout: 2000 * pace.answer })).find(f => sameId(f.id, s.config.id));
    if (!found || closing) return 'trouble';
    if (found.address === s.config.address) return 'there';
    say(s, 'found at a new address');
    s.light.close(); s.light = null; s.session = undefined;
    s.config = { ...s.config, address: found.address };
    tell(s, { config: s.config });
    saveConfigs();
    return 'moved';
  }
  /** Is it really this string? The router may have given its address to another.
   * Resolves to 'ours', 'another', or 'unknown' if that question got no answer. */
  async function identify(s) {
    const found = (await driverOf(s).discover({ timeout: 1000 * pace.answer, address: s.config.address })).find(f => f.address === s.config.address);
    if (!found?.id) return 'unknown';
    if (!s.config.id) { s.config = { ...s.config, id: found.id }; saveConfigs(); }
    return sameId(found.id, s.config.id) ? 'ours' : 'another';
  }

  /** One question to one string. Resolves to 'well', 'moved', 'there' or 'trouble'. */
  async function check(s) {
    if (unsaved) saveConfigs();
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
      s.lost++; s.misses++; s.known = false;
      if (health.hold) hold(s, true);
      if (health.hold || s.misses >= LOST_AFTER) problem(s, health.detail || 'no answer');
      return s.ok === false && !health.hold ? search(s) : 'trouble';
    }
    s.misses = 0;
    if (s.config.address && (!s.known || ++s.asked >= IDENTIFY_EVERY)) {
      const who = await identify(s);
      if (who === 'another') {
        s.known = false;
        problem(s, 'another string'); hold(s, true);
        return search(s);
      }
      // No answer proves nothing, so ask again. Lights that never say who they are are believed.
      if (who === 'unknown' && s.config.id && ++s.doubts < LOST_AFTER) { if (!s.known) return 'trouble'; }
      else { s.known = true; s.doubts = 0; s.asked = 0; }
    }
    const returned = s.ok === false, newly = s.ok !== true;
    if (newly) say(s, returned ? 'back' : 'answering');
    s.ok = true; s.detail = health.detail || ''; s.seen = now();
    hold(s, false);
    if (health.session !== undefined) share(s, health.session);
    // A player gets its lights ready itself when it begins, so this is only for one
    // that plays. Twice in a row, so one odd answer does not blank it.
    s.idle = health.ready === false && s.stats.fps > 0 ? s.idle + 1 : 0;
    // Did our first picture arrive? Better asked soon than at the usual pace.
    if (!s.idle) return newly ? 'there' : 'well';
    if (s.idle >= 2 || returned) {
      s.idle = 0;
      say(s, 'does not show our picture, starting it again');
      await s.light.start();
      tell(s, { start: true });
    }
    return 'trouble';
  }
  /** Other lights for a string, or another name. Between two questions, so nothing is using the old ones. */
  function changeOver(s) {
    const { config, release, done } = s.next, { name, ...lights } = config, { name: before, ...old } = s.config;
    s.next = null; s.config = config;
    if (JSON.stringify(lights) !== JSON.stringify(old)) {
      s.light?.close(); s.light = null; s.session = undefined;
      Object.assign(s, unasked());
      tell(s, { config, release, hold: false });
    }
    done();
  }
  async function watch(s) {
    let pause = pace.retry;
    while (!closing && !s.leaving) {
      if (s.next) { changeOver(s); pause = pace.retry; }
      let result = 'trouble';
      const missing = s.misses > 0;
      try { result = await check(s); } catch (e) { say(s, 'check failed:', e.message); }
      if (closing || s.leaving) break;
      if (s.next) continue;
      // Long pauses are for lights that are away, not for ones that just came back.
      if (result !== 'trouble' || (missing && !s.misses)) pause = pace.retry;
      const wait = { well: pace.check, moved: 0, there: pause, trouble: pause }[result];
      if (result === 'trouble') pause = Math.min(pace.longest, pause * 2);
      await new Promise(resolve => {
        const timer = setTimeout(resolve, wait * 1000);
        s.wake = () => { clearTimeout(timer); resolve(); };
      });
    }
    if (s.leaving) await endPlayer(s);
    s.light?.close();
    s.next?.done();
  }
  for (const s of strings) s.watching = watch(s);
  /** Which lights an entry means. Simulated ones are nobody's. */
  const lightsOf = c => (c.address ? `${c.driver} ${c.address}` : null);

  return {
    setShow(next) { show = next; for (const s of strings) tell(s, { show }); },
    /** The overall brightness, 0..1, reached within over_s seconds. */
    setLight(next) { light = next; for (const s of strings) tell(s, { light }); },
    setLayout(next) { layout = next; for (const s of strings) tell(s, { layout }); },
    /** Pictures from a browser cover the show from `start` on, until they fade out at `end` (server/live.js). */
    setLive(next) { live = next.end === undefined ? next : undefined; for (const s of strings) tell(s, { live: next }); },
    /** Some of these pictures, from number `from` on: for each string { leds, rgb }. */
    addPictures(from, parts) { strings.forEach((s, i) => parts[i] && tell(s, { pictures: { from, ...parts[i] } })); },
    /** Other strings, while everything goes on. Resolves when they are in place. */
    async configure(next) {
      const wanted = next.map(lightsOf), old = strings;
      strings = next.map((config, i) => old[i] || newString(config, i));
      const changed = next.slice(0, old.length).map((config, i) => new Promise(done => {
        old[i].next?.done();
        old[i].next = { config, release: !wanted.includes(lightsOf(old[i].config)), done };
        old[i].wake?.();
      }));
      const gone = old.slice(next.length).map(s => {
        // Lights that move to another place in the order stay ours.
        if (wanted.includes(lightsOf(s.config))) tell(s, { hold: true });
        s.leaving = true; s.wake?.();
        return s.watching;
      });
      for (const s of strings.slice(old.length)) s.watching = watch(s);
      await Promise.all([...changed, ...gone]);
    },
    /** Lets a string blink for a few seconds, so its owner sees which one it is. False if it does not answer. */
    async blink(i) {
      const s = strings[i], health = await s.light?.health({ timeout: 1000 * pace.answer });
      if (health?.ok) tell(s, { blink: true });
      return !!health?.ok;
    },
    /** The players' process ids; null for one that is just being started again. */
    players: () => strings.map(s => s.player?.pid ?? null),
    /** For the page. */
    state: () => strings.map(s => ({
      name: s.config.name || '', driver: s.config.driver,
      leds: s.light?.leds ?? s.config.leds ?? 0, points: s.stats.points,
      ok: s.ok, detail: s.detail,
      playing: s.ok === true && s.stats.fps > 0 && s.stats.points > 0, fps: s.stats.fps, late: s.stats.late,
      lost: s.lost, seen_s: s.seen === null ? null : Math.round(now() - s.seen),
    })),
    /** Gives the lights back and ends the players. */
    async close() {
      closing = true;
      clearInterval(watchdog);
      process.off('exit', killHung);
      await Promise.all(strings.map(endPlayer));
      for (const s of strings) s.wake?.();
      await Promise.all(strings.map(s => s.watching));
    },
  };
}
