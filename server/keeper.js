/* Keeps the tree running: the supervisor. Every string has a process that plays on
 * it (player-process.js), its lights (string-lights.js), and a watch over them
 * (light-watch.js), so a missing one never holds up the others. Here is what holds
 * them together: what all players have to know, and which strings there are.
 */
import { findDrivers, placeOf } from '../player/drivers/index.js';
import { withLimits } from '../shared/node/driver-limits.js';
import { log } from '../shared/node/log.js';
import { USUAL_RATE } from '../shared/frame-rate.js';
import { openWatch } from './light-watch.js';
import { openPlayer } from './player-process.js';
import { LIT_UP_S, openStringLights } from './string-lights.js';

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

/** Starts playing on the strings of these entries (strings.json).
 *
 * label          stands before their numbers in the log, for a home with several trees
 * layout, show, light, fps     what all players have to know, see player.js: where the LEDs are, null for the
 *                ready-made tree; what to play; the brightness, { level, over_s }; the most frames a second
 * save(entries)  is called when one has changed; if that is an error it is tried again later
 * mistake(what)  what a player says about an effect somebody wrote
 * received(what) what covers the show, as the players get it: { parts }, or { end } (picture-stream.js)
 * stuck(code)    { id, version } of one whose process hung or ended twice on the same string
 *                These four may become others later (goOnFor)
 * pace           instead of PACE
 */
export async function openSupervisor(entries, {
  label = '', layout = null, show, light = { level: 1, over_s: 0 }, fps: most = USUAL_RATE, pace: otherPace = {},
  save = () => {}, mistake = () => {}, stuck = () => {}, received = () => {},
}) {
  const drivers = withLimits(await findDrivers(log)), pace = { ...PACE, ...otherPace };
  /** What all players have been told last. `live`: a browser's pictures cover the show, { start }. */
  const now = { layout, show, light, fps: most, live: undefined };
  let strings = [];                      // in order: { player, lights, watch }
  let changing = null;                   // a promise: other strings are being put in place
  let waiting = 0;                       // changes that come after that
  let isClosing = false;
  let owner = { save, mistake, stuck, received };

  // The lights come first: a full disk only means that it is tried again later.
  let isUnsaved = false;
  function saveEntries() {
    // Those of now are not wanted any more, and the next ones are in the file already.
    if (waiting) {
      isUnsaved = true;
      return;
    }
    try {
      owner.save(strings.map(({ watch }) => watch.entryToKeep()));
      isUnsaved = false;
    } catch (e) {
      if (!isUnsaved) log('strings.json not saved:', e.message);
      isUnsaved = true;
    }
  }
  function saveAgain() {
    if (isUnsaved) saveEntries();
  }

  function newString(entry, i) {
    const n = i + 1, say = (...what) => log(`[${label}string ${n}]`, ...what);
    const greeting = () => {
      const { layout: itsLayout, show: itsShow, fps, live } = now;
      return { layout: itsLayout, ...lights.forPlayer(), show: itsShow, light: { ...now.light, over_s: 0 }, fps, live };
    };
    const player = openPlayer({
      n, pace, say, greeting,
      onMistake: what => owner.mistake(what),
      onStuck: code => owner.stuck(code),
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
    const askSoon = () => setTimeout(watch.wake, 1000 * LIT_UP_S).unref();
    const closing = () => isClosing;
    const lights = openStringLights({
      entry, drivers, pace, player, say, isClosing: closing,
      onEntry: saveEntries,
      onMoved: () => doubtOthersAt(lights),
    });
    const watch = openWatch({ lights, player, pace, say, beforeEach: saveAgain, isClosing: closing });
    return { player, lights, watch };
  }
  /** One string was found where another was thought to be. Until that one has said who it is, two players would
   * send to the same lights: so it is asked now, and not only when it is its turn, up to a minute later. */
  function doubtOthersAt(found) {
    for (const { lights, watch } of strings) {
      if (lights === found || placeOf(lights.entry()) !== placeOf(found.entry())) continue;
      lights.doubt();
      watch.wake();
    }
  }
  function tellAll(news) {
    for (const { player } of strings) player.tell(news);
  }

  const watchdog = setInterval(() => {
    for (const { player } of strings) player.expectReport();
  }, REPORT_MS);
  // A player ends with this process by itself, unless it hangs.
  function killSilent() {
    for (const { player } of strings) player.killIfSilent();
  }
  process.on('exit', killSilent);

  /** Puts other strings in the place of those there are. Lights that change their place are let go there first: two
   * players would write over each other, and two logins would end each other. Whoever gets such lights waits for the
   * string that had them, and for no other: one that does not answer keeps nobody else dark. */
  async function changeTo(next) {
    if (isClosing) return;
    const places = next.map(placeOf), old = strings, placeNow = ({ lights }) => placeOf(lights.entry());
    const isWanted = string => places.includes(placeNow(string));
    strings = next.map((entry, i) => old[i] ?? newString(entry, i));
    old.forEach((string, i) => {
      if (isWanted(string) && placeNow(string) !== places[i]) string.player.tell({ hold: true });
    });
    const had = old.map(string => ({ place: placeNow(string), ...Promise.withResolvers() }));
    const areFree = i => Promise.all(had.filter(({ place }, k) => k !== i && place === places[i]).map(({ promise }) => promise));
    const changed = old.map((string, i) => {
      const { resolve: letGo } = had[i], isTaken = isWanted(string);
      if (i < next.length) return string.watch.changeTo(next[i], { release: !isTaken, areFree: areFree(i), letGo });
      // Lights that move to another place in the order stay ours.
      return string.watch.leave(isTaken).then(letGo);
    });
    strings.slice(old.length).forEach(({ watch }, i) => watch.begin(areFree(old.length + i)));
    await Promise.all(changed);
  }

  strings = entries.map(newString);
  for (const { watch } of strings) watch.begin();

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
    /** Pictures from a browser cover the show from `start` on, until they fade out at `end` (server/live.js). */
    setLive(next) {
      now.live = next.end === undefined ? next : undefined;
      tellAll({ live: next });
    },
    /** Some of these pictures, from number `from` on: for each string { leds, rgb }. */
    addPictures(from, parts) {
      strings.forEach(({ player }, i) => {
        if (parts[i]) player.tell({ pictures: { from, ...parts[i] } });
      });
    },
    /** A picture of another light program for the lights, now: for each string { rgb } (server/received.js). */
    receive(parts) {
      strings.forEach(({ player }, i) => {
        if (parts[i]) player.tell({ received: parts[i] });
      });
      owner.received({ parts });
    },
    /** It stands still for `rest_s` seconds, and then fades. */
    endReceived({ rest_s, fade_s }) {
      tellAll({ received: { rest_s, fade_s } });
      owner.received({ end: { rest_s, fade_s } });
    },
    /** Other strings, while everything goes on. Resolves when they are in place. If some are just being put in place
     * these come after them: lights that are still being given back must not be begun with at the same time.
     * `areFree`: a promise that never fails. The new ones may only be begun with when it is over. */
    configure(next, areFree = null) {
      const before = changing;
      const mine = (async () => {
        if (before || areFree) {
          waiting++;
          await before;
          await areFree;
          waiting--;
        }
        await changeTo(next);
      })();
      // For who comes after it only the end counts.
      const over = mine.catch(() => {}).then(() => {
        if (changing === over) changing = null;
      });
      changing = over;
      return mine;
    },
    /** The strings it plays on now, as in strings.json. */
    entries: () => strings.map(({ lights }) => lights.entry()),
    /** From now on it plays for somebody else, who is told what these four say: { save, mistake, stuck, received }. */
    goOnFor(next) {
      owner = next;
    },
    /** Lets a string blink for a few seconds, so its owner sees which one it is. False if it does not answer. */
    async blink(i) {
      await changing;
      const { player, lights } = strings[i], isThere = await lights.isThere();
      if (isThere) player.tell({ blink: true });
      return isThere;
    },
    /** Where the LEDs of a string are, as far as its lights know that themselves; null if they do not. */
    async pointsOf(i) {
      await changing;
      return strings[i].lights.points();
    },
    /** The players' process ids; null for one that is just being started again. */
    players: () => strings.map(({ player }) => player.pid()),
    /** For the page, see docs/api/openapi.json. */
    state: () => strings.map(({ player, lights }) => {
      const { name, driver } = lights.entry(), { fps, late, points, off } = player.stats();
      const { leds, ok, detail, unsure, lost, seen_s } = lights.state();
      return {
        name: name || '', driver, leds, points,
        // If the lights are to blame, they come first.
        ok, detail: ok !== false && player.isInVain() ? 'no player' : detail,
        ...(unsure && { unsure }),
        playing: ok === true && (fps > 0 || !!off) && points > 0, fps, late,
        lost, seen_s,
      };
    }),
    /** Gives the lights back and ends the players. */
    async close() {
      isClosing = true;
      clearInterval(watchdog);
      process.off('exit', killSilent);
      for (const { player } of strings) player.retire();
      await Promise.all(strings.map(({ player }) => player.end()));
      for (const { watch } of strings) watch.wake();
      await Promise.all(strings.map(({ watch }) => watch.ended()));
    },
  };
}
