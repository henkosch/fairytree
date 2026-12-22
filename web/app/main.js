/* The page: puts the tree up, then the cards beside it, and keeps the screen,
 * the cards and the real tree in step.
 */
import livingRoom from '../trees/living_room.js';
import { strings } from '../effects/draw.js';
import { find, shows } from './catalogue.js';
import { connect } from './connection.js';
import { createCards } from './cards.js';
import { memory } from './storage.js';
import { changed, fromLink, same, tidy, toLink } from './settings.js';
import { createView } from './view3d.js';
import { canFilm, film } from './film.js';
import * as i18n from './i18n.js';
import * as panels from './panels.js';
import * as tuning from './tuning.js';

const { t } = i18n;
const $ = id => document.getElementById(id);
const RECORD = new URLSearchParams(location.search).has('record');
const PUBLIC = 'https://henkosch.github.io/magic-fairy-tree/';      // where a shared link leads
const FIRST = 'old_lights';      // what a new visitor sees

// ------------------------------------------------------------------ the tree
document.body.classList.toggle('record', RECORD);
const nothing = () => {};
let view;
try { view = createView($('tree')); } catch (e) {
  // No 3D here: the rest of the page still works, and so does the real tree.
  view = { play: nothing, setLayout: nothing, look: nothing, lookFrom: nothing, pause: nothing, film: nothing, seconds: () => 0, paused: false, ready: async () => {} };
  $('no3d').hidden = false;
}
window.view3d = view;            // for looking around from the console
view.setLayout(livingRoom);
view.look(RECORD ? {} : memory.get('look'));

// -------------------------------------------------------------- what is shown
// `here` plays on the screen, `state` is what the connection last said.
const DARK = { id: null, defaults: {}, colors: (t, p) => strings()[p.string - 1].map(() => [0, 0, 0]) };
let here = { id: null, effect: DARK, params: {} }, state = null, connection = null;
let onlyHere = false;            // whether the real tree is left alone
let filming = null;              // ends the film when aborted
const watchers = new Set();
const treePlays = () => !!connection?.can.tree;
/** All that a show changes on its effect: a profile's settings, and what was tuned on top. */
const settingsOf = ({ id, params }) => ({ ...find(id)?.params, ...params });
const inStep = () => !treePlays() || !onlyHere;      // the screen and the tree show the same

function setHere(id, params, options) {
  const show = id === null ? { id: null, effect: DARK, params: {} } : find(id);
  if (!show) return;
  filming?.abort();
  here = { id, effect: show.effect, params: tidy(params, show.effect.defaults) };
  view.play(here.effect, settingsOf(here), options);
  for (const tell of watchers) tell(here);
  redraw();
}
async function tellTree() {
  if (!inStep()) return;
  try { await connection.show(here.id, here.params); say(''); } catch (e) { say(t('ui.tree_refused')); }
}
/** A card was tapped: with the colours this browser last gave it. */
function choose(id) {
  if (location.hash) history.replaceState(history.state, '', location.pathname + location.search);
  setHere(id, memory.get('tuned')[id], { at: here.id === id ? undefined : 0 });
  tellTree();
}
/** New parameters for what plays, from the tuning panel. */
function change(params) {
  here = { ...here, params };
  view.play(here.effect, settingsOf(here));
  const tuned = { ...memory.get('tuned') }; delete tuned[here.id];
  memory.set({ tuned: Object.keys(params).length ? { ...tuned, [here.id]: params } : tuned });
  tellTree(); redraw();
}
/** For the panels: what plays, and ways to change it. */
const page = {
  current: () => here, change, leave: () => leaveTool(), title: id => titleOf(id), play: (id, params) => { setHere(id, params, {}); tellTree(); },
  /** tell(show) whenever something else plays, or it was tuned from elsewhere. Returns a function that ends it. */
  watch(tell) { watchers.add(tell); return () => watchers.delete(tell); },
};

/** The connection's news. The screen follows the real tree, in step with it,
 * except while it stands still or is filmed. A visit always starts with
 * something to see, also when only here, or when the lights are off. */
function follow(now) {
  const before = state?.show.id ?? null; state = now;
  const { id, params, seconds } = state.show, show = id === null ? { effect: DARK } : find(id);
  if (here.id === null && id === null) setHere(FIRST, {}, { at: 0 });
  else if (show && !view.paused && !filming && (inStep() || here.id === null) && !(id === null && before === null)) {
    const theirs = tidy(params, show.effect.defaults);
    if (id !== here.id || !same(theirs, here.params)) setHere(id, theirs, { at: seconds });
    else if (treePlays() && Math.abs(view.seconds() - seconds) > 0.35) view.play(here.effect, settingsOf(here), { at: seconds });
  }
  redraw();
}

// ----------------------------------------------------------------- the texts
const titleOf = id => (id === null ? t('ui.dark') : find(id) ? t(`effects.${id}.title`) : t('ui.something_else'));
let said = '', unsay = 0;
/** What went wrong, for a while: the next try may do better. */
function say(text) {
  clearTimeout(unsay); if (text) unsay = setTimeout(say, 10000, '');
  if (text !== said) { said = text; redraw(); }
}

function redraw() {
  if (!cards) return;
  const real = treePlays(), tree = real ? state.show.id : null, favourites = state?.favourites || [], rotating = !!state?.rotate;
  $('now').textContent = titleOf(here.id);
  $('elsewhere').textContent = real && tree !== here.id ? (tree === null ? t('ui.tree_dark') : t('ui.on_tree_now', { title: titleOf(tree) })) : rotating ? t('ui.taking_turns') : '';
  $('where').hidden = !real;
  $('together').setAttribute('aria-pressed', !onlyHere); $('only').setAttribute('aria-pressed', onlyHere);
  $('tune').classList.toggle('changed', !!Object.keys(here.params).length);
  $('tune').disabled = $('share').disabled = $('film').disabled = here.id === null;

  const gone = (state?.strings || []).map((s, i) => (s.ok === false ? s.name || t('ui.string_n', { n: i + 1 }) : null)).filter(Boolean);
  const trouble = said || (state && !state.answers ? t('ui.server_gone') : gone.length ? t('ui.strings_gone', { names: gone.join(', ') }) : '');
  if ($('trouble').textContent !== trouble) $('trouble').textContent = trouble;

  // Only a server that has no lights yet says so.
  $('offer').hidden = !connection.can.setup || state?.set_up !== false || memory.get('setupLater');

  const mood = memory.get('mood'), onlyFavourites = memory.get('onlyFavourites');
  for (const b of $('moods').children) b.setAttribute('aria-pressed', b.dataset.mood === mood);
  $('favourites').setAttribute('aria-pressed', onlyFavourites);
  $('turns').hidden = !onlyFavourites && !rotating;
  $('rotate').setAttribute('aria-checked', rotating); $('rotate').disabled = favourites.length < 2 && !rotating;
  $('turnsNote').textContent = t(rotating ? 'ui.turns_on' : favourites.length < 2 ? 'ui.turns_few' : 'ui.turns_off');
  const count = cards.draw({ mood, onlyFavourites, favourites, here: here.id, tree });
  $('none').hidden = count > 0;
  showPause();
  if ($('sharedLink').value !== linkOf(here)) $('shared').hidden = true;
  if (signOut !== !!state?.password) { signOut = !signOut; fillMenu(); }
}
function write() {
  i18n.fill(document);
  for (const b of $('languages').children) b.setAttribute('aria-pressed', b.lang === i18n.current());
  cards.write();
  redraw();
}

// ---------------------------------------------- beside the tree: cards or a tool
// An open tool is a step in the browser's history, so "back" on a phone closes it
// instead of leaving the page.
let tool = null, scrolled = 0;           // the open tool: { module, close }
const scroller = () => (getComputedStyle($('side')).overflowY === 'auto' ? $('side') : document.scrollingElement);
function openTool(module) {
  closeTool();
  scrolled = scroller().scrollTop;
  $('chooser').hidden = true; $('tool').hidden = false;
  $('toolTitle').textContent = t(module.title);
  const box = document.createElement('div'); $('toolBox').replaceChildren(box);
  tool = { module, close: module.open(box, { connection, view, page, t }) };
  $('tune').setAttribute('aria-pressed', module === tuning);
  scroller().scrollTop = 0;
  $('toolTitle').focus({ preventScroll: true });
  if (!history.state?.tool) history.pushState({ tool: true }, '');
}
/** Closes it the way the browser's "back" would. */
function leaveTool() { if (history.state?.tool) history.back(); else closeTool(); }
function closeTool() {
  if (!tool) return;
  tool.close?.(); tool = null;
  $('toolBox').replaceChildren(); $('tool').hidden = true; $('chooser').hidden = false;
  $('tune').setAttribute('aria-pressed', false);
  scroller().scrollTop = scrolled;
}
async function fillMenu() {
  const items = await Promise.all(panels.offered(connection.can).map(async p => {
    const module = await panels.load(p, i18n.need);
    return Object.assign(document.createElement('button'), { type: 'button', textContent: t(module.title), onclick: () => { toggleMenu(false); openTool(module); } });
  }));
  if (state?.password) items.push(Object.assign(document.createElement('button'), { type: 'button', textContent: t('ui.sign_out'), onclick: () => connection.signOut() }));
  $('menu').replaceChildren(...items);
  $('menuButton').hidden = !items.length;
}
let signOut = false;             // whether the menu offers it
function toggleMenu(on) { $('menu').hidden = !on; $('menuButton').setAttribute('aria-expanded', on); if (on) $('menu').firstElementChild?.focus(); }

// ---------------------------------------------------------------- the buttons
function icon(button, picture, label) {
  button.querySelector('use').setAttribute('href', '#i-' + picture);
  button.dataset.tLabel = label; button.title = t(label); button.setAttribute('aria-label', t(label));
}
const showPause = () => {
  icon($('film'), filming ? 'stop' : 'film', filming ? 'ui.film_stop' : 'ui.film');
  icon($('pause'), view.paused ? 'play' : 'pause', view.paused ? 'ui.go_on' : 'ui.pause');
};
function full(on) {
  document.body.classList.toggle('full', on);
  icon($('full'), on ? 'shrink' : 'grow', on ? 'ui.full_end' : 'ui.full');
  // An iPhone has no real full screen for a page; there the tree fills the window.
  if (on) document.documentElement.requestFullscreen?.().catch(nothing);
  else if (document.fullscreenElement) document.exitFullscreen().catch(nothing);
}
const linkOf = ({ id, params }) => `${connection.can.clips ? PUBLIC : location.origin + location.pathname}#${toLink(id, params)}`;
async function share() {
  const url = linkOf(here), title = titleOf(here.id);
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ title, text: t('ui.share_text', { title }), url }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  $('sharedLink').value = url; $('shared').hidden = false;
  try { await navigator.clipboard.writeText(url); $('sharedText').textContent = t('ui.copied'); } catch (e) { $('sharedText').textContent = t('ui.copy_this'); }
  $('sharedLink').select();
}
function playTogether(on) {
  onlyHere = !on; memory.set({ onlyHere });
  if (on) tellTree();
  redraw();
}

// Seven seconds of what plays, filmed right here, from where the cards' videos are.
const FILM_S = 7;
/** A show's own video on the server, if it can keep one: only of profiles and recipes, as they are saved. */
const isOwn = show => show.effect.id !== show.id && !Object.keys(show.params).length;
async function makeFilm() {
  if (filming) return filming.abort();
  const box = $('filmed'), show = here, name = titleOf(show.id);
  box.hidden = false; $('filmFile').hidden = $('filmVideo').hidden = true;
  if (!canFilm(view.canvas)) { $('filmedText').textContent = t('ui.film_cannot'); return; }
  const mine = filming = new AbortController(), stop = () => mine.abort();
  document.addEventListener('visibilitychange', stop);         // a page out of sight draws nothing
  view.pause(false); view.film(true); document.body.classList.add('filming');
  $('filmedText').textContent = t('ui.filming', { n: FILM_S }); redraw();
  let made = null;
  try { await view.ready(); made = await film(view.canvas, FILM_S, mine.signal); } catch (e) { /* said below */ }
  document.removeEventListener('visibilitychange', stop);
  view.film(false); document.body.classList.remove('filming'); filming = null;
  redraw();
  if (!made) { box.hidden = mine.signal.aborted; $('filmedText').textContent = t('ui.film_cannot'); return; }

  URL.revokeObjectURL($('filmVideo').src);
  $('filmVideo').src = $('filmFile').href = URL.createObjectURL(made.video);
  $('filmFile').download = `${name}.${made.ending}`;
  $('filmFile').hidden = $('filmVideo').hidden = false;
  $('filmedText').textContent = t('ui.filmed');
  if (!connection.can.clips || !isOwn(show)) return;
  $('filmedText').textContent = t('ui.film_sending');
  try { await connection.saveClip(show.id, made.video); $('filmedText').textContent = t('ui.film_kept', { title: name }); } catch (e) { $('filmedText').textContent = t('ui.film_not_kept'); }
}
/** Where a show's video is: the built-in effects bring theirs, the server keeps those of the owner's shows. */
function clipOf(id) {
  if (find(id)?.effect.id === id) return { video: `clips/${id}.mp4`, still: `clips/${id}.jpg` };
  const made = state?.clips?.[id];
  return made ? { video: `own-clips/${id}.mp4?${made}`, still: `own-clips/${id}.jpg?${made}` } : null;
}
const keep = promise => promise.then(() => say(''), () => say(t('ui.not_saved')));

function wire() {
  $('pause').onclick = () => { filming?.abort(); view.pause(!view.paused); redraw(); };
  $('film').onclick = makeFilm;
  $('filmedClose').onclick = () => { filming?.abort(); $('filmed').hidden = true; };
  $('full').onclick = () => full(!document.body.classList.contains('full'));
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) full(false); });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (!$('menu').hidden) { toggleMenu(false); $('menuButton').focus(); } else if (document.body.classList.contains('full')) full(false); else if (tool) leaveTool();
  });
  $('tune').onclick = () => (tool?.module === tuning ? leaveTool() : openTool(tuning));
  $('toolBack').onclick = leaveTool;
  addEventListener('popstate', () => { if (tool && !history.state?.tool) { closeTool(); $('tune').focus({ preventScroll: true }); } });
  if (history.state?.tool) history.replaceState(null, '');       // loaded again: nothing is open now
  $('share').onclick = share;
  $('offerYes').onclick = async () => openTool(await panels.load({ id: 'setup' }, i18n.need));
  $('offerLater').onclick = () => { memory.set({ setupLater: true }); redraw(); };
  $('sharedClose').onclick = () => { $('shared').hidden = true; };
  $('together').onclick = () => playTogether(true);
  $('only').onclick = () => playTogether(false);
  $('moods').onclick = e => { const b = e.target.closest('button'); if (b) { memory.set({ mood: b.dataset.mood }); redraw(); } };
  $('favourites').onclick = () => { memory.set({ onlyFavourites: !memory.get('onlyFavourites') }); redraw(); };
  $('rotate').onclick = () => keep(connection.rotate(!state?.rotate));
  $('menuButton').onclick = () => toggleMenu($('menu').hidden);
  document.addEventListener('click', e => { if (!$('menu').hidden && !e.target.closest('#menu, #menuButton')) toggleMenu(false); });
  $('languages').onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    await i18n.choose(b.lang);
    write(); fillMenu();
    if (tool) openTool(tool.module);
  };
  addEventListener('hashchange', () => openLink());
  // On a phone the tree covers the cards that scroll away under it.
  const covered = new ResizeObserver(() => cards.watch(getComputedStyle($('side')).overflowY === 'auto' ? 0 : $('stage').offsetHeight));
  covered.observe($('stage'));
}
/** A link can carry a show with its colours. It plays on this screen only: opening it must not change a real tree. */
function openLink(blend) {
  const link = fromLink(location.hash), show = link && find(link.id);
  if (!show) return false;
  onlyHere = true;
  setHere(show.id, link.for(show.effect.defaults), { at: 0, blend });
  if (!treePlays()) tellTree();
  return true;
}

// ----------------------------------------------------------------- the start
let cards = null;
const texts = i18n.start();
connection = await connect();
if (RECORD) (await import('./record.js')).record(view, connection);
else {
  connection.layout().then(layout => { if (layout) view.setLayout(layout); }).catch(nothing);
  onlyHere = memory.get('onlyHere');
  // The lights first; the cards and the texts may take a moment longer.
  connection.watch(follow);
  openLink(0);
  await texts;
  $('project').hidden = false; $('intro').hidden = connection.can.clips;
  for (const one of Object.keys(i18n.LANGUAGES)) $('languages').append(Object.assign(document.createElement('button'), { type: 'button', lang: one, textContent: one.toUpperCase(), title: i18n.LANGUAGES[one] }));
  cards = createCards($('cards'), { shows: shows(), act: { play: choose, star: (id, on) => keep(connection.favourite(id, on)) }, clipOf, t });
  write(); wire();
  await fillMenu();
  document.body.classList.add('ready');
}
