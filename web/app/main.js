/* The page: puts the tree up, then the cards beside it, and keeps the screen,
 * the cards and the real tree in step.
 */
import livingRoom from '../trees/living_room.js';
import { strings } from '../effects/draw.js';
import { find, shows } from './catalogue.js';
import { connect } from './connection.js';
import { createCards } from './cards.js';
import { memory } from './storage.js';
import { changed, fromLink, same, settings, tidy, toLink } from './settings.js';
import { asShow } from './book.js';
import { createLights } from './lights.js';
import { groupName, titleOf } from './names.js';
import { NEW } from './recipes.js';
import { createView } from './view3d.js';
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
try { view = createView($('tree'), { fixedSize: RECORD }); } catch (e) {
  // No 3D here: the rest of the page still works, and so does the real tree.
  view = { play: nothing, setLayout: nothing, look: nothing, lookFrom: nothing, dim: nothing, pause: nothing, seconds: () => 0, paused: false, ready: async () => {} };
  $('no3d').hidden = false;
}
window.view3d = view;            // for looking around from the console
view.setLayout(livingRoom);
view.look(RECORD ? {} : memory.get('look'));

// -------------------------------------------------------------- what is shown
// `here` plays on the screen, `state` is what the connection last said.
const DARK = { id: null, defaults: {}, colors: (t, p) => strings()[p.string - 1].map(() => [0, 0, 0]) };
// A show is { id, effect, base, params }: `base` is what a profile makes of the
// effect's settings, `params` what was tuned on top of that.
const OFF = { id: null, effect: DARK, base: {}, params: {} };
let here = OFF, state = null, connection = null;
let together = false;            // whether the real tree and the screen show the same
let touched = -1e9;              // when something was last changed here: a state from before that is old news
const watchers = new Set(), listeners = new Set();
const treePlays = () => !!connection?.can.tree;

/** Which show with which changes, or null if there is none. */
function meant(id, params) {
  if (id === null) return OFF;
  const show = find(id);
  return show && { id, effect: show.effect, base: show.params, name: show.name, params: tidy(params, show.effect.defaults, { ...show.effect.defaults, ...show.params }) };
}
/** What plays is called: a recipe that is not saved yet has its name in itself. */
const nameHere = () => here.name || (here.id === NEW && here.params.recipe?.name) || titleOf(here.id);
const playHere = options => view.play(here.effect, { ...here.base, ...here.params }, options);
function setHere(id, params, options) {
  const show = meant(id, params);
  if (!show) return;
  here = show;
  playHere(options);
  for (const tell of watchers) tell(here);
  redraw();
}
async function tellTree() {
  if (treePlays() && !together) return;
  touched = performance.now();
  try { await connection.show(here.id, here.params); say(''); } catch (e) { say(t(e.reason === 'flashing' ? 'ui.no_flashing' : 'ui.tree_refused')); }
}
/** A card was tapped: an effect with the colours this browser last gave it, a profile as it was saved. */
function choose(id) {
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  setHere(id, memory.get('tuned')[id], { at: here.id === id ? undefined : 0 });
  tellTree();
}
function remember(id, params) {
  const { [id]: was, ...tuned } = memory.get('tuned');
  memory.set({ tuned: Object.keys(params).length && !find(id)?.name ? { ...tuned, [id]: params } : tuned });
}
/** New parameters for what plays, from the tuning panel. */
function change(params) {
  here = { ...here, params };
  playHere();
  remember(here.id, params);
  tellTree(); redraw();
}
/** For the panels: what plays, and ways to change it. */
const page = {
  current: () => here, change, play: (id, params) => { setHere(id, params, {}); tellTree(); },
  /** tell(show) whenever something else plays, or it was tuned from elsewhere. Returns a function that ends it. */
  watch(tell) { watchers.add(tell); return () => watchers.delete(tell); },
  /** What plays goes on under another name: it was just saved as that profile. */
  become(id) {
    if (here.id !== id) remember(here.id, {});
    here = meant(id, {}); playHere({ at: view.seconds() });
    for (const tell of watchers) tell(here);
    redraw();
  },
  /** What the connection last said, and tell(state) whenever it says something new. */
  state: () => state,
  listen(tell) { listeners.add(tell); return () => listeners.delete(tell); },
};

/** The connection's news. The screen follows the real tree, in step with it. */
function follow(now) {
  state = now;
  if (state) {
    view.dim(state.brightness / 100);
    // The profile that plays was changed or removed, perhaps on another phone.
    if (here.id !== null && !find(here.id)) { const id = here.effect.id; setHere(id, asShow(settings(here), find(id)), {}); }
    else if (here.id !== null && !same(find(here.id).params, here.base)) setHere(here.id, here.params, {});
  }
  if (state && (together || !treePlays()) && performance.now() - touched > 1500) {
    const { id, params, seconds, fade_s } = state.show, show = meant(id, params);
    if (show && (id !== here.id || !same(show.params, here.params))) setHere(id, params, { at: seconds, blend: id === here.id ? undefined : fade_s });
    else if (show && treePlays() && !view.paused && Math.abs(view.seconds() - seconds) > 0.35) playHere({ at: seconds });
  }
  redraw();
  for (const tell of listeners) tell(state);
}

// ----------------------------------------------------------------- the texts
let said = '';
const say = text => { said = text; redraw(); };

function redraw() {
  if (!cards) return;
  const tree = treePlays() ? state?.show.id ?? null : null, favourites = state?.favourites || [], groups = state?.groups || [];
  const group = groups.find(g => g.id === memory.get('group')) || groups[0], takes = state?.rotate ? groups.find(g => g.id === state.group) : null, rotating = !!takes && takes === group;
  lights.show(state);
  $('now').textContent = here.id === null ? t('ui.dark') : nameHere();
  $('elsewhere').textContent = treePlays() && !together && tree && tree !== here.id ? t('ui.on_tree_now', { title: titleOf(tree) }) : takes ? t('ui.taking_turns', { group: groupName(takes) }) : '';
  $('where').hidden = !treePlays();
  $('together').setAttribute('aria-pressed', together); $('only').setAttribute('aria-pressed', !together);
  $('tune').classList.toggle('changed', !!Object.keys(here.params).length);
  $('tune').disabled = $('share').disabled = here.id === null;

  const gone = (state?.strings || []).map((s, i) => (s.ok === false ? s.name || t('ui.string_n', { n: i + 1 }) : null)).filter(Boolean);
  const trouble = said || (treePlays() && !state ? t('ui.server_gone') : gone.length ? t('ui.strings_gone', { names: gone.join(', ') }) : '');
  if ($('trouble').textContent !== trouble) $('trouble').textContent = trouble;

  const mood = memory.get('mood'), onlyFavourites = memory.get('onlyFavourites');
  for (const b of $('moods').children) b.setAttribute('aria-pressed', b.dataset.mood === mood);
  $('favourites').setAttribute('aria-pressed', onlyFavourites);
  $('groups').hidden = !onlyFavourites || !group;
  $('turns').hidden = !onlyFavourites || !group?.shows.length;
  if (group) {
    const names = groups.map(g => [g.id, groupName(g)]);
    if ($('groups').dataset.names !== JSON.stringify(names)) {
      $('groups').dataset.names = JSON.stringify(names);
      $('groups').replaceChildren(...names.map(([id, name]) => Object.assign(document.createElement('button'), { type: 'button', textContent: name, value: id })));
    }
    for (const b of $('groups').children) b.setAttribute('aria-pressed', b.value === group.id);
    const few = group.shows.filter(find).length < 2;
    $('rotate').setAttribute('aria-checked', rotating); $('rotate').disabled = few && !rotating;
    $('turnsNote').textContent = rotating || !few ? t('ui.turns_every') : t('ui.turns_few');
  }
  const count = cards.draw({ shows: shows(), mood, only: onlyFavourites && group ? group.shows : null, flashing: state?.flashing !== false, favourites, here: here.id, tree });
  $('none').hidden = count > 0;
  if (!count) $('none').textContent = t(!onlyFavourites || group?.id === 'favourites' ? 'ui.none_yet' : 'ui.group_empty');
}
function write() {
  i18n.fill(document);
  for (const b of $('languages').children) b.setAttribute('aria-pressed', b.lang === i18n.current());
  cards.write(); lights.write();
  showPause();
  redraw();
}

// ---------------------------------------------- beside the tree: cards or a tool
let tool = null, scrolled = 0;           // the open tool: { module, close }
const scroller = () => (getComputedStyle($('side')).overflowY === 'auto' ? $('side') : document.scrollingElement);
function openTool(module) {
  closeTool();
  scrolled = scroller().scrollTop;
  $('chooser').hidden = true; $('tool').hidden = false;
  $('toolTitle').textContent = t(module.title);
  const box = document.createElement('div'); $('toolBox').replaceChildren(box);
  tool = { module, close: module.open(box, { connection, view, page, t }) };
  $('tune').setAttribute('aria-pressed', module === tuning || module.title === 'lab.title');
  scroller().scrollTop = 0;
  $('toolTitle').focus({ preventScroll: true });
}
function closeTool() {
  if (!tool) return;
  tool.close?.(); tool = null;
  $('toolBox').replaceChildren(); $('tool').hidden = true; $('chooser').hidden = false;
  $('tune').setAttribute('aria-pressed', false);
  scroller().scrollTop = scrolled;
}
async function fillMenu() {
  const items = await Promise.all(panels.offered(connection.can).map(async p => {
    if (p.href) return Object.assign(document.createElement('a'), { href: p.href, textContent: t(p.title) });
    const module = await panels.load(p, i18n.need);
    return Object.assign(document.createElement('button'), { type: 'button', textContent: t(module.title), onclick: () => { toggleMenu(false); openTool(module); } });
  }));
  $('menu').replaceChildren(...items);
}
function toggleMenu(on) { $('menu').hidden = !on; $('menuButton').setAttribute('aria-expanded', on); if (on) $('menu').firstElementChild?.focus(); }

// ---------------------------------------------------------------- the buttons
function icon(button, picture, label) {
  button.querySelector('use').setAttribute('href', '#i-' + picture);
  button.dataset.tLabel = label; button.title = t(label); button.setAttribute('aria-label', t(label));
}
const showPause = () => { icon($('pause'), view.paused ? 'play' : 'pause', view.paused ? 'ui.go_on' : 'ui.pause'); };
function full(on) {
  document.body.classList.toggle('full', on);
  icon($('full'), on ? 'shrink' : 'grow', on ? 'ui.full_end' : 'ui.full');
  // An iPhone has no real full screen for a page; there the tree fills the window.
  if (on) document.documentElement.requestFullscreen?.().catch(nothing);
  else if (document.fullscreenElement) document.exitFullscreen().catch(nothing);
}
async function share() {
  // Nobody else has this profile: the link says what it is made of.
  const title = nameHere(), url = `${treePlays() ? PUBLIC : location.origin + location.pathname}#${toLink(here.effect.id, changed(settings(here), here.effect.defaults), here.name)}`;
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ title, text: t('ui.share_text', { title }), url }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  $('shared').hidden = false;
  try { await navigator.clipboard.writeText(url); $('sharedText').textContent = t('ui.copied'); } catch (e) { $('sharedText').textContent = t('ui.copy_this'); }
  $('sharedLink').value = url; $('sharedLink').select();
}
function playTogether(on) {
  together = on; memory.set({ together: on });
  if (on && here.id !== null) tellTree(); else if (on) follow(state);
  redraw();
}
const keep = promise => promise.then(() => say(''), () => say(t('ui.not_saved')));

function wire() {
  $('pause').onclick = () => { view.pause(!view.paused); showPause(); };
  $('full').onclick = () => full(!document.body.classList.contains('full'));
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) full(false); });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (!$('menu').hidden) { toggleMenu(false); $('menuButton').focus(); } else if (document.body.classList.contains('full')) full(false); else if (tool) { closeTool(); $('tune').focus(); }
  });
  // A recipe has its own way of being changed: the lab.
  $('tune').onclick = async () => {
    const module = here.effect.defaults.recipe ? await panels.load({ id: 'lab' }, i18n.need) : tuning;
    if (tool?.module === module) closeTool(); else openTool(module);
  };
  $('toolBack').onclick = () => { closeTool(); $('tune').focus({ preventScroll: true }); };
  $('share').onclick = share;
  $('sharedClose').onclick = () => { $('shared').hidden = true; };
  $('together').onclick = () => playTogether(true);
  $('only').onclick = () => playTogether(false);
  $('moods').onclick = e => { const b = e.target.closest('button'); if (b) { memory.set({ mood: b.dataset.mood }); redraw(); } };
  $('favourites').onclick = () => { memory.set({ onlyFavourites: !memory.get('onlyFavourites') }); redraw(); };
  $('groups').onclick = e => { const b = e.target.closest('button'); if (b) { memory.set({ group: b.value }); redraw(); } };
  $('rotate').onclick = () => {
    const { value: group } = document.querySelector('#groups [aria-pressed=true]');
    touched = -1e9; keep(connection.rotate($('rotate').getAttribute('aria-checked') !== 'true', group));
  };
  $('menuButton').onclick = () => toggleMenu($('menu').hidden);
  document.addEventListener('click', e => { if (!$('menu').hidden && !e.target.closest('#menu, #menuButton')) toggleMenu(false); });
  $('languages').onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    await i18n.choose(b.lang);
    write(); fillMenu();
    if (tool) openTool(tool.module);
  };
  addEventListener('hashchange', () => openLink());
}
/** A link can carry a show with its colours. It plays on this screen only: opening it must not change a real tree. */
function openLink() {
  const link = fromLink(location.hash), show = link && find(link.id);
  if (!show) return false;
  together = false;
  setHere(show.id, link.for(show.effect.defaults), { at: 0 });
  if (link.name && !show.name) { here = { ...here, name: link.name }; redraw(); }
  if (!treePlays()) tellTree();
  return true;
}

// ----------------------------------------------------------------- the start
let cards = null, lights = null;
const texts = i18n.start();
connection = await connect();
if (RECORD) (await import('./record.js')).record(view, connection);
else {
  connection.layout().then(layout => { if (layout) view.setLayout(layout); }, nothing);
  together = treePlays() && memory.get('together');
  // The lights first; the cards and the texts may take a moment longer.
  openLink();
  connection.watch(follow);
  if (here.id === null && !treePlays()) choose(FIRST);
  await texts;
  $('project').hidden = false; $('intro').hidden = treePlays();
  for (const one of Object.keys(i18n.LANGUAGES)) $('languages').append(Object.assign(document.createElement('button'), { type: 'button', lang: one, textContent: one.toUpperCase(), title: i18n.LANGUAGES[one] }));
  lights = createLights($('lights'), { t, act: {
    lights: now => { touched = -1e9; if (now.brightness) view.dim(now.brightness / 100); keep(connection.lights(now)); },
    follow: () => { touched = -1e9; keep(connection.timetable({ follow: true })); },
  } });
  cards = createCards($('cards'), { act: { play: choose, star: (id, on) => keep(connection.favourite(id, on)) }, t });
  write(); wire();
  await fillMenu(); $('menuButton').hidden = !$('menu').children.length;
  document.body.classList.add('ready');
}
