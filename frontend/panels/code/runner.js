/* Runs what is written. A version that works takes the place of the one on the
 * screen, which goes on until then; one that does not says what is wrong.
 */
import { t, has } from '../../ui/i18n.js';
import { FPS } from '../../sandbox/box.js';
import { streamOf } from '../../sandbox/stream.js';
import { findLoop, treeOf, tryOut } from './trial.js';
import { doubtAbout, explain, troubleOf } from './problems.js';
import { starting, wentWell } from '../../own/works.js';
import { countingLoops } from './loops.js';

const TYPING_MS = 500; // it runs when nobody has typed for so long
const TRYING_MS = 700; // after so long the page says that it is trying: an endless loop takes a while to be known
const BLEND_S = 0.3;
const MOST_SLOW = 2; // how often a text that was only slow is tried again by itself

/** All LEDs dark, as long as nothing works yet. */
function dark(leds) {
  const colors = (_, { string }) => Array.from({ length: leds[string - 1] ?? 0 }, () => [0, 0, 0]);
  return { id: 'code', defaults: {}, colors };
}

/** `writing` is the text (writing.js), `treeSwitch` that for the real tree (on-tree.js), `guest` what borrows the
 * screen. It calls changed('plays') when another version is on the screen, changed('stopped') when nothing of it
 * is, and showTrouble(trouble, text) when there is something to say: `trouble` as in problems.js, or null. */
export function openRunner({ view, page, writing, treeSwitch, guest, changed, showTrouble }) {
  let tree = null; // what it is tried on (trial.js)
  let live = null; // what is on the screen: { text, box, stream, made, tuned }
  let trying = null; // the box of a newer version that has to show first what it can do
  let turn = 0;
  let soon = 0;
  let lastGood = null; // the last text of this work that worked
  let slowly = 0; // how often this text was too slow for our patience
  // The code came to an end that its text does not explain: it may be worth another try.
  let hasBadEnd = false;
  // It was not on the screen when the tree changed or flashing was forbidden: it has to be tried anew.
  let isStale = false;
  let isBroken = false; // the text as it is now was tried and does not work

  const mayFlash = () => page.state()?.flashing !== false;
  const frameNow = () => Math.floor(view.seconds() * FPS);
  const isWritten = text => text === writing.now.text;

  /** Tries the text as it is now, or `text`, from second `from` on; `again`: from there also if another version
   * plays. */
  async function run({ again = false, from = 0, text = writing.now.text } = {}) {
    clearTimeout(soon);
    const thisTurn = ++turn;
    const begins = again || !live;
    const at = begins ? Math.floor(from * FPS) : Math.max(0, frameNow());
    trying?.close();
    const box = (trying = tree.boxFor(text));
    starting(writing.now.key);
    // What was wrong before is not true any more, and somebody waits.
    const patience = setTimeout(() => showTrouble(null, t('code.trying')), TRYING_MS);
    const { made, problem, at: failedAt } = await tryOut(box, at, { mayFlash });
    clearTimeout(patience);
    if (thisTurn !== turn) return box.close();
    trying = null;
    wentWell();
    if (made) return show(box, { text, made }, at);
    box.close();
    return fail(problem, text, failedAt);
  }
  /** It is good: it goes on the screen. */
  function show(box, { text, made }, at) {
    const before = live;
    const stream = streamOf(box, {}, problem => {
      if (live?.box === box) fail(problem, text, frameNow());
    }, made);
    live = { text, box, stream, made, tuned: {} };
    lastGood = text;
    hasBadEnd = isBroken = false;
    page.screen.borrow(guest);
    view.play(stream.effect, {}, { at: at / FPS, blend: BLEND_S });
    treeSwitch.play(text, {}, made);
    before?.box.close();
    const doubt = doubtAbout(text, t);
    showTrouble(doubt, doubt?.said ?? '');
    changed('plays');
  }
  async function fail(problem, text, at) {
    if (problem.reason === 'closed') return;
    let known = problem;
    if (problem.reason === 'endless') {
      if (isWritten(text)) showTrouble(null, explain(problem, t, has));
      const found = await findLoop(countingLoops(text), at, tree);
      // With every loop counted it came to an end: then it was only slow, and may try again.
      if (found?.ends && isOpen() && isWritten(text) && slowly < MOST_SLOW) {
        slowly++;
        return run();
      }
      if (found?.line) known = found;
    }
    if (!isOpen() || !isWritten(text)) return;
    // What is on the screen may not go on when nothing may flash from now on.
    if (known.flashing && live?.text === text && page.screen.isLentTo(guest)) stop();
    hasBadEnd = (known.reason === 'endless' && !known.loop) || !!known.library;
    isBroken = true;
    const trouble = troubleOf(known, text, t, has);
    showTrouble(trouble, trouble.said);
    if (!live) treeSwitch.waits();
  }
  function closeBoxes() {
    turn++;
    clearTimeout(soon);
    trying?.close();
    live?.box.close();
    trying = live = null;
  }
  /** Nothing of it is on the screen any more. */
  function stop() {
    closeBoxes();
    view.play(dark(tree.leds), {}, { at: 0, blend: BLEND_S });
    page.screen.borrow(guest);
    changed('stopped');
  }
  const isOpen = () => tree !== null;
  /** What was on the screen before goes on, even if the text has a mistake by now. */
  async function comeBack(from) {
    const work = writing.now;
    if (lastGood && lastGood !== work.text) {
      await run({ again: true, from, text: lastGood });
      if (!isOpen() || work !== writing.now) return;
    }
    run({ from });
  }

  return {
    get live() {
      return live;
    },
    get tree() {
      return tree;
    },
    get lastGood() {
      return lastGood;
    },
    get hasBadEnd() {
      return hasBadEnd;
    },
    get isBroken() {
      return isBroken;
    },
    /** Changes whenever something else is tried: whoever works on the picture sees that it is out of date. */
    get turn() {
      return turn;
    },
    run,
    fail,
    comeBack,
    /** The person changed the text. */
    typed() {
      slowly = 0;
      isBroken = false;
      clearTimeout(soon);
      if (writing.now.trusted) soon = setTimeout(run, TYPING_MS);
    },
    /** From its first second, because somebody asked for it: only so does the code of a stranger begin. */
    fromStart() {
      hasBadEnd = false;
      run({ again: true });
    },
    /** Another work: `good` is its last text that worked, `endedBadly` whether it took the page down. */
    reset({ good = null, endedBadly = false } = {}) {
      lastGood = good;
      hasBadEnd = endedBadly;
      isBroken = false;
      stop();
    },
    /** Goes on where it was, after something else had the screen. */
    goOn() {
      page.screen.borrow(guest);
      if (live && !isStale) return view.play(live.stream.effect, {}, { at: view.seconds(), blend: BLEND_S });
      isStale = false;
      run();
    },
    /** The text says the same in other words now: another name, or the settings that were tuned. */
    countAsSame(text) {
      live.text = lastGood = text;
    },
    tune(tuned) {
      live.tuned = tuned;
      live.stream.tune(tuned);
      treeSwitch.tune(tuned);
    },
    /** Another tree in the picture: the same goes on there, from the same moment. */
    moveTo(layout) {
      const isFirst = !tree;
      tree = treeOf(layout);
      if (isFirst) return;
      isStale = !page.screen.isLentTo(guest);
      if (live && !isStale) comeBack(view.seconds());
    },
    /** Nothing may flash from now on. */
    lookAgain() {
      if (!live) return;
      if (page.screen.isLentTo(guest)) run();
      else isStale = true;
    },
    /** The second of the picture, null while something else is on the screen or it stands still. */
    seconds: () => (live && page.screen.isLentTo(guest) && !view.paused ? view.seconds() : null),
    close() {
      closeBoxes();
      tree = null;
      wentWell();
    },
  };
}
