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
import { icon as pictured } from './dom.js';
import { createLights } from './lights.js';
import { groupName, titleOf, treeName } from './names.js';
import { NEW } from './recipes.js';
import { createView } from './view3d.js';
import { canFilm, film } from './film.js';
import { pictureOf, screenIn, screenLink, tidyScreen } from './screen.js';
import * as i18n from './i18n.js';
import { entryOf, openMine } from './mine.js';
import * as panels from './panels.js';
import { openTrail } from './trail.js';
import { openPlaying } from './playing.js';

const { t } = i18n;
const $ = id => document.getElementById(id);
const label = (button, text) => { button.title = text; button.setAttribute('aria-label', text); };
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
let aside = null;                // the tool whose program made room for something else, but is still open
let playing = null;              // the buttons back and forward, and who takes turns (playing.js)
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
  if (!guest) playing?.note();
  for (const tell of watchers) tell(here, why);
  redraw();
}
/** What a tool plays on the screen makes room for something that is chosen. */
function leaveGuest() {
  if (guest?.passing) guest.close(); else aside = guest ?? aside;
  guest = null;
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
  leaveGuest();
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
async function tellTree(how) {
  const { id, params } = here;
  try {
    // On the way to another tree it is for that one.
    // Then its own picture is on the way, too.
    const { going } = way, to = going ? await way.there() : connection;
    if ((onlyHere || (!going && !ownPicture())) && to.can.tree) return;
    await to.show(id, params, how); say('');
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
  playing?.note();
  showTuned(); redraw();
}
/** For the panels: what plays, and ways to change it. */
const page = {
  current: () => here, change, title: id => titleOf(id), play: (id, params) => { forgetLink(); return attempt(id, params, {}); },
  // What is open: `leave` and `up` go one step back, `open` opens a panel in its place, `inside(up, name)` goes one step in.
  leave: () => trail.up(), up: () => trail.up(), open: (id, wish) => trail.go(panels.stepsTo(id), { wish }), inside(up, name) { trail.inside(() => { wayUp(); up(); }); wayUp(name); }, top: () => { scroller().scrollTop = 0; },
  /** Everything of one's own (mine.js): to be opened where it was made, and played. */
  mine: openMine({ connection: () => connection, state: () => state, t }), edit: editOwn,
  playOwn: ({ id, key, recipe }) => (key ? page.play(NEW, { recipe: { ...recipe, id: NEW } }) : choose(id)),
  plays: ({ kind, id, key, recipe }) => kind !== 'code' && here.id === id && (!key || same(here.params.recipe?.layers, recipe.layers)),
  /** To the cards, with a word on how one gets other colours. */
  hint() { hinted = true; trail.go([]); }, speak,
  /** tell(show, why) whenever something else plays, or it was tuned from elsewhere; `why` is 'flashing' when a
   * change was taken back for that. Returns a function that ends it. */
  watch(tell) { watchers.add(tell); return () => watchers.delete(tell); },
  /** What plays goes on under another name: it was just saved as that profile. */
  become(id) {
    const show = meant(id, {});
    if (!show) return;
    keepChanges(here.id, {}); keepChanges(id, {});
    here = show; playHere({ at: view.seconds() });
    if (!guest) playing?.note();
    for (const tell of watchers) tell(here);
    redraw();
  },
  /** A tool plays something of its own with view.play(), on this screen only, under this name; null gives the
   * screen back. `link()` resolves to an address for "Share", or null; `tune()` answers "Colours and tempo". The real tree goes on with what it plays. */
  borrow(next) {
    // The tool that is closed had made room for something else before.
    if (!next && (!guest || guest.passing)) { aside = null; return; }
    const was = guest; guest = next;
    if (!next?.passing) aside = null; else if (was && !was.passing) aside = was;
    if (was !== next && was?.passing) was.close();
    if (next) playing?.note(); else playing?.returned();
    if (was && !next) { filming?.abort(); playHere({ at: treePlays() && inStep() && state ? state.show.seconds : 0 }); }
    redraw();
  },
  share: offerLink,
  /** What the connection last said, and tell(state) whenever it says something. */
  state: () => state,
  listen(tell) { listeners.add(tell); return () => listeners.delete(tell); },
  /** Whether a panel is open, or has another one on top of it. */
  isOpen: id => trail.steps.includes(id),
  /** Whether code written on this page is on the real tree just now: 'this' one that is open, or the one 'before' (panels/code/on-tree.js). */
  codeOnTree: () => null, refresh: () => redraw(),
  /** Whether it is what borrowed the screen last, and still has it. */
  hasScreen: one => guest === one,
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
  if (guest && tool) trail.again();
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
  const oneTree = tool?.module.oneTree, focused = document.activeElement === $('trees');
  connection = arrived.connection; state = null; mine = { of: connection, layout: arrived.layout };
  closeTool();
  // Whoever chooses a real tree wants to see that one.
  if (!ownPicture()) { screen = { ...screen, tree: null }; memory.set({ screen }); }
  putUp();
  connection.watch(follow);
  drawPlaces();
  // A tool that is not about the tree goes on where it was.
  if (!way.going) await trail.again({ again: !oneTree });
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
  const real = !!state && treePlays(), tree = real && !state.live ? state.show.id : null, favourites = state?.favourites || [], groups = state?.groups || [];
  const group = chosenGroup(), takes = state?.rotate ? groups.find(g => g.id === state.group) : null, rotating = !!takes && takes === group;
  if (state) lights.show(all ? { ...state, timetable: null } : state);
  drawTrees();
  $('now').textContent = guest ? guest.name() : nameHere();
  $('elsewhere').textContent = page.codeOnTree() ? t(page.codeOnTree() === 'this' && guest && !guest.passing ? 'ui.tree_shows_this' : 'ui.tree_your_code') : real && state.live ? t('ui.tree_tries_code') : real && (guest || tree !== here.id) ? (tree === null ? t('ui.tree_dark') : t('ui.on_tree_now', { title: titleOf(tree) })) : all && state?.trees ? t('ui.pictured', { name: treeName(state.trees, state.tree) }) : '';
  $('where').hidden = !real || !!guest;
  $('together').setAttribute('aria-pressed', inStep()); $('only').setAttribute('aria-pressed', !inStep());
  $('another').hidden = !real || ownPicture();
  $('tune').classList.toggle('changed', !guest && !!Object.keys(here.params).length);
  playing.draw();
  const own = !guest && here.id !== null && (here.id === NEW || !!find(here.id)?.name) && !['lab', 'code', 'tune'].includes(tool?.id);
  $('edit').hidden = !own; if (own) label($('edit'), t('ui.edit_it', { name: nameHere() }));
  $('tune').disabled = $('share').disabled = $('film').disabled = here.id === null && !guest;

  const gone = (state?.strings || []).map((s, i) => (s.ok === false ? s.name || t('ui.string_n', { n: i + 1 }) : null)).filter(Boolean);
  const failed = (state?.trees || []).filter(one => one.failed).map(({ id }) => treeName(state.trees, id));
  const trouble = (said && t(said)) || (state && !state.answers ? t('ui.server_gone') : state?.stopped ? t('ui.stopped', { title: titleOf(state.stopped) }) : gone.length ? t('ui.strings_gone', { names: gone.join(', ') }) : failed.length ? t('ui.tree_failed', { names: failed.join(', ') }) : '');
  if ($('trouble').textContent !== trouble) $('trouble').textContent = trouble;

  // Only a server that has no lights yet says so.
  $('offer').hidden = !connection.can.setup || state?.set_up !== false || memory.get('setupLater');

  const onlyFavourites = memory.get('onlyFavourites'), kept = memory.get('mood'), mood = onlyFavourites || !['calm', 'party', 'night'].includes(kept) ? '' : kept;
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
  const count = cards.draw({ shows: shows(), mood, only: onlyFavourites && group ? group.shows : null, flashing: state?.flashing !== false, favourites, here: here.id, tree });
  showBroken(state?.broken || []);
  $('none').hidden = count > 0;
  $('hint').hidden = !hinted;
  if (!count) $('none').textContent = t(!onlyFavourites || group?.id === 'favourites' ? 'ui.none_yet' : 'ui.group_empty');
  showPause();
  if (!guest && $('sharedLink').value !== linkOf(here)) $('shared').hidden = true;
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
  cards.write(); lights.write(); drawPlaces();
  $('filmedText').textContent = filmSays();
  redraw();
}

// ------------------------------------- beside the tree: the cards, or a panel
let tool = null;                 // the open one: { id, module, close }
let hinted = false;              // whether the cards say how one of them gets other colours
const scrolled = [];             // how far each step was scrolled
let depth = 0;
const scroller = () => (getComputedStyle($('side')).overflowY === 'auto' ? $('side') : document.scrollingElement);
const trail = openTrail(show), isPlace = id => panels.PLACES.some(p => p.id === id);
/** Puts the last of the steps beside the tree. `wish`: what the panel is to begin with. `again`: it was open before. */
async function show(steps, { wish, again = false } = {}) {
  const known = [...panels.places(connection.can), ...panels.tools(connection.can)].map(p => p.id), id = steps.at(-1);
  // What this tree has not got, after a step back or with another one.
  if (id && !known.includes(id)) { trail.go([]); return; }
  const modules = await Promise.all(steps.map(one => panels.load(one, i18n.need))), module = modules.at(-1);
  scrolled[depth] = scroller().scrollTop;
  const came = depth > 0, top = steps.length < depth || again || !id ? scrolled[steps.length] ?? 0 : 0;
  closeTool(); depth = steps.length;
  $('chooser').hidden = !!id; $('tool').hidden = !id;
  if (id) {
    // Setting up and measuring are about the real tree, so that is what they show.
    if (module.ownTree && !ownPicture()) showTree({ tree: null });
    hinted = false;
    $('toolTitle').textContent = t(module.title);
    $('toolTree').hidden = !module.oneTree || module.saysWhich || !state?.trees;
    above = steps.length > 1 ? t(modules.at(-2).title) : isPlace(id) ? '' : t('ui.effects');
    wayUp();
    const box = document.createElement('div'); $('toolBox').replaceChildren(box);
    tool = { id, module, close: module.open(box, { connection, view, page, t, again, wish }) };
    $('toolTitle').focus({ preventScroll: true });
  } else {
    // One step back the address may still have the link that something was made of meanwhile.
    if (location.hash && location.hash === forgotten) forgetLink();
    if (came && !$('places').contains(document.activeElement)) $('places').firstElementChild?.focus({ preventScroll: true });
  }
  document.body.classList.toggle('writing', !!module?.wide);
  $('tune').setAttribute('aria-pressed', id === 'tune' || id === 'lab');
  drawPlaces(); redraw();
  scroller().scrollTop = top;
}
let above = '';                  // what is one step up from the panel; nothing from a place
function wayUp(name = above) { $('toolBack').hidden = !name; $('toolBack').lastElementChild.textContent = name; }
function closeTool() {
  const was = tool; tool = null;
  was?.close?.(); $('toolBox').replaceChildren();
}
const PLACE = { effects: 'ui.effects', mine: 'ui.place_mine', plan: 'ui.place_plan', groups: 'ui.place_groups', settings: 'ui.place_settings' };
/** The places, always in sight. The one that is marked is where one is, also in a tool of it. */
function drawPlaces() {
  const { steps } = trail, at = steps.find(isPlace) ?? 'effects', all = panels.places(connection.can), names = all.map(({ id }) => t(PLACE[id]));
  if ($('places').dataset.names !== names.join()) {
    $('places').dataset.names = names.join();
    $('places').replaceChildren(...all.map(({ id, icon: picture }, k) => {
      const b = Object.assign(document.createElement('button'), { type: 'button', value: id, onclick: () => goTo(id) });
      b.append(pictured(picture), Object.assign(document.createElement('span'), { textContent: names[k] }));
      return b;
    }));
  }
  const exact = steps.length < 2 && (steps.length === 0 || isPlace(steps[0]));
  for (const b of $('places').children) if (b.value === at) b.setAttribute('aria-current', exact ? 'page' : 'true'); else b.removeAttribute('aria-current');
}
function goTo(id) {
  if (document.body.classList.contains('full')) full(false);
  const steps = id === 'effects' ? [] : [id];
  if (!trail.isInside && same(trail.steps, steps)) scroller().scrollTo({ top: 0, behavior: 'smooth' }); else trail.go(steps);
}
/** A tool on top of whatever is open; if it is open already, back from it. */
function onTop(id) {
  if (trail.steps.at(-1) === id) return trail.up();
  const steps = trail.all(), at = steps.indexOf(id);
  trail.go(at < 0 ? [...steps, id] : steps.slice(0, at + 1));
}
/** Opens one of one's own where it was made. */
async function editOwn({ kind, id, key }) {
  if (kind === 'layers') return trail.go(['mine', 'lab'], { wish: key ? { draft: key } : { show: id } });
  if (kind === 'code' || kind === 'file') return trail.go(['mine', 'code'], { wish: kind === 'code' ? { work: key } : { file: id } });
  if (await choose(id)) trail.go([...(trail.steps[0] === 'mine' ? ['mine'] : []), 'tune']);
}
async function speak(language) { await i18n.choose(language); write(); trail.again(); }

// ---------------------------------------------------------------- the buttons
function icon(button, picture, key) {
  button.querySelector('use').setAttribute('href', '#i-' + picture);
  button.dataset.tLabel = key; label(button, t(key));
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
/** What the buttons back and forward need (playing.js). */
const forPast = {
  here: () => here, guest: () => guest, aside: () => aside, state: () => state, view,
  inStep: () => inStep() && !all, layout: () => page.layout(), leaveGuest, borrow: next => page.borrow(next),
  /** The program that played by itself has ended. */
  ended() { leaveGuest(); playHere(); redraw(); },
  /** Resolves to whether it plays, null if something else was chosen meanwhile. A group that takes turns goes on after it. */
  async attempt(id, params) {
    forgetLink();
    const mine = choice + 1, done = await attempt(id, params, { at: 0 }, () => tellTree({ goOn: true }));
    return done || mine === choice ? done : null;
  },
  choosing() { const mine = ++choice; return () => mine === choice; }, choose,
  wake() { filming?.abort(); view.pause(false); },
  cards: () => [...$('cards').children].filter(card => !card.hidden && card.dataset.id).map(card => card.dataset.id),
  next: () => keep(send(to => to.next())), stopTurns: () => keep(send(to => to.rotate(false, state.group))),
  openGroup(group) { memory.set({ mood: '', onlyFavourites: true, group }); goTo('effects'); redraw(); },
  linkTo: word => `${connection.can.clips ? PUBLIC : location.origin + location.pathname}#${word}${screenLink(screen)}`,
  edit: key => (key ? editOwn({ kind: 'code', key }) : page.open('code')),
};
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
    if (document.body.classList.contains('full')) full(false); else trail.up();
  });
  $('tune').onclick = () => {
    if (guest?.tune) return guest.tune();
    // A recipe has its own way of being changed: the lab.
    if (!here.effect.defaults.recipe) return onTop('tune');
    if (tool?.id === 'lab' && $('toolBox').querySelector('.layers')) trail.up(); else trail.go(['mine', 'lab'], { wish: { playing: true } });
  };
  $('edit').onclick = () => { const one = entryOf(here.id); if (one && one.kind !== 'layers') editOwn(one); else $('tune').click(); };
  $('toolBack').onclick = () => trail.up();
  $('shape').onclick = () => { if (document.body.classList.contains('full')) full(false); onTop('tree'); };
  $('mine').onclick = () => showTree({ tree: null });
  $('share').onclick = share;
  $('trees').onchange = () => { const id = $('trees').value; look(id === 'all' ? state.tree : id, id === 'all'); };
  $('hintClose').onclick = () => { hinted = false; redraw(); };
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
  $('languages').onclick = e => { const b = e.target.closest('button'); if (b) speak(b.lang); };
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
  const word = codeIn(location.hash), module = await panels.load('code', i18n.need);
  forgetLink();
  module.receive(word);
  await trail.go(['mine', 'code']);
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
  cards = createCards($('cards'), { act: { play: choose, star: (id, on) => keep(send(to => to.favourite(id, on))), edit: id => editOwn(entryOf(id)) }, clipOf, t });
  playing = openPlaying(forPast, t);
  playing.note();
  write(); wire();
  // So that they open at once, also when the Wi-Fi is gone by then.
  await Promise.all([...panels.places(connection.can).slice(1), ...panels.tools(connection.can)].map(p => panels.load(p.id, i18n.need)));
  if (codeIn(location.hash)) await openCode();
  document.body.classList.add('ready');
}
