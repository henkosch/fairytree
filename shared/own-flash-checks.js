/* Which shows somebody made or is just tuning flash: finding that out is called a
 * check. It looks at the pictures of half a minute, so it takes a while, and the
 * answers are kept. The server asks for all trees of the home, the online demo for the
 * one on the screen.
 */

const SECONDS = 30;
const SECONDS_TUNING = 15;
/** So many answers about tuned shows are remembered. */
const MOST_KNOWN = 300;
/** What could not be checked, perhaps because the computer was busy, is tried again after so long. */
const AGAIN_MS = 5 * 60e3;

/** Checks one after the other in the background. What fails is neither harmless nor not: it is left out for a
 * while, and then tried again.
 *
 * next(isLeftOut)   the next one to be checked, { id, key }, nothing if there is none; `isLeftOut(key)`
 * check(one)        checks it and notes the answer
 * done()            is called when there is no next one
 */
export function openBackground({ next, check, done = () => {}, log = () => {}, again_ms = AGAIN_MS }) {
  let running = null;
  let timer = null;
  let isClosed = false;
  const failed = new Set();
  const isLeftOut = key => failed.has(key);

  async function goThrough() {
    for (let one = next(isLeftOut); one && !isClosed; one = next(isLeftOut)) {
      try {
        await check(one);
      } catch (e) {
        if (isClosed) return;
        failed.add(one.key);
        log('not checked for flashing:', one.id, e.message);
      }
    }
    if (isClosed) return;
    done();
    if (!failed.size) return;
    timer = setTimeout(run, again_ms);
    timer.unref?.(); // Node does not stay for that
  }
  /** Resolves when there is nothing left to do. Called again meanwhile, it only goes on. */
  function run() {
    clearTimeout(timer);
    failed.clear();
    running ??= goThrough().finally(() => {
      running = null;
    });
    return running;
  }
  return {
    run,
    close() {
      isClosed = true;
      clearTimeout(timer);
    },
  };
}

/**
 * book              the profiles and recipes (book.js); it keeps the answers
 * checkEverywhere(effect, params, { seconds, rest_ms, tuning })   resolves to whether an effect flashes on any
 *                   tree; with `tuning` newer settings may take the place of these
 * isMeasuring(id)   whether a show is a measuring pattern: those are never asked about
 * versionOf(id)     of an effect somebody wrote: with another text it may flash
 */
export function openOwnFlashChecks({ book, checkEverywhere, isMeasuring, versionOf = () => '', log, again_ms }) {
  let round = 0; // another one whenever the trees are others: what was begun before does not count
  let latest = { key: null, answer: null }; // the settings that were asked about last
  const known = new Map(); // an effect with all its settings -> whether it flashes, the oldest first
  let isClosed = false;

  /** An entry that was changed is another object: it is not left out. */
  function nextOwn(isLeftOut) {
    const own = book.unmeasured(isLeftOut);
    return own && { ...own, id: own.entry.id, key: own.entry };
  }
  async function checkOwn({ entry, effect, params }) {
    const mine = round;
    const version = versionOf(effect);
    const flashes = await checkEverywhere(effect, params, { seconds: SECONDS });
    // If the trees or the effect are others by now, it is still unmeasured, and its turn comes again.
    if (mine === round && version === versionOf(effect) && !isClosed) book.measured(entry, flashes);
  }
  const background = openBackground({ next: nextOwn, check: checkOwn, log, again_ms });

  /** An effect with all its settings, as a text. */
  function keyOf({ effect, params }, changes) {
    const settings = { ...effect.defaults, ...params, ...changes };
    return [effect.id, versionOf(effect.id), JSON.stringify(settings)].join(' ');
  }
  /** What is known by now, null if that is not enough. */
  function told(show, changes) {
    if (isMeasuring(show.id) || show.effect.sound) return false; // to sound it is drawn softly
    const answer = known.get(keyOf(show, changes)) ?? null;
    if (answer) return true;
    const isInCatalogue = show.measured && (show.flashes || !Object.keys(changes).length);
    return isInCatalogue ? show.flashes : answer;
  }
  /** A slider asks for the same again and again. */
  function askOnce(show, changes, tuning) {
    const key = keyOf(show, changes);
    if (latest.key !== key) {
      const how = { seconds: SECONDS_TUNING, rest_ms: 0, tuning };
      const mine = { key, answer: checkEverywhere(show.effect.id, { ...show.params, ...changes }, how) };
      latest = mine;
      // If that did not work, whoever asks next has it tried again.
      mine.answer.catch(() => {
        if (latest === mine) latest = { key: null, answer: null };
      });
    }
    return latest.answer;
  }
  function remember(key, flashes) {
    known.delete(key);
    known.set(key, flashes);
    if (known.size > MOST_KNOWN) known.delete(known.keys().next().value);
  }

  return {
    /** Checks in the background what nobody has checked yet. */
    checkAll: background.run,
    /** The trees are others now: everything is checked again. */
    forget() {
      round++;
      latest = { key: null, answer: null };
      known.clear();
      book.forgetMeasured();
      background.run();
    },
    /** Resolves to whether a show (from the catalogue) would flash, tuned with `params`.
     * `tuning`: newer settings may take the place of these; then it is an error with `replaced`. */
    async wouldFlash(show, params, { tuning = false } = {}) {
      const answered = told(show, params);
      if (answered !== null) return answered;
      let answer;
      let asked;
      let key;
      do {
        asked = round;
        key = keyOf(show, params);
        answer = await askOnce(show, params, tuning);
      } while (asked !== round || key !== keyOf(show, params)); // the trees or the effect are others by now
      remember(key, answer);
      return answer;
    },
    /** Whether it is known by now that a show does not flash, tuned with `params`. */
    isCalm: (show, params) => told(show, params) === false,
    /** A show that seemed harmless flashes all the same, tuned with `params`. */
    flashesAfterAll(show, params) {
      remember(keyOf(show, params), true);
    },
    close() {
      isClosed = true;
      background.close();
    },
  };
}
