/* The buttons beside the name of what plays: back to what was on before, and
 * forward. And the line under it while a group takes turns: which one, how long
 * until the next, and a way to end it.
 *
 * What one goes back to plays as it is now, and never opens a panel. What is gone
 * meanwhile, or flashes when nothing may, is left out.
 */
import { settings, same } from '../shared/settings.js';
import { find } from '../shared/catalogue.js';
import { changesTo, drafts } from './drafts.js';
import { groupName, titleOf } from './names.js';
import { openPast, minutes } from './past.js';
import { works } from './panels/code/works.js';
import { NEW } from '../shared/recipes.js';
import { replay, wordOf } from './replay.js';
import { memory } from './storage.js';

const NAME = 'magic-fairy-tree-past';
const read = () => {
  try {
    return JSON.parse(sessionStorage.getItem(NAME));
  } catch (e) {
    return null;
  }
};
const write = past => {
  try {
    sessionStorage.setItem(NAME, JSON.stringify(past));
  } catch (e) {
    /* then it lasts until the page is closed */
  }
};

const isDrafted = name => memory.get('drafts').some(d => d.recipe?.name === name);
/** A step of the past from what plays: { id, params }. A recipe that is being written has no id of its own yet. */
export const stepOf = ({ id, params }) =>
  id === NEW
    ? { key: `new ${params.recipe?.name}`, id, params, drafted: isDrafted(params.recipe?.name) }
    : // `mine`: these are the changes this browser keeps, and not those of a link or of another phone.
      { key: id, id, params, mine: same(params, changesTo(id) ?? {}) };
/** The same picture under another name: it was just saved. */
export function isSaved(step, show) {
  const was = step.id && find(step.id);
  if (!was || was.effect !== show.effect) return false;
  const [a, b] = [settings({ effect: was.effect, base: was.params, params: step.params }), settings(show)];
  return a.recipe ? same(a.recipe.layers, b.recipe?.layers) : same(a, b);
}

/** `on` is what the page does and knows (shell/back-and-forward.js); `run` plays a program (replay.js). */
export function openPlaying(on, t, run = replay) {
  const $ = id => document.getElementById(id);
  // Written a moment later: while somebody drags a slider this changes all the time.
  let unwritten = null;
  let timer = 0;
  const flush = () => {
    clearTimeout(timer);
    timer = 0;
    if (unwritten) write(unwritten);
    unwritten = null;
  };
  const past = openPast(read(), next => {
    unwritten = next;
    timer ||= setTimeout(flush, 1000);
  });
  addEventListener('pagehide', flush);

  // ------------------------------------------------------------- what was on
  /** What did not play when it was tried. It is left out until something else has played. */
  const failed = new Set();
  // Looking through all programs takes a moment, and while somebody drags a slider the names are written all the time.
  let programs = { at: -1e9, keys: new Set() };
  function isStored(work) {
    if (performance.now() - programs.at > 1000)
      programs = {
        at: performance.now(),
        keys: new Set(
          works()
            .filter(w => w.trusted)
            .map(w => w.key),
        ),
      };
    return programs.keys.has(work);
  }
  /** Whether it can still be played, as far as one can know without trying. */
  function usable(step) {
    if (failed.has(step.key)) return false;
    if (step.text !== undefined) return !step.stored || isStored(step.work);
    if (step.id === NEW) return !step.drafted || isDrafted(step.params.recipe?.name);
    const show = find(step.id);
    return !!show && !(on.state()?.flashing === false && show.flashes && show.measured !== false);
  }
  function nameOf(step) {
    if (step.text !== undefined) return step.name || t('playing.program');
    return step.id === NEW ? step.params.recipe?.name : titleOf(step.id);
  }
  /** What is on the screen now is a step, or part of the one it belongs to. */
  function note() {
    const guest = on.guest();
    const here = on.here();
    const now = past.now;
    if (guest) {
      const step = guest.step?.();
      if (step) past.record({ ...step, key: `code ${step.work}`, stored: isStored(step.work) });
      return;
    }
    if (here.id === null) return;
    const gone = now?.id && now.id !== NEW && !find(now.id);
    if (now && now.key !== here.id && (gone || (here.id !== NEW && isSaved(now, here)))) past.rename(stepOf(here));
    else past.record(stepOf(here));
  }

  /** Resolves to whether it plays now; null if something else was chosen meanwhile. */
  async function play(step) {
    if (step.text !== undefined) return playProgram(step);
    if (step.id === NEW) {
      const now = drafts().find(d => d.recipe.name === step.params.recipe?.name)?.recipe;
      return on.attempt(NEW, now ? { recipe: { ...now, id: NEW } } : step.params);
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
    const made = await run(step, {
      layout: await on.layout(),
      mayFlash: on.state()?.flashing !== false,
      failed: () => {
        if (on.guest() === guest) on.ended();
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
    const guest = {
      passing: true,
      close: made.close,
      name: () => nameOf(step),
      step: () => step,
      async link() {
        const word = await wordOf(step.text);
        return word && on.linkTo(`code=${word}`);
      },
      tune: () => on.edit(step.lesson ? null : step.work),
    };
    on.borrow(guest);
    on.view.play(made.effect, {}, { at: 0 });
    return true;
  }

  // --------------------------------------------------------------- the buttons
  /** Whether there is a next one of the group: nothing takes turns with itself. */
  const turning = () => {
    const state = on.state();
    return !!state?.rotate && state.next_s !== null && on.inStep();
  };
  /** Something covers the screen, or it is dark: "back" leads to what was on last. */
  const isCovered = () => (on.guest() ? !on.guest().step?.() : on.here().id === null);
  const nextCard = () => {
    const ids = on.cards();
    const at = ids.indexOf(on.here().id);
    return ids.length > 1 || at < 0 ? ids[(at + 1) % ids.length] : undefined;
  };
  /** While a group takes turns "next" always leads to one of the group, also among what one went back from. */
  const takesPart = step =>
    !turning() ||
    !!on
      .state()
      .groups.find(g => g.id === on.state().group)
      ?.shows.includes(step.id);
  /** Where a button leads: { step } with its place in the list, { turn } or { card }; null if nowhere. */
  function target(by) {
    if (by < 0 && isCovered() && past.now && usable(past.now)) return { step: past.now, at: past.at };
    const at = past.look(by, by < 0 ? usable : step => takesPart(step) && usable(step));
    if (at >= 0) return { step: past.step(at), at };
    if (by < 0) return null;
    if (turning()) return { turn: true };
    const card = nextCard();
    return card ? { card } : null;
  }
  let moving = false;
  /** One gets what the button says or stays where one is: nobody asked for anything else. */
  async function go(by) {
    if (moving) return;
    moving = true;
    try {
      on.wake();
      if (on.guest()) note(); // its last words
      const to = target(by);
      const from = past.at;
      if (to?.turn) {
        on.leaveGuest();
        on.next();
      }
      if (to?.card) await on.choose(to.card);
      if (!to?.step) return;
      past.go(to.at);
      if ((await play(to.step)) === false) {
        past.go(from);
        failed.add(to.step.key);
      } else failed.clear();
    } finally {
      moving = false;
      draw();
    }
  }
  function label(button, text) {
    if (button.title !== text) {
      button.title = text;
      button.setAttribute('aria-label', text);
    }
  }

  // ------------------------------------------------------------ taking turns
  let until = 0; // when the next one comes, by performance.now()
  const timeLeft = seconds => (seconds < 1 ? t('playing.soon') : t('playing.left', { time: minutes(seconds) }));
  function count() {
    const text = turning() ? timeLeft((until - performance.now()) / 1000) : '';
    if ($('turnsLeft').textContent !== text) $('turnsLeft').textContent = text;
  }
  setInterval(() => {
    if (!$('turning').hidden && !document.hidden) count();
  }, 1000);

  /** Where the button forward leads. */
  function nextText(next) {
    if (!next) return t('playing.next');
    if (next.turn) return t('playing.next_turn');
    return t('playing.next_is', { name: next.step ? nameOf(next.step) : titleOf(next.card) });
  }
  /** The group that takes turns on the screen just now. */
  function groupInTurn() {
    const state = on.state();
    const isSeen = on.inStep() && !on.guest() && state?.show.id !== null;
    return state?.rotate && isSeen ? state.groups.find(one => one.id === state.group) : null;
  }
  function draw() {
    const state = on.state();
    const group = groupInTurn();
    const inside = $('turning').contains(document.activeElement);
    $('turning').hidden = !group;
    if (group) {
      const next = performance.now() + 1000 * state.next_s;
      // The server says whole seconds: the clock does not jump for that.
      if (Math.abs(next - until) > 1500) until = next;
      const text = state.by_timetable ? t('playing.by_timetable', { group: groupName(group) }) : groupName(group);
      if ($('turnsGroup').textContent !== text) $('turnsGroup').textContent = text;
      label($('turnsGroup'), t('playing.show_group', { group: groupName(group) }));
      label($('turnsOff'), t(state.by_timetable ? 'playing.stay' : 'playing.stop'));
      count();
    }
    const back = target(-1);
    const next = target(1);
    $('back').disabled = !back;
    label($('back'), back ? t('playing.back_to', { name: nameOf(back.step) }) : t('playing.back'));
    $('next').disabled = !next;
    label($('next'), nextText(next));
    // The line went away under somebody's keyboard: what is nearest gets its place.
    if (inside && !group) [$('next'), $('back')].find(b => !b.disabled)?.focus({ preventScroll: true });
  }

  $('back').onclick = () => go(-1);
  $('next').onclick = () => go(1);
  $('turnsGroup').onclick = () => on.openGroup(on.state().group);
  $('turnsOff').onclick = () => on.stopTurns();
  let soon = 0;
  return {
    note,
    draw,
    /** The picture shows another tree, or nothing may flash from now on: a program that plays by itself
     * has to show anew what it does. If it may not go on, what was on before it comes back. */
    again(wait = 250) {
      clearTimeout(soon);
      return new Promise(done => {
        soon = setTimeout(async () => {
          const guest = on.guest();
          if (
            guest?.passing &&
            past.now?.text !== undefined &&
            (await playProgram(past.now)) === false &&
            on.guest() === guest
          )
            on.ended();
          done();
        }, wait);
      });
    },
    /** What covered the screen was closed: what is on now was on before it. */
    returned() {
      const here = on.here();
      if (here.id !== null) past.returned(stepOf(here));
    },
  };
}
