/* The lights of one string: what is known about them, and one question to them,
 * with all that follows from the answer. light-monitor.js says when to ask.
 *
 *   they answer         and it is really this string: all is well. If they do not show
 *                       our frames, after a power cut or a Wi-Fi drop, they are told to. Right
 *                       after they were told to one such answer is enough, and later it takes two
 *                       If they shine while ours are off, they are switched off again
 *   another answers     the router has given the address to other lights: nothing is sent
 *                       there any more, and ours are looked for (`another string`)
 *   nobody answers      three times: then they are gone, and are looked for (`no answer`)
 *   they are taken      by another program, says the driver: nothing is sent, and nobody is
 *                       looked for (`port taken`)
 *   nobody can ask      the driver cannot do anything with the entry (`settings`), or another string
 *                       is in its way, and nobody is to play on it (`overlaps`)
 *   nobody can tell     lights that never answer: they are played on, and called `unsure`
 *
 * The words are the `detail` in the state. All that can make a string dark is in
 * docs/guide.md, "Why is a string dark?".
 */
import { applyGiven } from '../../shared/given.js';
import { now, sleep } from '../../shared/node/clock.js';
import { sameId } from '../../shared/same-lights.js';

const LOST_AFTER = 3;                    // questions in a row without an answer before a string counts as gone
const IDENTIFY_EVERY = 12;               // of the questions, also ask who it is: about once a minute
const SEARCH = 2;                        // times as long as an answer may take
const FIRST_WORD_S = 5;                   // so long somebody waits for lights that were just set up to say something
const BLANK_AFTER = 2;                   // answers in a row that our frames are not shown: one may be odd
const SHINING_AFTER = 2;                 // the same while ours are off: it may just be on its way
/** So long lights take until they show our pictures after they were told to. 0.6 s at most were measured, and it takes a
 * moment until they are told: who asks too early tells them again, and that throws a Govee string back. */
export const LIT_UP_S = 0.8;
/** An order that comes right after a question is lost on a Govee string in one of two tries. So long it is left alone
 * before it is told anything. */
const QUIET_S = 0.3;
const EARLY_S = 0.05;                    // timers are not exact
const IN_VAIN = 3;                       // so often started again without a picture, it is said (`not shown`)

/** What a question leads to. */
export const RESULT = {
  WELL: 'well',
  MOVED: 'moved',                        // found at a new address
  THERE: 'there',                        // it has just come, or only an answer got lost
  BEGUN: 'begun',                        // it was just told again to show our pictures
  TROUBLE: 'trouble',
};
const { WELL, MOVED, THERE, BEGUN, TROUBLE } = RESULT;

const withoutName = ({ name, ...entry }) => JSON.stringify(entry);
/** Whether two entries mean the same lights, perhaps under another name. */
const areSame = (one, other) => withoutName(one) === withoutName(other);

/** What is known about lights that nobody has asked yet. */
const nothingKnown = () => ({
  ok: null, detail: '',                  // whether they are well, null for not known yet, and why not
  seen: null,                            // when they last answered
  misses: 0, lost: 0,                    // questions without an answer: in a row, and all of them
  blank: 0, restarts: 0,                 // answers in a row that our frames are not shown; told again since then
  begunAt: -Infinity,                    // when they were told last to show our pictures
  isUnproven: false,                     // and since then nobody has heard that they do
  shining: 0,                            // answers in a row that they are on although ours are off
  wasOff: false,                         // switched off by the player, and no answer since they are on again
  isUnsure: false,                       // they never answer, so nobody can tell
  isHeld: false,                         // the player sends nothing for now: these are not our lights
  isOurs: false, doubts: 0, asked: 0,    // it said who it is; questions about that in vain; questions since then
});

/**
 * entry          of strings.json
 * drivers        all there are, or a promise of them
 * stringProcess  plays on these lights (string-process.js)
 * say(...what)   writes into the log
 * onFound(found)  { was, id, address }: the entry `was` like this, and now it is known who or where it is
 * onMoved()      it was found at a new address
 * isClosing()    whether everything ends
 */
export function openStringLights({ entry: firstEntry, drivers, pace, stringProcess, say, onFound, onMoved, isClosing }) {
  let entry = firstEntry;
  let driver;                            // its kind of lights, once they were opened
  let light = null;                      // the driver's string
  let handedOver = {};                   // { session }: what the lights gave us and only one process can hold, such as a login
  let known = nothingKnown();
  const timeout = 1000 * pace.answer;

  function closeLight() {
    light?.close();
    light = null;
    handedOver = {};
  }
  function hold(isOn) {
    if (known.isHeld === isOn) return;
    known.isHeld = isOn;
    stringProcess.tell({ hold: isOn });
  }
  function noteProblem(detail) {
    if (known.ok !== false || known.detail !== detail) say(detail);
    known.ok = false;
    known.detail = detail;
  }
  /** False if the driver cannot do anything with the entry, or must not. */
  async function openLight() {
    if (entry.isAside) {
      Object.assign(known, { ok: false, detail: 'overlaps' });
      return false;
    }
    try {
      driver = (await drivers).find(one => one.id === entry.driver);
      if (!driver) throw new Error(`no driver "${entry.driver}"`);
      light = await driver.open(entry);
    } catch (e) {
      if (known.detail !== 'settings') say(e.message);
      known.ok = false;
      known.detail = 'settings';
      return false;
    }
    if (!stringProcess.isRunning()) stringProcess.start();
    return true;
  }

  // --------------------------------------------------------------- where it is
  /** From now on more is known of it: its address, or its id. */
  function found(more) {
    const was = entry;
    entry = { ...entry, ...more };
    onFound({ was, id: entry.id, address: entry.address });
  }
  /** Looks for it everywhere. THERE: only an answer got lost. */
  async function search() {
    if (!entry.id) return TROUBLE;
    const all = await driver.discover({ timeout: SEARCH * timeout });
    const ours = all.find(one => sameId(one.id, entry.id));
    if (!ours || isClosing()) return TROUBLE;
    if (ours.address === entry.address) return THERE;
    say('found at a new address');
    closeLight();
    found({ address: ours.address });
    stringProcess.tell({ config: entry });
    onMoved();
    return MOVED;
  }
  /** Asks at its address who is there: 'ours', 'another', or 'unknown' if that question got no answer. */
  async function identify() {
    const { address } = entry, all = await driver.discover({ timeout, address });
    const there = all.find(one => one.address === address);
    if (!there?.id) return 'unknown';
    if (!entry.id) found({ id: there.id });
    return sameId(there.id, entry.id) ? 'ours' : 'another';
  }
  /** Is it really this string that has answered? It is not asked every time. 'unknown': it has never said. */
  async function whoAnswered() {
    if (!entry.address) return 'ours';
    if (known.isOurs) known.asked++;
    if (known.isOurs && known.asked < IDENTIFY_EVERY) return 'ours';
    const who = await identify();
    if (who === 'another') {
      known.isOurs = false;
      return who;
    }
    if (who === 'unknown' && entry.id) {
      // No answer proves nothing, so ask again. Lights that never say who they are are believed.
      known.doubts++;
      if (known.doubts < LOST_AFTER) return known.isOurs ? 'ours' : 'unknown';
    }
    Object.assign(known, { isOurs: true, doubts: 0, asked: 0 });
    return 'ours';
  }

  // --------------------------------------------------------------- the answers
  /** A driver never throws there; but one that somebody wrote may, or never come to an end. */
  function noHealth(e) {
    say(e.message);
    return { ok: false, detail: '' };
  }
  /** `hold`: somebody else is using these lights, so there is no need to look for them. */
  function noAnswer({ hold: isTaken, detail }) {
    known.lost++;
    known.misses++;
    known.isOurs = false;
    if (isTaken) hold(true);
    if (isTaken || known.misses >= LOST_AFTER) noteProblem(detail || 'no answer');
    return known.ok === false && !isTaken ? search() : TROUBLE;
  }
  function anotherAnswered() {
    noteProblem('another string');
    hold(true);
    return search();
  }
  /** Well, as far as they say. `detail` with it: they answer, and are dark all the same. */
  function noteWell(detail, isUnsure) {
    const isBack = known.ok === false, isNew = known.ok !== true;
    if (isUnsure && !known.isUnsure) say('never answers, so nobody can tell how it is');
    else if (isNew) say(isBack ? 'back' : 'answering');
    if (detail && detail !== known.detail) say(detail);
    Object.assign(known, { ok: true, detail, isUnsure, seen: isUnsure ? known.seen : now() });
    return { isBack, isNew };
  }
  /** Tells them to show our pictures. `isFirst`: not because it was in vain before. */
  async function begin(isFirst) {
    say('does not show our picture, starting it again');
    known.blank = 0;
    known.restarts++;
    await sleep(QUIET_S * 1000);
    // The player may have given them back meanwhile, or switched them off.
    if (isClosing() || stringProcess.stats().off) return TROUBLE;
    await light.start();
    stringProcess.tell({ start: true });
    Object.assign(known, { begunAt: now(), isUnproven: isFirst });
    return BEGUN;
  }
  async function oursAnswered(health, askedAt) {
    const { detail, ready, on, unsure = false } = health;
    if (stringProcess.stats().off) return offAnswered(health);
    known.shining = 0;
    // One that is off shows nothing, whatever it says of our pictures.
    const isShown = ready !== false && on !== false;
    if (isShown) known.restarts = 0;
    const isInVain = known.restarts >= IN_VAIN;
    const { isBack, isNew } = noteWell(detail || (isInVain ? 'not shown' : ''), unsure);
    hold(false);
    applyGiven(health, { session: share });
    // They need a moment. Telling them again meanwhile would only throw them back.
    const isEarly = askedAt - known.begunAt < LIT_UP_S - EARLY_S;
    if (isEarly && !isBack) return isNew ? THERE : WELL;
    const { isUnproven } = known;
    known.isUnproven = false;
    // A player gets its lights ready itself when it begins, so this is only for one that plays.
    known.blank = !isShown && stringProcess.stats().on ? known.blank + 1 : 0;
    // Did our first picture arrive? Better asked soon than at the usual pace.
    if (!known.blank) return isNew ? THERE : WELL;
    if (isBack) return begin(true);
    return isUnproven || known.blank >= BLANK_AFTER ? begin(false) : TROUBLE;
  }
  /** Ours are off, and the lights themselves should be. After a power cut, or if somebody has switched them on in
   * their own app, they shine by themselves. */
  async function offAnswered(health) {
    const { on, unsure = false } = health, { isBack, isNew } = noteWell('', unsure);
    hold(false);
    applyGiven(health, { session: share });
    known.shining = on ? known.shining + 1 : 0;
    known.blank = known.restarts = 0;
    if (!on) return isNew ? THERE : WELL;
    if (known.shining >= SHINING_AFTER || isBack) {
      // Some may not obey at all: that is no reason to fill the log.
      if (known.shining <= SHINING_AFTER) say('shines although the lights are off, switching it off again');
      await sleep(QUIET_S * 1000);
      if (stringProcess.stats().off) stringProcess.tell({ start: true });
    }
    return TROUBLE;
  }
  /** What they gave us with their answer. A driver takes it back with null. */
  function share(session) {
    if (JSON.stringify({ session }) === JSON.stringify(handedOver)) return;
    handedOver = { session };
    stringProcess.tell(handedOver);
  }

  return {
    /** Asks how they are, and does what has to be done about it. Resolves to one of RESULT. */
    async ask() {
      if (!light && !await openLight()) return TROUBLE;
      const { wasOff } = known, askedAt = now();
      const health = await light.health({ timeout, wasOff }).catch(noHealth);
      if (!health.ok) return noAnswer(health);
      if (wasOff && !stringProcess.stats().off) known.wasOff = false;
      known.misses = 0;
      const who = await whoAnswered();
      if (who === 'another') return anotherAnswered();
      return who === 'unknown' ? TROUBLE : oursAnswered(health, askedAt);
    },
    /** Only whether they answer just now. */
    async isThere() {
      const health = await light?.health({ timeout }).catch(noHealth);
      return !!health?.ok;
    },
    /** Where their LEDs are, by a map they have themselves (docs/contracts/driver.md). Null if they have none. */
    async points() {
      const isUnasked = () => !light || (light.points && known.ok === null);
      for (const end = now() + FIRST_WORD_S; isUnasked() && now() < end;) await sleep(100);
      return await light?.points?.() ?? null;
    },
    isAway: () => known.misses > 0,
    /** The player has told them to show our pictures from now on. */
    noteBegun() {
      Object.assign(known, { begunAt: now(), isUnproven: true });
    },
    /** The player has switched them off. */
    noteOff() {
      known.wasOff = true;
    },
    /** Another string was found where these are said to be: the next time they have to say who they are. */
    doubt() {
      Object.assign(known, { isOurs: false, doubts: 0 });
    },
    /** Gives them back in place of the player: they show what they have of their own. Only if they say now that they
     * are ours, and `isUnwanted()` at that very moment: nobody else may be playing on them. What is off stays off. */
    async giveBack(isUnwanted) {
      if (!light || !known.ok || known.isHeld || stringProcess.stats().off) return;
      try {
        const who = entry.address ? await identify() : 'ours';
        if (who === 'ours' && isUnwanted()) await light.stop();
      } catch (e) {
        say('not given back:', e.message);
      }
    },
    /** Whether an entry means these lights, perhaps under another name. */
    areThese: wanted => areSame(wanted, entry),
    /** Another string takes them now: from then on nobody asks them, nobody is logged in to them, and nothing is sent
     * there, not even by a player that is just being started. */
    async letGo() {
      hold(true);
      closeLight();
      await stringProcess.holdsStill();
    },
    /** Other lights take the place of these, or they only get another name. `release`: the ones before are
     * given back. Only while nobody is asking. */
    become(wanted, release) {
      const areThese = areSame(wanted, entry);
      entry = wanted;
      if (areThese) {
        // The search has just found them there. Whoever changes the strings has told the player to wait (supervisor.js).
        stringProcess.tell({ hold: known.isHeld });
        return;
      }
      closeLight();
      known = nothingKnown();
      stringProcess.tell({ config: entry, release, hold: false });
    },
    close: closeLight,
    entry: () => entry,
    /** What a new player has to know of them. */
    forPlayer: () => ({ config: entry, ...handedOver, hold: known.isHeld }),
    /** `seen`: when they last answered, on our clock; null if they never did. `sharing`: null until they are open. */
    state: () => ({
      leds: light?.leds ?? entry.leds ?? 0,
      sharing: light ? light.sharing ?? 1 : null,
      ok: known.ok, detail: known.detail, unsure: known.isUnsure, lost: known.lost,
      seen: known.seen,
    }),
  };
}
