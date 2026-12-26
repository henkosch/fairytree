/* The buttons beside the name of what plays: back to what was on before, and
 * forward. (The line under it, while a group takes turns, is in rotation-line.js.)
 *
 * What one goes back to plays as it is now, and never opens a panel. What is gone
 * meanwhile, or flashes when nothing may, is left out.
 *
 * A light show lies over what plays, and is a step all the same: of what goes on under
 * it nobody sees anything. Going back to one it stands still, so no music begins.
 */
import { find } from '../../effects/engine/catalogue/catalogue.js';
import { NEW } from '../../effects/engine/catalogue/recipes.js';
import { byId } from '../ui/dom.js';
import { changesTo, drafts } from '../own/drafts.js';
import { t } from '../ui/i18n.js';
import { titleOf } from '../ui/names.js';
import { openPlaybackHistory } from './playback-history.js';
import { replay, wordOf } from './replay.js';
import {
  isLightShow, isProgram, isSaved, isStored, isThere, leftNow, lightShowStep, nameOf, stepOf,
} from './history-steps.js';
import { label, openRotationLine } from './rotation-line.js';
import { isOnLights } from './title.js';

const NAME = 'magic-fairy-tree-past';
const WRITTEN_MS = 1000; // later: while somebody drags a slider the past changes all the time
const ANEW_MS = 250; // before a program shows anew what it does: more may change at once
const TOLD_MS = 5000; // so long it may take until the tree says that the light show is on that was asked for

/** The past of this tab, also after the page was loaded again. */
function openKeptPast() {
  let unwritten = null;
  let timer = 0;
  function read() {
    try {
      return JSON.parse(sessionStorage.getItem(NAME));
    } catch (e) {
      return null;
    }
  }
  function write() {
    clearTimeout(timer);
    timer = 0;
    if (!unwritten) return;
    try {
      sessionStorage.setItem(NAME, JSON.stringify(unwritten));
    } catch (e) {
      /* then it lasts until the page is closed */
    }
    unwritten = null;
  }
  addEventListener('pagehide', write);
  return openPlaybackHistory(read(), next => {
    unwritten = next;
    timer ||= setTimeout(write, WRITTEN_MS);
  });
}

/** `on` is what the page does and knows (shell/back-and-forward.js); `run` plays a program (replay.js). */
export function openPlaybackButtons(on, run = replay) {
  const past = openKeptPast();
  const failed = new Set(); // keys of what did not play when it was tried: left out until something else has played
  let covering = null; // the id of the light show that lay over what plays when the tree was heard last
  let awaited = null; // the light show that was asked for, as long as the tree has not said that it is on: { key, until }
  let isMoving = false;
  let soon = 0;
  const mayFlash = () => on.state()?.flashing !== false;
  const mayPlay = step => !isLightShow(step) || (on.hasLightShows() && on.inStep());
  const isUsable = step => !failed.has(step.key) && mayPlay(step) && isThere(step, { mayFlash: mayFlash() });

  /** Whether the screen shows what covers the real tree for a moment. Nobody chose that, and it goes by itself. */
  function isMoment() {
    const state = on.state();
    return !!state?.moment?.covers && on.inStep() && on.here().id === state.show.id;
  }
  /** The light show that is seen over what plays, or null. */
  function lightShowOn() {
    const { light_show } = on.state() ?? {};
    return isOnLights(light_show) && on.inStep() ? light_show : null;
  }
  /** Before anything else is on: the step of a light show keeps the place where it is left. */
  function keepPlace() {
    if (isLightShow(past.now)) past.record(leftNow(past.now));
  }
  /** The light show is over, and nobody chose what is seen now. */
  function uncovered() {
    const here = on.here();
    if (here.id === null || isMoment()) return;
    keepPlace();
    past.uncovered(stepOf(here));
  }
  /** The tree has said how it is: a light show may have begun, gone on or ended. */
  function follow() {
    if (!on.state()) return;
    const show = lightShowOn();
    const before = covering;
    covering = show?.id ?? null;
    if (on.guest()) return; // returned() sees to it
    if (show) noteLightShow(lightShowStep(show), { isNew: covering !== before, isFirst: before === null });
    else if (isLightShow(past.now) && !isExpected(past.now)) uncovered();
  }
  /** Whether that light show is about to be on, or on again. */
  function isExpected(step) {
    const isAwaited = awaited?.key === step.key && Date.now() < awaited.until;
    return isAwaited || (on.inStep() && on.state().light_show?.id === step.lightShow);
  }
  /** `isFirst`: until now none was on. */
  function noteLightShow(step, { isNew, isFirst }) {
    const { now } = past;
    if (now?.key === step.key) {
      awaited = null;
      // While the tree says nothing new its place counts from when it was said.
      if (isNew || now.at_s !== step.at_s) past.record(step);
      return;
    }
    if (!isNew) return; // something was chosen here, and the tree does not know yet
    failed.delete(step.key);
    keepPlace();
    // What it lies over may have come so shortly before it that this page has not seen it alone.
    if (isFirst && on.here().id !== null && !isMoment()) noteShow();
    past.record(step);
  }
  /** What is on the screen now is a step, or part of the one it belongs to. `isFollowing`: it only follows the real
   * tree, and nobody chose it here. */
  function note({ isFollowing = true } = {}) {
    const guest = on.guest();
    if (guest) {
      const step = guest.step?.();
      if (step) past.record({ ...step, key: `code ${step.work}`, stored: isStored(step.work) });
      return;
    }
    if (on.here().id === null || (isFollowing && (isMoment() || lightShowOn()))) return;
    // One that was over already when this came: in the dark, for a moment, or before the page was loaded.
    if (isFollowing && isLightShow(past.now) && covering === null) return uncovered();
    keepPlace();
    noteShow();
  }
  function noteShow() {
    const here = on.here();
    const { now } = past;
    const isOther = now && now.key !== here.id;
    const isGone = now?.id && now.id !== NEW && !find(now.id);
    const goesOn = isOther && (isGone || (here.id !== NEW && isSaved(now, here)));
    if (goesOn) past.rename(stepOf(here));
    else past.record(stepOf(here));
  }

  // ------------------------------------------------------------- playing a step
  /** Resolves to whether it plays now; null if something else was chosen meanwhile. */
  async function play(step) {
    if (isLightShow(step)) return standStill(step);
    if (isProgram(step)) return playProgram(step);
    if (step.id === NEW) {
      const draft = drafts().find(one => one.recipe.name === step.params.recipe?.name);
      return on.attempt(NEW, draft ? { recipe: { ...draft.recipe, id: NEW } } : step.params);
    }
    // As it is now: what somebody changed last must not be lost under what it was then.
    return on.attempt(step.id, step.mine ? changesTo(step.id) : step.params);
  }
  async function playProgram(step) {
    // The editor with it is still open: it goes on there.
    if (on.aside()?.step?.()?.work === step.work) {
      on.aside().again();
      return true;
    }
    const isLatest = on.choosing();
    let guest = null;
    const made = await run(step, {
      layout: await on.layout(),
      mayFlash: mayFlash(),
      failed: () => {
        if (guest && on.guest() === guest) on.ended();
      },
    });
    if (!isLatest()) {
      made.close?.();
      return null;
    }
    if (made.problem) {
      on.say(made.problem === 'flashing' ? 'ui.no_flashing' : 'playing.failed');
      return false;
    }
    guest = guestFor(step, made.close);
    on.borrow(guest);
    on.view.play(made.effect, {}, { at: 0 });
    return true;
  }
  /** Puts a light show on the tree where it was left. */
  async function standStill(step) {
    const isLatest = on.choosing();
    const guest = on.guest();
    const mine = { key: step.key, until: Infinity };
    awaited = mine;
    try {
      await on.still(step.lightShow, step.at_s);
    } catch (e) {
      if (awaited === mine) awaited = null;
      if (!isLatest() || e.reason === 'changed meanwhile') return null;
      on.say(e.reason === 'flashing' ? 'ui.no_flashing' : 'ui.tree_refused');
      return false;
    }
    mine.until = Date.now() + TOLD_MS;
    if (!isLatest()) return null;
    // Whoever had the screen makes room for it.
    if (guest && on.guest() === guest) on.ended();
    on.say('');
    return true;
  }
  /** A program that plays by itself has the screen (shell/screen-owner.js). */
  const guestFor = (step, close) => ({
    passing: true,
    close,
    name: () => nameOf(step),
    step: () => step,
    async link() {
      const word = await wordOf(step.text);
      return word && on.linkTo(`code=${word}`);
    },
    tune: () => on.edit(step.lesson ? null : step.work),
  });

  // ------------------------------------------------------- where the buttons lead
  /** Whether another one of a group comes by itself: nothing takes turns with itself. */
  function isTurning() {
    const state = on.state();
    return !!state?.rotate && state.next_s !== null && !state.moment?.covers && !lightShowOn() && on.inStep();
  }
  function groupInTurn() {
    const { groups, group } = on.state();
    return groups.find(one => one.id === group);
  }
  /** While a group takes turns "next" always leads to one of the group, also among what one went back from. Or to a
   * light show: the group goes on after it. */
  const takesPart = step => !isTurning() || isLightShow(step) || !!groupInTurn()?.shows.includes(step.id);
  /** Something covers the screen, or it is dark: "back" leads to what was on last. */
  function isCovered() {
    if (on.guest()) return !on.guest().step?.();
    return isMoment() || (on.here().id === null && !lightShowOn());
  }
  function nextCard() {
    const ids = on.cards();
    const at = ids.indexOf(on.here().id);
    return ids.length > 1 || at < 0 ? ids[(at + 1) % ids.length] : null;
  }
  /** Each is { step } with its place in the list, { turn } or { card }; null if it leads nowhere. */
  function backTarget() {
    if (isCovered() && past.now && isUsable(past.now)) return { step: past.now, at: past.at };
    const at = past.find(-1, isUsable);
    return at >= 0 ? { step: past.step(at), at } : null;
  }
  function nextTarget() {
    const at = past.find(1, step => takesPart(step) && isUsable(step));
    if (at >= 0) return { step: past.step(at), at };
    if (isTurning()) return { turn: true };
    const card = nextCard();
    return card ? { card } : null;
  }
  async function goTo(target) {
    if (target?.turn) {
      on.leaveGuest();
      on.next();
    }
    if (target?.card) await on.choose(target.card);
    if (target?.step) await goToStep(target);
  }
  async function goToStep({ step, at }) {
    const from = past.at;
    past.go(at);
    const arriving = play(step).then(isPlaying => {
      if (isPlaying !== false) return failed.clear();
      failed.add(step.key);
      // Meanwhile something else may have begun by itself.
      if (past.now?.key === step.key) past.go(from);
    });
    // The pictures of a light show may have to be made first. The buttons go on working, and whatever is chosen
    // until then counts.
    if (isLightShow(step)) arriving.then(draw);
    else await arriving;
  }
  /** One gets what the button says or stays where one is: nobody asked for anything else. */
  async function press(targetOf) {
    if (isMoving) return;
    isMoving = true;
    try {
      on.wake();
      if (on.guest()) note(); // its last words
      keepPlace();
      await goTo(targetOf());
    } finally {
      isMoving = false;
      draw();
    }
  }

  // ------------------------------------------------------------------ drawing it
  const turns = openRotationLine({
    isTurning,
    openGroup: () => on.openGroup(on.state().group),
    stop: () => on.stopTurns(),
  });
  function nextText(target) {
    if (!target) return t('playing.next');
    if (target.turn) return t('playing.next_turn');
    return t('playing.next_is', { name: target.step ? nameOf(target.step) : titleOf(target.card) });
  }
  function draw() {
    const state = on.state();
    const isSeen = on.inStep() && !on.guest() && state?.show.id !== null && !state?.moment?.covers;
    const wasUsed = turns.draw(state?.rotate && isSeen ? groupInTurn() : null, state);
    const back = backTarget();
    const next = nextTarget();
    byId('back').disabled = !back;
    label(byId('back'), back ? t('playing.back_to', { name: nameOf(back.step) }) : t('playing.back'));
    byId('next').disabled = !next;
    label(byId('next'), nextText(next));
    // The line went away under somebody's keyboard: what is nearest gets its place.
    if (!wasUsed) return;
    const nearest = [byId('next'), byId('back')].find(button => !button.disabled);
    nearest?.focus({ preventScroll: true });
  }
  byId('back').onclick = () => press(backTarget);
  byId('next').onclick = () => press(nextTarget);

  /** The program that plays by itself begins once more. If it may not go on, what was on before it comes back. */
  async function playAnew() {
    const guest = on.guest();
    if (!guest?.passing || !past.now || !isProgram(past.now)) return;
    const isPlaying = await playProgram(past.now);
    if (isPlaying === false && on.guest() === guest) on.ended();
  }
  return {
    note,
    follow,
    draw,
    /** The picture shows another tree, or nothing may flash from now on: a program that plays by itself has to show
     * anew what it does. */
    again(wait = ANEW_MS) {
      clearTimeout(soon);
      return new Promise(done => {
        soon = setTimeout(() => playAnew().finally(done), wait);
      });
    },
    /** What covered the screen was closed: what is on now was on before it. */
    returned() {
      const here = on.here();
      const show = lightShowOn();
      covering = show?.id ?? null;
      if (show) past.returned(lightShowStep(show));
      else if (isLightShow(past.now)) follow();
      else if (here.id !== null && !isMoment()) past.returned(stepOf(here));
    },
  };
}
