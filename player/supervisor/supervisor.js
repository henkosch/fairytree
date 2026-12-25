/* Keeps one tree running: the supervisor. Every string has a process that plays on
 * it (string-process.js), its lights (string-lights.js), and a monitor of them
 * (light-monitor.js), so a missing one never holds up the others. Here is what holds
 * them together: what all of them have to know, and which strings there are. Several
 * trees: player/trees.js.
 */
import { KEPT_S } from '../../effects/engine/hearing/heard.js';
import { USUAL_RATE } from '../../shared/frame-rate.js';
import { now as clock } from '../../shared/node/clock.js';
import { log } from '../../shared/node/log.js';
import { placeOf } from '../../shared/same-lights.js';
import { openLightMonitor } from './light-monitor.js';
import { LIT_UP_S, openStringLights } from './string-lights.js';
import { openStringProcess } from './string-process.js';

/** In seconds. The tests are less patient. */
const PACE = {
  check: 5,            // between two questions while all is well
  retry: 1,            // the first pause after something went wrong; it doubles
  longest: 10,         // up to this
  answer: 1,           // how long an answer may take
  forgive: 300,        // an effect that hung, and then played well for so long, may hang once more
  hung: 20,            // a player silent for this long is stopped; one that is starting gets three times as long
};
const REPORT_MS = 1000;                  // so often a player says how it is getting on

/** Starts playing on the strings of these entries (strings.json); with none it waits for configure().
 *
 * drivers        all there are, or a promise of them; `folder` has those of the owner's own, if there are any
 * label          stands before their numbers in the log, for a home with several trees
 * layout, show, light, fps     what all players have to know, see string/string-program.js: where the LEDs are, null
 *                for the ready-made tree; what to play; the brightness, { level, over_s }; the most frames a second
 * found(what)    { was, id, address }: the lights of an entry are at another address, or have said who they are
 * changed(strings)   how they are, see state(): whenever that is something else, once a second at most
 * mistake(what)  what a player says about an effect somebody wrote
 * stuck(code)    { id, version } of one whose process hung or ended twice on the same string
 * pace           instead of PACE
 */
export function openSupervisor(entries, {
  drivers, folder, label = '', layout = null, show, light = { level: 1, over_s: 0 }, fps: most = USUAL_RATE, pace: otherPace = {},
  found = () => {}, changed = () => {}, mistake = () => {}, stuck = () => {},
}) {
  const pace = { ...PACE, ...otherPace };
  /** What all players have been told last. `live`: pictures that come ahead of time cover the show, { start }. `sound`:
   * what the microphone has heard lately. */
  const now = { layout, show, light, fps: most, live: null, sound: [] };
  let strings = [];                      // in order: { player, lights, monitor }
  let changing = null;                   // a promise: other strings are being put in place
  let isClosing = false;
  let told = '[]';                       // how the strings are, as it was said last

  function newString(entry, i) {
    const n = i + 1, say = (...what) => log(`[${label}string ${n}]`, ...what);
    const greeting = () => {
      const { layout: itsLayout, show: itsShow, fps, live, sound } = now;
      const ahead = live && { live };
      return { layout: itsLayout, ...lights.forPlayer(), show: itsShow, light: { ...now.light, over_s: 0 }, fps, ...ahead, sound };
    };
    const stringProcess = openStringProcess({
      n, folder, pace, say, greeting, onMistake: mistake, onStuck: stuck,
      onSwitchedOff() {
        lights.noteOff();
        askSoon();
      },
      onBegun() {
        lights.noteBegun();
        askSoon();
      },
    });
    /** What the lights were told may have got lost. But a question on the heels of an order can swallow it. */
    const askSoon = () => setTimeout(monitor.wake, 1000 * LIT_UP_S).unref();
    const closing = () => isClosing;
    const lights = openStringLights({
      entry, drivers, pace, stringProcess, say, isClosing: closing, onFound: found, onMoved: () => doubtOthersAt(lights),
    });
    const monitor = openLightMonitor({ lights, stringProcess, pace, say, isClosing: closing });
    return { stringProcess, lights, monitor };
  }
  /** One string was found where another was thought to be. Until that one has said who it is, two players would
   * send to the same lights: so it is asked now, and not only when it is its turn, up to a minute later. */
  function doubtOthersAt(moved) {
    for (const { lights, monitor } of strings) {
      if (lights === moved || placeOf(lights.entry()) !== placeOf(moved.entry())) continue;
      lights.doubt();
      monitor.wake();
    }
  }
  function tellAll(news) {
    for (const { stringProcess } of strings) stringProcess.tell(news);
  }

  /** How each string is (player-api.md). */
  const state = () => strings.map(({ stringProcess, lights }) => {
    const { name, driver } = lights.entry(), { fps, late, points, off } = stringProcess.stats();
    const { leds, sharing, ok, detail, unsure, lost, seen } = lights.state();
    return {
      // A driver that somebody wrote may say anything there.
      name: name || '', driver, leds: Number(leds) || 0, points,
      sharing: sharing === null ? null : Math.max(1, Math.floor(sharing) || 1),
      // If the lights are to blame, they come first.
      ok, detail: ok !== false && stringProcess.isInVain() ? 'no player' : String(detail),
      ...(unsure && { unsure }),
      playing: ok === true && (fps > 0 || !!off) && points > 0, fps, late,
      lost, seen,
    };
  });
  /** Says how they are, if that is something else than what was said last, or `inAnyCase`. */
  function tellState(inAnyCase = false) {
    const how = state(), text = JSON.stringify(how);
    if (text === told && !inAnyCase) return;
    told = text;
    changed(how);
  }

  const watchdog = setInterval(() => {
    for (const { stringProcess } of strings) stringProcess.expectReport();
    tellState();
  }, REPORT_MS);
  // A player ends with this process by itself, unless it hangs.
  function killSilent() {
    for (const { stringProcess } of strings) stringProcess.killIfSilent();
  }
  process.on('exit', killSilent);

  /** Puts other strings in the place of those there are, see configure(). Lights that change their place are let go
   * there first: two players would write over each other, and two logins would end each other. Whoever gets such lights
   * waits for the string that had them, and for no other: one that does not answer keeps nobody else dark. */
  async function changeTo(next, { isTaken: isTakenElsewhere, areFree: areFreeElsewhere, left }) {
    if (isClosing) return;
    // Nobody plays on those that are set aside, so they are in nobody's place.
    const placeIn = entry => (entry.isAside ? Symbol('none') : placeOf(entry));
    const places = next.map(placeIn), old = strings, had = old.map(({ lights }) => placeIn(lights.entry()));
    const isTaken = i => places.includes(had[i]) || isTakenElsewhere(i);
    strings = next.map((entry, i) => old[i] ?? newString(entry, i));
    old.forEach((string, i) => {
      if (isTaken(i) && had[i] !== places[i]) string.stringProcess.tell({ hold: true });
    });
    const goings = old.map(() => Promise.withResolvers());
    const areFree = i => Promise.all([
      areFreeElsewhere(i), ...goings.filter((_, k) => k !== i && had[k] === places[i]).map(({ promise }) => promise),
    ]);
    const isUnchanged = (string, i) => JSON.stringify(string.lights.entry()) === JSON.stringify(next[i]);
    const inPlace = old.map(async (string, i) => {
      function letGo() {
        goings[i].resolve();
        // Lights that nobody wants are only given back when the change is over.
        if (isTaken(i)) left(i);
      }
      // Whatever is just asked of it, nobody has to wait for that.
      if (isUnchanged(string, i)) letGo();
      else if (i < next.length) await string.monitor.changeTo(next[i], { release: !isTaken(i), areFree: areFree(i), letGo });
      // Lights that move to another place in the order stay ours.
      else await string.monitor.leave(isTaken(i)).then(letGo);
      left(i);
    });
    strings.slice(old.length).forEach(({ monitor }, i) => monitor.begin(areFree(old.length + i)));
    await Promise.all(inPlace);
  }

  function showAtOnce(parts) {
    strings.forEach(({ stringProcess }, i) => parts[i] && stringProcess.tell({ received: parts[i] }));
  }
  function showAhead({ start, from, parts }) {
    if (now.live?.start !== start) {
      now.live = { start };
      tellAll({ live: now.live });
    }
    strings.forEach(({ stringProcess }, i) => parts[i] && stringProcess.tell({ pictures: { from, ...parts[i] } }));
  }

  strings = entries.map(newString);
  for (const { monitor } of strings) monitor.begin();

  return {
    setShow(next) {
      now.show = next;
      tellAll({ show: next });
    },
    /** The overall brightness, 0..1, reached within over_s seconds. */
    setLight(next) {
      now.light = next;
      tellAll({ light: next });
    },
    /** No more frames a second than that. */
    setFps(next) {
      now.fps = next;
      tellAll({ fps: next });
    },
    setLayout(next) {
      now.layout = next;
      tellAll({ layout: next });
    },
    /** What a microphone has heard, the next pieces (effects/engine/hearing/sound.js); null: nobody listens any more. */
    setSound(pieces) {
      const from = clock() - KEPT_S;
      now.sound = pieces ? [...now.sound.filter(({ at }) => at > from), ...pieces] : [];
      tellAll({ sound: pieces });
    },
    /** Finished pictures cover the show, for each string one of `parts`: { rgb, eased } is seen at once. With a `start`
     * they come ahead of their time: from number `from` on, 30 for each second since then, { leds, rgb }
     * (string/editor-pictures.js). */
    showPictures({ start = null, from, parts }) {
      if (start === null) showAtOnce(parts);
      else showAhead({ start, from, parts });
    },
    /** The last one stands still for `rest_s` seconds, and then fades. `start`: of those that come ahead of time. */
    endPictures({ start = null, rest_s, fade_s }) {
      if (start === null) return tellAll({ received: { rest_s, fade_s } });
      now.live = null;
      return tellAll({ live: { start, end: clock() + rest_s, fade_s } });
    },
    /** Other strings, while everything goes on. Resolves when they are in place. If some are just being put in place
     * these come after them: lights that are still being given back must not be begun with at the same time.
     *
     * For lights that go from one tree to another (player/trees.js); `i` is the number of a string:
     * isTaken(i)   whether another tree gets the lights of this one of before: then they are not given back
     * areFree(i)   a promise that never fails: no other tree has the lights of this one of the next any more
     * left(i)      is called, perhaps twice, when nobody here has the lights of this one of before any more */
    configure(next, { isTaken = () => false, areFree = () => null, left = () => {} } = {}) {
      const before = changing;
      const mine = (async () => {
        // If there is nothing to wait for, lights that change their place hold still at once.
        if (before) await before;
        await changeTo(next, { isTaken, areFree, left });
      })();
      // For who comes after it only the end counts.
      const over = mine.catch(() => {}).then(() => {
        if (changing === over) changing = null;
      });
      changing = over;
      return mine;
    },
    /** Lets a string blink for a few seconds, so its owner sees which one it is. False if it does not answer, or was
     * taken off the tree meanwhile. */
    async blink(i) {
      await changing;
      if (!strings[i]) return false;
      const { stringProcess, lights } = strings[i], isThere = await lights.isThere();
      if (isThere) stringProcess.tell({ blink: true });
      return isThere;
    },
    /** For each string where its LEDs are, as far as the lights know that themselves; null if they do not. */
    async points() {
      await changing;
      return Promise.all(strings.map(({ lights }) => lights.points().catch(() => null)));
    },
    /** The players' process ids; null for one that is just being started again. */
    players: () => strings.map(({ stringProcess }) => stringProcess.pid()),
    state, tellState,
    /** Gives the lights back and ends the players. `left(entry)` is called for each string when that is done. */
    async close(left = () => {}) {
      isClosing = true;
      clearInterval(watchdog);
      process.off('exit', killSilent);
      for (const { stringProcess } of strings) stringProcess.retire();
      await Promise.all(strings.map(async ({ stringProcess, monitor, lights }) => {
        await stringProcess.end();
        monitor.wake();
        await monitor.ended();
        left(lights.entry());
      }));
    },
  };
}
