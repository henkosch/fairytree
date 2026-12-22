/* The buttons beside the name of what plays: back to what was on before, and
 * forward. And the line under it while a group takes turns: which one, how long
 * until the next, and a way to end it.
 *
 * What one goes back to plays as it is now, and never opens a panel. What is gone
 * meanwhile, or flashes when nothing may, is left out.
 */
import { settings, same } from './settings.js';
import { find } from './catalogue.js';
import { changesTo, drafts } from './drafts.js';
import { groupName, titleOf } from './names.js';
import { openPast, minutes } from './past.js';
import { works } from './panels/code/works.js';
import { NEW } from './recipes.js';
import { replay, wordOf } from './replay.js';
import { memory } from './storage.js';

const NAME = 'magic-fairy-tree-past';
const read = () => { try { return JSON.parse(sessionStorage.getItem(NAME)); } catch (e) { return null; } };
const write = past => { try { sessionStorage.setItem(NAME, JSON.stringify(past)); } catch (e) { /* then it lasts until the page is closed */ } };

const isDrafted = name => memory.get('drafts').some(d => d.recipe?.name === name);
/** A step of the past from what plays: { id, params }. A recipe that is being written has no id of its own yet. */
export const stepOf = ({ id, params }) => (id === NEW ? { key: `new ${params.recipe?.name}`, id, params, drafted: isDrafted(params.recipe?.name) } : { key: id, id, params });
/** The same picture under another name: it was just saved. */
export function isSaved(step, show) {
  const was = step.id && find(step.id);
  if (!was || was.effect !== show.effect) return false;
  const [a, b] = [settings({ effect: was.effect, base: was.params, params: step.params }), settings(show)];
  return a.recipe ? same(a.recipe.layers, b.recipe?.layers) : same(a, b);
}

/** `on` is what the page does and knows (main.js). */
export function openPlaying(on, t) {
  const $ = id => document.getElementById(id);
  // Written a moment later: while somebody drags a slider this changes all the time.
  let unwritten = null, timer = 0;
  const flush = () => { clearTimeout(timer); timer = 0; if (unwritten) write(unwritten); unwritten = null; };
  const past = openPast(read(), next => { unwritten = next; timer ||= setTimeout(flush, 1000); });
  addEventListener('pagehide', flush);

  // ------------------------------------------------------------- what was on
  /** Whether it can still be played, as far as one can know without trying. */
  function usable(step) {
    if (step.text !== undefined) return !step.stored || works().some(w => w.key === step.work && w.mine);
    if (step.id === NEW) return !step.drafted || isDrafted(step.params.recipe?.name);
    const show = find(step.id);
    return !!show && !(on.state()?.flashing === false && show.flashes && show.measured !== false);
  }
  const nameOf = step => (step.text !== undefined ? step.name || t('playing.program') : step.id === NEW ? step.params.recipe?.name : titleOf(step.id));
  /** What is on the screen now is a step, or part of the one it belongs to. */
  function note() {
    const guest = on.guest(), here = on.here(), now = past.now;
    if (guest) { const step = guest.step?.(); if (step) past.record({ ...step, key: `code ${step.work}`, stored: works().some(w => w.key === step.work) }); return; }
    if (here.id === null) return;
    const gone = now?.id && now.id !== NEW && !find(now.id);
    if (now && now.key !== here.id && (gone || (here.id !== NEW && isSaved(now, here)))) past.rename(stepOf(here)); else past.record(stepOf(here));
  }

  /** Resolves to whether it plays now; null if something else was chosen meanwhile. */
  async function play(step) {
    if (step.text !== undefined) return playProgram(step);
    if (step.id === NEW) {
      const now = drafts().find(d => d.recipe.name === step.params.recipe?.name)?.recipe;
      return on.attempt(NEW, now ? { recipe: { ...now, id: NEW } } : step.params);
    }
    return on.attempt(step.id, find(step.id).effect.defaults.recipe ? changesTo(step.id) : step.params);
  }
  async function playProgram(step) {
    // The editor with it is still open: it goes on there.
    if (on.aside()?.step?.()?.work === step.work) { on.aside().again(); return true; }
    const isLatest = on.choosing(), made = await replay(step, { layout: await on.layout(), mayFlash: on.state()?.flashing !== false, failed: () => { if (on.guest() === guest) on.ended(); } });
    if (!isLatest()) { made?.close(); return null; }
    if (!made) return false;
    const guest = {
      passing: true, close: made.close, name: () => nameOf(step), step: () => step,
      async link() { const word = await wordOf(step.text); return word && on.linkTo(`code=${word}`); },
      tune: () => on.edit(step.lesson ? null : step.work),
    };
    on.borrow(guest);
    on.view.play(made.effect, {}, { at: 0 });
    return true;
  }

  // --------------------------------------------------------------- the buttons
  const turning = () => { const state = on.state(); return !!state?.rotate && on.inStep(); };
  const nextCard = () => { const ids = on.cards(), at = ids.indexOf(on.here().id); return ids.length > 1 || at < 0 ? ids[(at + 1) % ids.length] : undefined; };
  /** While a group takes turns "next" always leads to one of the group, also among what one went back from. */
  const takesPart = step => !turning() || !!on.state().groups.find(g => g.id === on.state().group)?.shows.includes(step.id);
  let moving = false;
  async function go(by) {
    if (moving) return;
    moving = true;
    try {
      on.wake();
      if (on.guest()) note();                    // its last words
      const from = past.at, fits = by < 0 ? usable : step => takesPart(step) && usable(step);
      // In the dark "back" is what was on last.
      if (by < 0 && !on.guest() && on.here().id === null && past.now && usable(past.now) && await play(past.now) !== false) return;
      for (let i = past.look(by, fits); i >= 0; i = past.look(by, fits, i)) {
        past.go(i);
        const done = await play(past.step(i));
        if (done !== false) return;
      }
      past.go(from);
      if (by < 0) return;
      if (turning()) { on.leaveGuest(); on.next(); } else { const id = nextCard(); if (id) await on.choose(id); }
    } finally { moving = false; draw(); }
  }
  function label(button, text) { if (button.title !== text) { button.title = text; button.setAttribute('aria-label', text); } }

  // ------------------------------------------------------------ taking turns
  let until = 0;                     // when the next one comes, by performance.now()
  function count() {
    const left = (until - performance.now()) / 1000, text = left < 1 ? t('playing.soon') : t('playing.left', { time: minutes(left) });
    if ($('turnsLeft').textContent !== text) $('turnsLeft').textContent = text;
  }
  setInterval(() => { if (!$('turning').hidden && !document.hidden) count(); }, 1000);

  function draw() {
    const state = on.state(), group = turning() && !on.guest() && state.show.id !== null ? state.groups.find(g => g.id === state.group) : null;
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
    const dark = !on.guest() && on.here().id === null, back = dark ? past.now : past.step(past.look(-1, seems)), ahead = past.step(past.look(1, step => takesPart(step) && seems(step)));
    $('back').disabled = !back; label($('back'), back ? t('playing.back_to', { name: nameOf(back) }) : t('playing.back'));
    const card = ahead || turning() ? null : nextCard();
    $('next').disabled = !ahead && !turning() && !card;
    label($('next'), ahead ? t('playing.next_is', { name: nameOf(ahead) }) : turning() ? t('playing.next_turn') : card ? t('playing.next_is', { name: titleOf(card) }) : t('playing.next'));
  }
  /** For the names on the buttons: looking through all programs each time would take too long. */
  const seems = step => step.text !== undefined || usable(step);

  $('back').onclick = () => go(-1);
  $('next').onclick = () => go(1);
  $('turnsGroup').onclick = () => on.openGroup(on.state().group);
  $('turnsOff').onclick = () => on.stopTurns();
  let soon = 0;
  return {
    note, draw,
    /** The picture shows another tree: a program that plays by itself was worked out for the one before. */
    again() { clearTimeout(soon); soon = setTimeout(() => { if (on.guest()?.passing && past.now?.text !== undefined) playProgram(past.now); }, 250); },
    /** What covered the screen was closed: what is on now was on before it. */
    returned() { const here = on.here(); if (here.id !== null) past.returned(stepOf(here)); },
  };
}
