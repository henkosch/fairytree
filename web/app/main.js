/* The page: puts the tree up, then the cards beside it, and keeps the screen,
 * the cards and the real tree in step.
 */
import livingRoom from '../trees/living_room.js';
import { strings } from '../effects/draw.js';
import { FIRST, find, isMeasuring, shows } from './catalogue.js';
import { connect } from './connection.js';
import { openWay } from './way.js';
import { createCards } from './cards.js';
import { memory } from './storage.js';
import { changed, codeIn, fromLink, same, settings, tidy, toLink } from './settings.js';
import { asShow } from './book.js';
import { changesTo, keepChanges } from './drafts.js';
import { flashes } from './flashing.js';
import { createLights } from './lights.js';
import { groupName, titleOf, treeName } from './names.js';
import { NEW } from './recipes.js';
import { createView } from './view3d.js';
import { canFilm, film } from './film.js';
import { pictureOf, screenIn, screenLink, tidyScreen } from './screen.js';
import * as i18n from './i18n.js';
import * as panels from './panels.js';
import * as tuning from './tuning.js';

const { t } = i18n;
const $ = id => document.getElementById(id);
const RECORD = new URLSearchParams(location.search).has('record');
const PUBLIC = 'https://henkosch.github.io/magic-fairy-tree/';      // where a shared link leads

// ------------------------------------------------------------------ the tree
document.body.classList.toggle('record', RECORD);
const nothing = () => {};
let view;
try { view = createView($('tree')); } catch (e) {
  // No 3D here: the rest of the page still works, and so does the real tree.
  view = { play: nothing, setLayout: nothing, look: nothing, lookFrom: nothing, dim: nothing, pause: nothing, film: nothing, seconds: () => 0, paused: false, ready: async () => {} };
  $('no3d').hidden = false;
}
window.view3d = view;            // for looking around from the console
let screen = tidyScreen(RECORD ? null : memory.get('screen'));      // which tree the picture shows (screen.js)
const looksNow = () => pictureOf(screen).looks;
view.setLayout(pictureOf(screen).layout ?? livingRoom, looksNow());
view.look(RECORD ? {} : memory.get('look'));

// -------------------------------------------------------------- what is shown
// `here` plays on the screen, `state` is what the connection last said.
const DARK = { id: null, defaults: {}, colors: (t, p) => strings()[p.string - 1].map(() => [0, 0, 0]) };
// A show is { id, effect, base, params, name }: `base` is what a profile makes of
// the effect's settings, `params` only what was tuned on top of that.
const OFF = { id: null, effect: DARK, base: {}, params: {} };
let here = OFF, state = null, connection = null;
let fine = OFF;                  // the last of them that went on the screen
let choice = 0;                  // counts what is chosen here: a newer one wins over one that is still being measured
let onlyHere = false;            // whether the real tree is left alone
let guest = null;                // what a tool plays on this screen only, instead of `here`: { name(), link(), tune() }
let filming = null;              // ends the film when aborted
let cards = null, lights = null; // what stands beside the tree, once its texts are there
const watchers = new Set(), listeners = new Set();
const treePlays = () => !!connection?.can.tree;
/** The screen shows the tree the page is about, and not another one somebody chose to look at. */
const ownPicture = () => screen.tree === null;
const inStep = () => !treePlays() || (!onlyHere && ownPicture());      // the screen and the tree show the same

/** Which show with which changes, or null if there is none. */
function meant(id, params) {
  if (id === null) return OFF;
  const show = find(id);
  return show && { id, effect: show.effect, base: show.params, name: show.titles ? undefined : show.name, params: tidy(params, show.effect.defaults, { ...show.effect.defaults, ...show.params }) };
}
/** What plays is called: a recipe that is not saved yet has its name in itself. */
const nameHere = () => here.name || (here.id === NEW && here.params.recipe?.name) || titleOf(here.id);
const playHere = (options, show = here) => { fine = show; if (!guest) view.play(show.effect, { ...show.base, ...show.params }, options); };
function setHere(id, params, options, why) {
  const show = meant(id, params);
  if (!show) return;
  if (!guest) filming?.abort();
  if (id !== here.id) filmDone();
  here = show;
  playHere(options);
  for (const tell of watchers) tell(here, why);
  redraw();
}
/** Whether a show may be played: when nothing may flash, what nobody has measured yet is measured first. */
async function mayPlay(show) {
  if (state?.flashing !== false || show.id === null || isMeasuring(show.id)) return true;
  const { flashes: marked, measured = true } = find(show.id) || {}, tuned = Object.keys(show.params).length > 0;
  // Ours are measured on the tree the page is about; on another one they may flash as well.
  if (measured && (marked || (!tuned && ownPicture()))) return !marked;
  // One that does not work with these settings is for the server to refuse, with the right word.
  return flashes(show.effect, settings(show), 15).then(flashing => !flashing, () => true);
}
const refuse = () => say('ui.no_flashing');
/** Something is chosen here: it goes on the screen, unless it must not. Resolves to whether it did. */
async function attempt(id, params, options, then = tellTree) {
  const show = meant(id, params), mine = ++choice;
  if (!show) return false;
  if (state?.flashing === false && !await mayPlay(show)) { if (mine === choice) refuse(); return false; }
  if (mine !== choice) return false;
  setHere(id, params, options); say(''); then();
  return true;
}
let trying = false, newer = false;
/** What was tuned goes on the screen. When nothing may flash, the picture stays
 * as it was until the new one is measured, and goes back if it flashes. */
async function showTuned() {
  if (state?.flashing !== false) { playHere(); return tellTree(); }
  newer = true;
  if (trying) return;
  trying = true;
  while (newer) {
    newer = false;
    const show = here, may = await mayPlay(show);
    if (here.id !== show.id) break;                       // something else was chosen meanwhile
    if (may) { playHere({}, show); if (!newer) tellTree(); }
    else if (!newer) { refuse(); keepChanges(fine.id, fine.params); setHere(fine.id, fine.params, {}, 'flashing'); }
  }
  trying = false;
}
/** Nothing may flash from now on: what is only on this screen has to be looked at, too. */
async function stopFlashing() {
  const show = here;
  if (show.id === null || (treePlays() && inStep()) || await mayPlay(show) || here !== show) return;
  setHere(FIRST, {}, { at: 0 });
  if (!treePlays()) await tellTree();
  refuse();
}
async function tellTree() {
  const { id, params } = here;
  try {
    // On the way to another tree it is for that one.
    // Then its own picture is on the way, too.
    const { going } = way, to = going ? await way.there() : connection;
    if ((onlyHere || (!going && !ownPicture())) && to.can.tree) return;
    await to.show(id, params); say('');
  } catch (e) { if (e.reason === 'flashing') refuse(); else say(e.reason === 'broken settings' ? 'ui.broken_settings' : 'ui.tree_refused'); }
}
/** What came with a link is played once: after a reload it must not take the place of what was made of it. */
let forgotten = '';
const forgetLink = () => { if (!location.hash) return; forgotten = location.hash; history.replaceState(history.state, '', location.pathname + location.search); };
/** A card was tapped: a show with the changes this browser last made to it. */
function choose(id) {
  forgetLink();
  return attempt(id, changesTo(id), { at: here.id === id ? undefined : 0 });
}
/** New parameters for what plays, from the tuning panel or the lab. */
function change(params) {
  forgetLink(); choice++;
  here = { ...here, params };
  keepChanges(here.id, params);
  showTuned(); redraw();
}
/** For the panels: what plays, and ways to change it. */
const page = {
  current: () => here, change, leave: () => leaveTool(), inside: goInside, up: goUp, open: async id => openTool(await panels.load({ id }, i18n.need)), title: id => titleOf(id), play: (id, params) => { forgetLink(); return attempt(id, params, {}); },
  /** tell(show, why) whenever something else plays, or it was tuned from elsewhere; `why` is 'flashing' when a
   * change was taken back for that. Returns a function that ends it. */
  watch(tell) { watchers.add(tell); return () => watchers.delete(tell); },
  /** What plays goes on under another name: it was just saved as that profile. */
  become(id) {
    const show = meant(id, {});
    if (!show) return;
    keepChanges(here.id, {}); keepChanges(id, {});
    here = show; playHere({ at: view.seconds() });
    for (const tell of watchers) tell(here);
    redraw();
  },
  /** A tool plays something of its own with view.play(), on this screen only, under this name; null gives the
   * screen back. `link()` resolves to an address for "Share", or null; `tune()` answers "Colours and tempo". The real tree goes on with what it plays. */
  borrow(next) {
    const was = guest; guest = next;
    if (was && !next) { filming?.abort(); playHere({ at: treePlays() && inStep() && state ? state.show.seconds : 0 }); }
    redraw();
  },
  share: offerLink,
  /** What the connection last said, and tell(state) whenever it says something. */
  state: () => state,
  listen(tell) { listeners.add(tell); return () => listeners.delete(tell); },
  /** Another tree of the home is looked at. */
  look: id => look(id, false),
  /** Puts the page's own tree back up, as it is now. */
  async ownTree() { if (await askLayout() && ownPicture()) putUp(); },
  /** The layout everything is drawn on, and that of the page's own tree. */
  layout: async () => pictureOf(screen).layout ?? page.myLayout(),
  async myLayout() { if (mine.of !== connection) await askLayout(); return mine.layout ?? livingRoom; },
  /** Which tree the picture shows (screen.js), and changes to that. */
  shown3d: () => screen, show3d: changes => showTree(changes),
};

// ------------------------------------------------- the tree on the screen
let mine = { of: null, layout: null };   // the layout of the page's own tree, as this connection last said
/** Resolves to whether it still matters: another connection may have taken over. */
async function askLayout() {
  const of = connection, layout = await of.layout().catch(() => null);
  if (of !== connection) return false;
  mine = { of, layout };
  return true;
}
function putUp() {
  const { layout, looks } = pictureOf(screen);
  view.setLayout(layout ?? mine.layout ?? livingRoom, looks);
}
/** Shows another tree, or another kind of fir. The real tree hears nothing of it:
 * while the picture is not its own, what is chosen stays on the screen. `keep`:
 * for the next visit, too. */
function showTree(changes, keep = true) {
  screen = tidyScreen({ ...screen, ...changes });
  if (keep) memory.set({ screen });
  if (!ownPicture() || mine.of === connection) putUp(); else page.ownTree();
  if (state?.flashing === false) stopFlashing();
  // What a tool draws itself begins anew on the new tree.
  if (guest && tool) openTool(tool.module, true);
  redraw();
  for (const tell of listeners) tell(state);
}

// ------------------------------------------------------------- several trees
// Each has a connection of its own; `all` sends what is chosen to the others, too.
let way = null, all = false;     // `way` leads from one to another (way.js)
/** Looks at the tree with that id, null for the first. The picture, the cards and an open tool go over to it. */
async function look(id, toAll) {
  const tree = id === state?.trees?.[0].id ? null : id;
  choice++;                      // what is still being measured was chosen for the tree before
  const arriving = way.go({ tree, all: toAll });
  redraw();
  let arrived;
  try { arrived = await arriving; } catch (e) { say('ui.server_gone'); return redraw(); }
  if (!arrived) return;
  all = toAll;
  memory.set({ tree, all });
  filming?.abort();
  const open = tool?.module, focused = document.activeElement === $('trees');
  connection = arrived.connection; state = null; mine = { of: connection, layout: arrived.layout };
  closeTool();
  // Whoever chooses a real tree wants to see that one.
  if (!ownPicture()) { screen = { ...screen, tree: null }; memory.set({ screen }); }
  putUp();
  connection.watch(follow);
  await fillMenu();
  // A tool that is not about the tree goes on where it was.
  if (open && !way.going) openTool(open, !open.oneTree);
  if (focused) $('trees').focus({ preventScroll: true });
}

/** The connection's news. The screen follows the real tree, in step with it,
 * except while it stands still or is filmed. A visit always starts with
 * something to see, also when only here, or when the lights are off. */
function follow(now) {
  // On the way to another tree: this one must not undo what is tapped for that one.
  if (way.going) return;
  // Its tree was removed, perhaps on another phone.
  if (now.gone) return look(null, all);
  // Down to one tree again: nothing more to remember.
  if (!now.trees && (all || memory.get('tree'))) { all = false; memory.set({ tree: null, all }); }
  const first = !state, before = state?.show.id ?? null, flashed = state?.flashing !== false; state = now;
  if (!lights?.held()) view.dim(state.brightness / 100);
  // The profile that plays was changed or removed, perhaps on another phone.
  if (here.id !== null && !find(here.id)) { const { id } = here.effect; if (find(id)) setHere(id, asShow(settings(here), find(id)), {}); }
  // Somebody changed the program of the effect that plays: it goes on as the new one.
  else if (here.id !== null && find(here.id).effect !== here.effect) setHere(here.id, here.params, { at: view.seconds() });
  else if (here.id !== null && !same(find(here.id).params, here.base)) setHere(here.id, here.params, {});
  const { id, params, seconds, fade_s } = state.show, show = meant(id, params);
  if (first && here.id === null && id === null) setHere(FIRST, {}, { at: 0 });
  else if (show && !view.paused && !filming && !trying && (inStep() || here.id === null) && !(id === null && before === null)) {
    if (id !== here.id || !same(show.params, here.params)) { setHere(id, params, { at: seconds, blend: id === here.id ? undefined : fade_s }); if (!ownPicture() && state.flashing === false) stopFlashing(); }
    else if (treePlays() && Math.abs(view.seconds() - seconds) > 0.35) playHere({ at: seconds });
  }
  if (flashed && state.flashing === false) stopFlashing();
  redraw();
  for (const tell of listeners) tell(state);
}

// ----------------------------------------------------------------- the texts
let said = '', unsay = 0;
/** What went wrong, as the key of its text, for a while: the next try may do better. */
function say(key) {
  clearTimeout(unsay); if (key) unsay = setTimeout(say, 10000, '');
  if (key !== said) { said = key; redraw(); }
}

/** The group whose cards are shown when only favourites are. */
const chosenGroup = () => state?.groups.find(g => g.id === memory.get('group')) || state?.groups[0];

function redraw() {
  if (!cards) return;
  // Between two trees nobody has said anything yet.
  const real = !!state && treePlays(), tree = real ? state.show.id : null, favourites = state?.favourites || [], groups = state?.groups || [];
  const group = chosenGroup(), takes = state?.rotate ? groups.find(g => g.id === state.group) : null, rotating = !!takes && takes === group;
  if (state) lights.show(all ? { ...state, timetable: null } : state);
  drawTrees();
  $('now').textContent = guest ? guest.name() : nameHere();
  $('elsewhere').textContent = real && (guest || tree !== here.id) ? (tree === null ? t('ui.tree_dark') : t('ui.on_tree_now', { title: titleOf(tree) })) : all && state?.trees ? t('ui.pictured', { name: treeName(state.trees, state.tree) }) : takes ? t('ui.taking_turns', { group: groupName(takes) }) : '';
  $('where').hidden = !real || !!guest;
  $('together').setAttribute('aria-pressed', inStep()); $('only').setAttribute('aria-pressed', !inStep());
  $('another').hidden = !real || ownPicture();
  $('tune').classList.toggle('changed', !guest && !!Object.keys(here.params).length);
  $('tune').disabled = $('share').disabled = $('film').disabled = here.id === null && !guest;

  const gone = (state?.strings || []).map((s, i) => (s.ok === false ? s.name || t('ui.string_n', { n: i + 1 }) : null)).filter(Boolean);
  const failed = (state?.trees || []).filter(one => one.failed).map(({ id }) => treeName(state.trees, id));
  const trouble = (said && t(said)) || (state && !state.answers ? t('ui.server_gone') : state?.stopped ? t('ui.stopped', { title: titleOf(state.stopped) }) : gone.length ? t('ui.strings_gone', { names: gone.join(', ') }) : failed.length ? t('ui.tree_failed', { names: failed.join(', ') }) : '');
  if ($('trouble').textContent !== trouble) $('trouble').textContent = trouble;

  // Only a server that has no lights yet says so.
  $('offer').hidden = !connection.can.setup || state?.set_up !== false || memory.get('setupLater');

  const every = shows(), waiting = memory.get('drafts').length > 0, hasOwn = waiting || every.some(show => show.name), kept = memory.get('mood'), onlyFavourites = memory.get('onlyFavourites'), mood = onlyFavourites || (kept === 'own' && !hasOwn) ? '' : kept;
  // The last one was deleted: the next one should not bring the filter back.
  if (state && kept !== mood) memory.set({ mood });
  $('moods').querySelector('[data-mood=own]').hidden = !hasOwn;
  for (const b of $('moods').children) b.setAttribute('aria-pressed', b.dataset.mood === mood && !onlyFavourites);
  $('favourites').setAttribute('aria-pressed', onlyFavourites);
  $('groups').hidden = !onlyFavourites || !group;
  // Trees that take turns would not stay in step.
  $('turns').hidden = !onlyFavourites || !group?.shows.length || all;
  if (group) {
    const names = groups.map(g => [g.id, groupName(g)]);
    if ($('groups').dataset.names !== JSON.stringify(names)) {
      $('groups').dataset.names = JSON.stringify(names);
      $('groups').replaceChildren(...names.map(([id, name]) => Object.assign(document.createElement('button'), { type: 'button', textContent: name, value: id })));
    }
    for (const b of $('groups').children) b.setAttribute('aria-pressed', b.value === group.id);
    const few = group.shows.filter(id => find(id)).length < 2;
    $('rotate').setAttribute('aria-checked', rotating); $('rotate').disabled = few && !rotating;
    $('turnsNote').textContent = t(few && !rotating ? 'ui.turns_few' : 'ui.turns_every');
  }
  const count = cards.draw({ shows: every, mood, only: onlyFavourites && group ? group.shows : null, flashing: state?.flashing !== false, favourites, here: here.id, tree });
  showBroken(state?.broken || []);
  $('waiting').hidden = !waiting || mood !== 'own';
  $('none').hidden = count > 0 || !$('waiting').hidden;
  if (!count) $('none').textContent = t(!onlyFavourites || group?.id === 'favourites' ? 'ui.none_yet' : 'ui.group_empty');
  showPause();
  if (!guest && $('sharedLink').value !== linkOf(here)) $('shared').hidden = true;
  if (signOut !== !!state?.password) { signOut = !signOut; fillMenu(); }
}
/** The names of the trees to choose from, in place of the program's name; nothing with one tree. */
function drawTrees() {
  const { trees = [] } = state ?? {}, open = trees.filter(one => !one.failed), select = $('trees'), { going } = way;
  document.body.classList.toggle('several', open.length > 1);
  select.hidden = open.length < 2;
  // What is about the tree before takes no more taps.
  $('toolBox').inert = !!going && !!tool?.module.oneTree;
  if (!trees.length) return;
  const names = [...open.map(({ id }) => [id, treeName(trees, id)]), ['all', t('ui.all_trees')]];
  if (select.dataset.names !== JSON.stringify(names)) {
    select.dataset.names = JSON.stringify(names);
    select.replaceChildren(...names.map(([value, textContent]) => Object.assign(document.createElement('option'), { value, textContent })));
  }
  select.value = (going ?? { all }).all ? 'all' : going ? going.tree ?? trees[0].id : state.tree;
  if (tool?.module.oneTree) $('toolTree').textContent = treeName(trees, state.tree);
}
/** Files in data/effects that cannot be used, for whoever is writing them. More than one is a line that opens. */
function showBroken(broken) {
  const reason = b => (b.reason && i18n.has(`own.${b.reason}`) ? t(`own.${b.reason}`, b.values) : b.message), at = ({ file, line }) => (line ? `${file}:${line}` : file);
  const all = broken.map(b => t(b.playing ? 'ui.broken_playing' : b.line ? 'ui.broken_line' : 'ui.broken', { file: b.playing ? at(b) : b.file, line: b.line, message: reason(b) }));
  $('broken').hidden = !all.length;
  if ($('broken').dataset.said === all.join('\n\n')) return;
  $('broken').dataset.said = all.join('\n\n');
  $('brokenOne').hidden = all.length > 1; $('brokenAll').hidden = all.length < 2;
  $('brokenOne').textContent = all[0] || '';
  $('brokenFirst').textContent = all.length ? `${at(broken[0])}: ${reason(broken[0])}` : '';
  $('brokenMore').textContent = t('ui.broken_more', { count: all.length - 1 });
  $('brokenList').textContent = all.join('\n\n');
}
function write() {
  i18n.fill(document);
  for (const b of $('languages').children) b.setAttribute('aria-pressed', b.lang === i18n.current());
  cards.write(); lights.write();
  $('filmedText').textContent = filmSays();
  redraw();
}

// ---------------------------------------------- beside the tree: cards or a tool
// An open tool is a step in the browser's history, so "back" on a phone closes it
// instead of leaving the page.
let tool = null, scrolled = 0;           // the open tool: { module, close }
const scroller = () => (getComputedStyle($('side')).overflowY === 'auto' ? $('side') : document.scrollingElement);
/** `playing`: it was asked for because of what plays, not from the menu. */
function openTool(module, again = false, playing = false) {
  closeTool();
  // Setting up and measuring are about the real tree, so that is what they show.
  if (module.ownTree && !ownPicture()) showTree({ tree: null });
  if (again) inner = null; else if (history.state?.inside) history.replaceState({ tool: true }, '');
  scrolled = scroller().scrollTop;
  $('chooser').hidden = true; $('tool').hidden = false;
  $('toolTitle').textContent = t(module.title);
  $('toolTree').hidden = !module.oneTree || module.saysWhich || !state?.trees;
  // Before it opens: it may go one level in at once.
  if (!history.state?.tool) history.pushState({ tool: true }, '');
  const box = document.createElement('div'); $('toolBox').replaceChildren(box);
  tool = { module, close: module.open(box, { connection, view, page, t, again, playing }) };
  drawTrees();
  $('tune').setAttribute('aria-pressed', module === tuning || module.title === 'lab.title');
  document.body.classList.toggle('writing', !!module.wide);
  scroller().scrollTop = 0;
  $('toolTitle').focus({ preventScroll: true });
}
/** Closes it the way the browser's "back" would. */
function leaveTool() { if (history.state?.tool) history.go(history.state.inside ? -2 : -1); else closeTool(); }
/** A tool goes one level in: the next "back" calls `up` instead of closing it.
 * With `name`, what is up there, the button at the top leads there, too. */
let inner = null, outer = 0;     // `outer`: how far the level above was scrolled
/** Going back takes a moment; asked twice meanwhile, it is still one step. */
let goingUp = false;
function goUp() { if (history.state?.inside && !goingUp) { goingUp = true; history.back(); } }
function goInside(up, name) {
  inner = up; wayUp(name);
  if (!history.state?.inside) {
    outer = scroller().scrollTop;
    history.scrollRestoration = 'manual';      // for this step only: we scroll back ourselves
    history.pushState({ tool: true, inside: true }, ''); scroller().scrollTop = 0;
  }
}
let named = false;               // whether the button at the top leads one level up
function wayUp(name) { named = !!name; $('toolBack').lastElementChild.textContent = name || t('ui.back'); }
function closeTool() {
  if (!tool) return;
  tool.close?.(); tool = inner = null; wayUp(); document.body.classList.remove('writing');
  $('toolBox').replaceChildren(); $('tool').hidden = true; $('chooser').hidden = false;
  $('tune').setAttribute('aria-pressed', false);
  redraw();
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
/** Nobody else has this profile: the link says what it is made of. */
/** What only this server knows, an effect somebody wrote here, needs a link to it. */
const linkOf = show => `${connection.can.clips && !find(show.effect.id)?.titles ? PUBLIC : location.origin + location.pathname}#${toLink(show.effect.id, changed(settings(show), show.effect.defaults), show.name)}${screenLink(screen)}`;
async function share() {
  if (!guest) return offerLink(linkOf(here), nameHere());
  const url = await guest.link();
  if (url) offerLink(url, guest.name());
}
async function offerLink(url, title) {
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ title, text: t('ui.share_text', { title }), url }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  $('sharedLink').value = url; $('shared').hidden = false;
  try { await navigator.clipboard.writeText(url); $('sharedText').textContent = t('ui.copied'); } catch (e) { $('sharedText').textContent = t('ui.copy_this'); }
  $('sharedLink').select();
}
function playTogether(on) {
  onlyHere = !on; memory.set({ onlyHere });
  if (on && !ownPicture()) showTree({ tree: null });
  if (on) tellTree();
  redraw();
}

// Seven seconds of what plays, filmed right here, from where the cards' videos are.
const FILM_S = 7;
let filmSays = () => '';         // the note beside it, in whatever language is chosen meanwhile
let filmKept = null;             // while the note says that all is well
/** That note goes by itself: it covers the tree on a phone. */
function filmDone() { if (filmKept === null) return; clearTimeout(filmKept); filmKept = null; $('filmed').hidden = true; }
const sayFilm = text => { filmSays = text; $('filmedText').textContent = text(); };
/** A show's own video on the server, if it can keep one: only of profiles and recipes, as they are saved. */
const isOwn = show => !!find(show.id)?.name && !Object.keys(show.params).length;
async function makeFilm() {
  if (filming) return filming.abort();
  filmDone();
  const box = $('filmed'), show = here, name = guest ? guest.name() : nameHere(), kept = connection.can.clips && !guest && isOwn(here) && ownPicture();
  box.hidden = false; $('filmFile').hidden = $('filmVideo').hidden = true;
  if (!canFilm(view.canvas)) { return sayFilm(() => t('ui.film_cannot')); }
  const mine = filming = new AbortController(), stop = () => mine.abort(), stopped = new Promise(r => mine.signal.addEventListener('abort', r));
  document.addEventListener('visibilitychange', stop);         // a page out of sight draws nothing
  view.pause(false); view.film(true); document.body.classList.add('filming');
  sayFilm(() => t('ui.filming', { n: FILM_S })); redraw();
  let made = null;
  try { await Promise.race([view.ready(), stopped]); made = await film(view.canvas, FILM_S, mine.signal); } catch (e) { /* said below */ }
  document.removeEventListener('visibilitychange', stop);
  view.film(false); document.body.classList.remove('filming'); filming = null;
  redraw();
  if (!made) { box.hidden = mine.signal.aborted; return sayFilm(() => t('ui.film_cannot')); }

  URL.revokeObjectURL($('filmVideo').src);
  $('filmVideo').src = $('filmFile').href = URL.createObjectURL(made.video);
  $('filmFile').download = `${name}.${made.ending}`;
  $('filmFile').hidden = $('filmVideo').hidden = false;
  sayFilm(() => t('ui.filmed'));
  if (!kept) return;
  sayFilm(() => t('ui.film_sending'));
  try { await connection.saveClip(show.id, made.video); sayFilm(() => t('ui.film_kept', { title: name })); filmKept = setTimeout(filmDone, 8000); }
  catch (e) { sayFilm(() => t(e.status === 501 ? 'ui.film_no_ffmpeg' : 'ui.film_not_kept')); }
}
/** Where a show's video is: the built-in effects bring theirs, the server keeps those of the owner's shows. */
function clipOf(id) {
  if (find(id) && !find(id).name) return { video: `clips/${id}.mp4`, still: `clips/${id}.jpg` };
  const made = state?.clips?.[id];
  return made ? { video: `own-clips/${id}.mp4?${made}`, still: `own-clips/${id}.jpg?${made}` } : null;
}
/** Does something with the connection of the tree that the chooser names. */
const send = act => (way.going ? way.there().then(act) : act(connection));
const keep = promise => promise.then(() => say(''), () => say('ui.not_saved'));

function wire() {
  $('pause').onclick = () => { filming?.abort(); view.pause(!view.paused); redraw(); };
  $('film').onclick = makeFilm;
  $('filmedClose').onclick = () => { filming?.abort(); $('filmed').hidden = true; };
  $('full').onclick = () => full(!document.body.classList.contains('full'));
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) full(false); });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (!$('menu').hidden) { toggleMenu(false); $('menuButton').focus(); } else if (document.body.classList.contains('full')) full(false); else if (tool && history.state?.inside) history.back(); else if (tool) leaveTool();
  });
  // A recipe has its own way of being changed: the lab.
  $('tune').onclick = async () => {
    if (guest?.tune) return guest.tune();
    const isRecipe = !!here.effect.defaults.recipe, module = isRecipe ? await panels.load({ id: 'lab' }, i18n.need) : tuning;
    if (tool?.module === module && (!isRecipe || history.state?.inside)) leaveTool(); else openTool(module, false, true);
  };
  $('toolBack').onclick = () => (named ? goUp() : leaveTool());
  $('shape').onclick = async () => {
    const module = await panels.load({ id: 'tree' }, i18n.need);
    if (tool?.module === module) return leaveTool();
    if (document.body.classList.contains('full')) full(false);
    openTool(module);
  };
  $('mine').onclick = () => showTree({ tree: null });
  addEventListener('popstate', () => {
    goingUp = false;
    if (tool && history.state?.tool && !history.state.inside) {
      // One level up; or a step left over from a tool that was open before this one.
      const up = inner; inner = null;
      if (up) { wayUp(); up(); scroller().scrollTop = outer; if ($('toolBox').contains(document.activeElement)) document.activeElement.scrollIntoView({ block: 'nearest' }); } else history.back();
    }
    if (!tool || history.state?.tool) return;
    // One step back the address may still have the link that something was made of meanwhile.
    if (location.hash && location.hash === forgotten) forgetLink();
    closeTool(); $('tune').focus({ preventScroll: true });
  });
  if (history.state?.tool) history.replaceState(null, '');       // loaded again: nothing is open now
  $('share').onclick = share;
  $('trees').onchange = () => { const id = $('trees').value; look(id === 'all' ? state.tree : id, id === 'all'); };
  $('toLab').onclick = () => page.open('lab');
  $('offerYes').onclick = () => page.open('setup');
  $('offerLater').onclick = () => { memory.set({ setupLater: true }); redraw(); };
  $('sharedClose').onclick = () => { $('shared').hidden = true; };
  $('together').onclick = () => playTogether(true);
  $('only').onclick = () => playTogether(false);
  // Favourites are one of the choices, not a second filter on top: whoever looks through them would find the others empty.
  $('moods').onclick = e => { const b = e.target.closest('button'); if (b) { memory.set({ mood: b.dataset.mood, onlyFavourites: false }); redraw(); } };
  $('favourites').onclick = () => { memory.set({ mood: '', onlyFavourites: true }); redraw(); };
  $('groups').onclick = e => { const b = e.target.closest('button'); if (b) { memory.set({ group: b.value }); redraw(); } };
  $('rotate').onclick = () => { const on = $('rotate').getAttribute('aria-checked') !== 'true', { id } = chosenGroup(); keep(send(to => to.rotate(on, id))); };
  $('menuButton').onclick = () => toggleMenu($('menu').hidden);
  document.addEventListener('click', e => { if (!$('menu').hidden && !e.target.closest('#menu, #menuButton')) toggleMenu(false); });
  $('languages').onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    await i18n.choose(b.lang);
    write(); fillMenu();
    if (tool) openTool(tool.module, true);
  };
  addEventListener('hashchange', () => openLink());
  // On a phone the tree covers the cards that scroll away under it.
  const covered = new ResizeObserver(() => cards.watch(getComputedStyle($('side')).overflowY === 'auto' ? 0 : $('stage').offsetHeight));
  covered.observe($('stage'));
}
/** A link can carry a show with its colours. It plays on this screen only: opening it must not change a real tree. */
function openLink(blend) {
  const picture = screenIn(location.hash);
  if (picture) showTree(picture, false);
  if (codeIn(location.hash)) return cards ? openCode() : false;            // the page has to be there first
  const link = fromLink(location.hash), show = link && find(link.id);
  if (!show) return false;
  return attempt(show.id, link.for(show.effect.defaults), { at: 0, blend }, () => {
    onlyHere = true;
    if (link.name && !show.name) here = { ...here, name: link.name };
    if (!treePlays()) tellTree(); else redraw();
  });
}

/** A link can also carry a program, for the effect editor. It is only shown there: running it is up to its reader. */
async function openCode() {
  const word = codeIn(location.hash), module = await panels.load({ id: 'code' }, i18n.need);
  forgetLink();
  module.receive(word);
  openTool(module);
}

// ----------------------------------------------------------------- the start
const texts = i18n.start();
if (!RECORD) all = memory.get('all');
const ending = new AbortController();
connection = await connect(RECORD ? {} : { tree: memory.get('tree'), all, signal: ending.signal });
way = openWay(connection, ending);
if (RECORD) (await import('./record.js')).record(view, connection);
else {
  askLayout().then(() => { if (mine.layout && ownPicture()) putUp(); });
  onlyHere = memory.get('onlyHere');
  // The lights first; the cards and the texts may take a moment longer.
  connection.watch(follow);
  openLink(0);
  await texts;
  $('project').hidden = false; $('intro').hidden = connection.can.clips;
  for (const one of Object.keys(i18n.LANGUAGES)) $('languages').append(Object.assign(document.createElement('button'), { type: 'button', lang: one, textContent: one.toUpperCase(), title: i18n.LANGUAGES[one] }));
  lights = createLights($('lights'), { t, act: {
    lights(now) {
      if (now.brightness) view.dim(now.brightness / 100); else view.pause(false);
      keep(send(to => to.lights(now)));
    },
    follow() { view.pause(false); keep(send(to => to.timetable({ follow: true }))); },
  } });
  cards = createCards($('cards'), { act: { play: choose, star: (id, on) => keep(send(to => to.favourite(id, on))) }, clipOf, t });
  write(); wire();
  await fillMenu();
  if (codeIn(location.hash)) await openCode();
  document.body.classList.add('ready');
}
