/* The page: puts the tree up, then the cards beside it, and keeps the screen,
 * the cards and the real tree in step.
 */
import livingRoom from '../trees/living_room.js';
import { strings } from '../effects/draw.js';
import { FIRST, find, isMeasuring, shows } from '../shared/catalogue.js';
import { connect } from './connection.js';
import { openWay } from './way.js';
import { createCards } from './cards.js';
import { memory } from './storage.js';
import { changed, codeIn, fromLink, same, settings, tidy, toLink } from '../shared/settings.js';
import { asShow } from '../shared/book.js';
import { changesTo, keepChanges } from './drafts.js';
import { flashes } from '../shared/flashing.js';
import { el, icon as pictured } from './dom.js';
import { createLights } from './lights.js';
import { groupName, titleOf, treeName } from './names.js';
import { NEW } from '../shared/recipes.js';
import { createView } from './view3d.js';
import { canFilm, film } from './film.js';
import { pictureOf, screenIn, screenLink, tidyScreen } from '../shared/screen.js';
import { remembered, takeOverFirst } from './samples.js';
import { USUAL_WIDTH, widened } from '../trees/look.js';
import { asOwn, tidyOwn } from '../trees/ready.js';
import * as i18n from './i18n.js';
import { entryOf, openMine } from './mine.js';
import * as panels from './panels.js';
import { INSIDE, openTrail } from './trail.js';
import { troubleText } from './trouble.js';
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
  console.error('no tree in 3D:', e);
  view = { play: nothing, setLayout: nothing, look: nothing, lookFrom: nothing, dim: nothing, pause: nothing, film: nothing, seconds: () => 0, paused: false, ready: async () => {} };
  $('no3d').hidden = false;
}
window.view3d = view;            // for looking around from the console
let screen = RECORD ? tidyScreen(null) : remembered(tidyScreen(memory.get('screen')));      // which tree the picture shows (screen.js)
view.setLayout(pictureOf(screen).layout ?? livingRoom, pictureOf(screen).looks);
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
let guest = null;                // what a tool plays on this screen only, instead of `here`: { name(), link(), tune(), left() }
let aside = null;                // the tool whose program made room for something else, but is still open
let playing = null;              // the buttons back and forward, and who takes turns (playing.js)
let filming = null;              // ends the film when aborted
let cards = null, lights = null; // what stands beside the tree, once its texts are there
const watchers = new Set(), listeners = new Set(), treeWatchers = new Set();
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
  const was = here;
  here = show;
  playHere(options);
  if (!guest) playing?.note();
  for (const tell of watchers) tell(here, why);
  // Something else plays now, from another phone or the timetable: these are not its colours.
  // Only the same under another name: it was just saved, and has a card of its own.
  if (sheet?.at && sheet.at !== id && !moving) trail.sheet(was.effect === show.effect && same(settings(was), settings(show)) ? `tune:${id}` : null);
  redraw();
}
/** What a tool plays on the screen makes room for something that is chosen. */
function leaveGuest() {
  const was = guest;
  if (was?.passing) was.close(); else aside = was ?? aside;
  guest = null; was?.left?.();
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
  if (guest?.passing) playing.again(0);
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
  // What is open: `leave` and `up` go to the root of the place, `open` opens a panel in the place it belongs to, or
  // on the picture. `inside(up, name, title)` goes one step in, from `name` to `title`.
  leave: () => trail.up(), up: () => trail.up(), open(id, wish) { if (panels.isSheet(id)) trail.sheet(id); else trail.go(panels.placeOf(id), { open: id, wish }); },
  inside(up, name, title) { trail.inside(() => { heading(); up(); }); heading(name, title); }, top: () => { scroller().scrollTop = 0; },
  /** Everything of one's own (mine.js): to be opened where it was made, and played. */
  mine: openMine({ connection: () => connection, state: () => state, current: () => here, play: (id, params) => page.play(id, params), t }), edit: editOwn,
  playOwn: ({ id, key, recipe }) => (key ? page.play(NEW, { recipe: { ...recipe, id: NEW } }) : choose(id)),
  /** Draws a list anew in which the colours may be open: they are put away and back. */
  redrawn(draw) { const at = sheet?.at; if (at) sheetHome(); draw(); if (at) { if (spotOf(at)) sheetUnder(at); else trail.sheet(null); } },
  tuning: () => !!sheet?.at,
  plays: ({ kind, id, key, recipe }) => kind !== 'code' && here.id === id && (!key || same(here.params.recipe?.layers, recipe.layers)),
  /** To the cards, with a word on how one gets other colours. */
  hint() { hinted = true; trail.go('effects'); }, speak,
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
    // It has a card of its own now.
    if (sheet?.at) trail.sheet(`tune:${id}`);
  },
  /** A tool plays something of its own with view.play(), on this screen only, under this name; null gives the
   * screen back. `link()` resolves to an address for "Share", or null; `tune()` answers "Colours and tempo"; `left()` hears that something else has the screen. The real tree goes on with what it plays. */
  borrow(next) {
    // The tool that is closed had made room for something else before.
    if (!next && (!guest || guest.passing)) { aside = null; return; }
    const was = guest; guest = next;
    if (!next?.passing) aside = null; else if (was && !was.passing) aside = was;
    if (was !== next && was?.passing) was.close();
    if (next) playing?.note(); else playing?.returned();
    if (was && !next) { filming?.abort(); playHere({ at: treePlays() && inStep() && state ? state.show.seconds : 0 }); }
    if (was !== next) was?.left?.();
    redraw();
  },
  /** What has the screen now, of those that borrow it. */
  borrowing: () => guest,
  share: offerLink,
  /** What the connection last said, and tell(state) whenever it says something. */
  state: () => state,
  listen(tell) { listeners.add(tell); return () => listeners.delete(tell); },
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
  /** tell() when the picture shows another tree. Returns a function that ends it. */
  onTree(tell) { treeWatchers.add(tell); return () => treeWatchers.delete(tell); },
  /** Which tree the picture shows (screen.js), and changes to that. */
  shown3d: () => screen, show3d: changes => showTree(changes), pictureLink: () => pictureLink(),
  /** How the real tree looks, every value of it; until somebody has said something, as this browser showed it. */
  lookNow() { const { looks } = pictureOf({ ...screen, tree: null }, state?.look); return { height: 1.5, width: USUAL_WIDTH, table: false, fir: looks.kind, baubles: looks.baubles, ...state?.look }; },
  /** Shows the real tree with another look before it is kept; null: as it is. */
  tryLook(look) { trial = look; if (ownPicture()) { if (look) putUp(true); else refresh(); } },
  /** What a sample of the tree in the picture begins with. Of a real one it has how it looks and how
   * it is wound as somebody said, but not what was measured. */
  async sampleNow() {
    const { looks } = ownPicture() ? ownNow() : pictureOf(screen), dress = { fir: looks.kind, baubles: looks.baubles, table: looks.base > 0 };
    if (!ownPicture()) return { ...dress, own: screen.tree === 'own' ? screen.own : asOwn(screen.tree), name: screen.id ? '' : screen.name };
    const { strings, wound } = await page.myLayout();
    return { ...dress, own: tidyOwn({ ...wound, strings: strings.length, leds: strings[0].points.length, height: looks.high, width: state?.look?.width }) };
  },
  /** Shows a sample, with its details beside it: the tools for the real tree make room. */
  showSample(one) { showTree(one); trail.go('settings', { open: null, sheet: 'tree' }); },
  /** To the list of the real trees, to make another one of this sample. */
  newTree: sample => trail.go('settings', { open: null, sheet: null, wish: { sample } }),
};

// ------------------------------------------------- the tree on the screen
let mine = { of: null, layout: null, drawn: undefined };   // the layout of the page's own tree, as this connection last said
let trial = null;                // a look that is being tried on it
let inPicture = '';              // what of the own tree is in the picture
/** Resolves to whether it still matters: another connection may have taken over. */
async function askLayout() {
  const of = connection, drawn = state?.drawn;
  let layout, asked = drawn;
  // Without an answer the one that is there stays, and the next news asks again.
  try { layout = await of.layout(); } catch (e) { layout = mine.of === of ? mine.layout : null; asked = undefined; }
  if (of !== connection) return false;
  mine = { of, layout, drawn: asked };
  return true;
}
/** The page's own tree as it looks now: { layout, looks }. */
function ownNow() {
  const { looks } = pictureOf({ ...screen, tree: null }, trial ?? state?.look);
  // The server has made it as wide as its owner said; another width is only being tried.
  const by = trial?.width && USUAL_WIDTH * trial.width / (state?.look?.width ?? USUAL_WIDTH);
  return { layout: (by ? widened(mine.layout, by) : mine.layout) ?? livingRoom, looks };
}
function putUp(atOnce = false) {
  const { layout, looks } = ownPicture() ? ownNow() : pictureOf(screen);
  inPicture = ownPicture() ? JSON.stringify([layout, looks]) : '';
  view.setLayout(layout, { ...looks, atOnce });
}
/** The own tree may be another one than in the picture: set up, measured, or given another look, here or on another phone. */
async function refresh() {
  // It came together with this state.
  if (state && mine.drawn === null) mine.drawn = state.drawn;
  if (state && state.drawn !== mine.drawn && !await askLayout()) return;
  // Setting up and measuring show something of their own; it comes when they are done.
  if (!ownPicture() || trial || mine.of !== connection || ['setup', 'scan'].includes(tool?.id)) return;
  const { layout, looks } = ownNow();
  if (JSON.stringify([layout, looks]) === inPicture) return;
  putUp(); treeChanged();
}
function treeChanged() { for (const tell of treeWatchers) tell(); if (guest?.passing) playing.again(); }
/** Shows another tree, or another kind of fir. The real tree hears nothing of it:
 * while the picture is not its own, what is chosen stays on the screen. `keep`:
 * for the next visit, too. */
function showTree(changes, keep = true) {
  const slides = screen.tree === 'own' && !!changes.own && (changes.id ?? screen.id) === screen.id;
  screen = tidyScreen({ ...screen, ...changes });
  if (keep) memory.set({ screen });
  if (!ownPicture() || mine.of === connection) putUp(slides); else page.ownTree();
  if (state?.flashing === false) stopFlashing();
  treeChanged();
  redraw();
  for (const tell of listeners) tell(state);
}

// ------------------------------------------------------------- several trees
// Each has a connection of its own; `all` sends what is chosen to the others, too.
let way = null, all = false;     // `way` leads from one to another (way.js)
/** Looks at the tree with that id, null for the first. The picture, the cards and an open tool go over to it. */
async function look(id, toAll) {
  const tree = id === state?.trees?.[0].id ? null : id;
  if (id !== state?.tree && sheet?.id === 'tune') trail.sheet(null);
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
  connection = arrived.connection; state = null; mine = { of: connection, layout: arrived.layout, drawn: null }; trial = null;
  closeTool();
  // Whoever chooses a real tree wants to see that one.
  if (!ownPicture()) { screen = tidyScreen({ ...screen, tree: null }); memory.set({ screen }); }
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
    if (id !== here.id || !same(show.params, here.params)) {
      // The colours on the picture were those of what played until now.
      if (id !== here.id && sheet?.key === 'tune') trail.sheet(null);
      setHere(id, params, { at: seconds, blend: id === here.id ? undefined : fade_s }); if (!ownPicture() && state.flashing === false) stopFlashing();
    } else if (treePlays() && Math.abs(view.seconds() - seconds) > 0.35) playHere({ at: seconds });
  }
  if (flashed && state.flashing === false) stopFlashing();
  refresh();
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

/** Everything on the page that says how things stand. Only what has changed is touched. */
function redraw() {
  if (!cards) return;
  if (state) lights.show(all ? { ...state, timetable: null } : state);
  drawTrees();
  drawTitle();
  playing.draw();
  drawButtons();
  drawTrouble();
  drawOffer();
  drawFilter();
  drawTurns();
  drawCards();
  showBroken(state?.broken || []);
  // The card is not among those that are shown any more.
  if (sheet?.at && !tool && !cards.find(sheet.at)) trail.sheet(null);
  showPause();
  if (!guest && $('sharedLink').value !== linkOf(here)) $('shared').hidden = true;
}
/** Whether there is a real tree, and it has said how it is: on the way to another one nobody has yet. */
const isReal = () => !!state && treePlays();
/** What the real tree shows, as far as that is a show. */
const shownOnTree = () => (isReal() && !state.live ? state.show.id : null);
/** What the real tree does, if that is something else than the picture. */
function elsewhereText() {
  const code = page.codeOnTree();
  if (code) return t(code === 'this' && guest && !guest.passing ? 'ui.tree_shows_this' : 'ui.tree_your_code');
  if (isReal() && state.live) return t('ui.tree_tries_code');
  const onTree = shownOnTree();
  if (isReal() && (guest || onTree !== here.id)) return onTree === null ? t('ui.tree_dark') : t('ui.on_tree_now', { title: titleOf(onTree) });
  return all && state?.trees ? t('ui.pictured', { name: treeName(state.trees, state.tree) }) : '';
}
function drawTitle() {
  $('now').textContent = guest ? guest.name() : nameHere();
  $('elsewhere').textContent = elsewhereText();
  $('another').hidden = !isReal() || ownPicture();
}
/** Whether what plays can be changed with the pencil beside its name: it is one's own, and not being changed already. */
function canEditHere() {
  if (guest || here.id === null) return false;
  const isOwn = here.id === NEW || !!find(here.id)?.name;
  return isOwn && !['lab', 'code'].includes(tool?.id) && sheet?.id !== 'tune';
}
function drawButtons() {
  $('where').hidden = !isReal() || !!guest;
  $('together').setAttribute('aria-pressed', inStep());
  $('only').setAttribute('aria-pressed', !inStep());
  $('edit').hidden = !canEditHere();
  if (canEditHere()) label($('edit'), t('ui.edit_it', { name: nameHere() }));
  // In the lab every layer has its colours and its speed: there is nothing more to tune.
  $('tune').hidden = inLab();
  $('tune').classList.toggle('changed', !guest && Object.keys(here.params).length > 0);
  $('shape').disabled = !!tool?.module.ownTree;
  const isLit = here.id !== null;
  $('tune').disabled = guest ? !guest.tune : !isLit;
  $('share').disabled = guest ? !guest.link : !isLit;
  $('film').disabled = !guest && !isLit;
}
function drawTrouble() {
  const text = said ? t(said) : troubleText(state);
  // It is read out whenever it is written.
  if ($('trouble').textContent !== text) $('trouble').textContent = text;
}
/** Only a server that has no lights yet offers to set them up. */
function drawOffer() { $('offer').hidden = !connection.can.setup || state?.set_up !== false || memory.get('setupLater'); }

const MOODS = ['calm', 'party', 'night'];
/** Which mood the cards are filtered by; '' for none. */
function chosenMood() {
  const kept = memory.get('mood');
  return !memory.get('onlyFavourites') && MOODS.includes(kept) ? kept : '';
}
/** The buttons above the cards: a mood, or the favourites with their groups. */
function drawFilter() {
  const onlyFavourites = memory.get('onlyFavourites'), group = chosenGroup();
  for (const button of $('moods').children) button.setAttribute('aria-pressed', !onlyFavourites && button.dataset.mood === chosenMood());
  $('favourites').setAttribute('aria-pressed', onlyFavourites);
  $('groups').hidden = !onlyFavourites || !group;
  if (group) drawGroups(state.groups, group);
}
function drawGroups(groups, chosen) {
  const names = groups.map(group => [group.id, groupName(group)]), drawn = JSON.stringify(names);
  if ($('groups').dataset.names !== drawn) {
    $('groups').dataset.names = drawn;
    $('groups').replaceChildren(...names.map(([value, textContent]) => el('button', { type: 'button', textContent, value })));
  }
  for (const button of $('groups').children) button.setAttribute('aria-pressed', button.value === chosen.id);
}
/** The switch that lets the effects of the chosen group take turns. */
function drawTurns() {
  const group = chosenGroup();
  // Trees that take turns would not stay in step.
  $('turns').hidden = !memory.get('onlyFavourites') || !group?.shows.length || all;
  if (!group) return;
  const isOn = !!state.rotate && group.id === state.group, tooFew = group.shows.filter(id => find(id)).length < 2 && !isOn;
  $('rotate').setAttribute('aria-checked', isOn);
  $('rotate').disabled = tooFew;
  $('turnsNote').textContent = t(tooFew ? 'ui.turns_few' : 'ui.turns_every');
}
function drawCards() {
  const onlyFavourites = memory.get('onlyFavourites'), group = chosenGroup();
  const count = cards.draw({
    shows: shows(), mood: chosenMood(), only: onlyFavourites && group ? group.shows : null, flashing: state?.flashing !== false,
    favourites: state?.favourites || [], here: here.id, tree: shownOnTree(),
  });
  $('none').hidden = count > 0;
  if (!count) $('none').textContent = t(!onlyFavourites || group?.id === 'favourites' ? 'ui.none_yet' : 'ui.group_empty');
  $('hint').hidden = !hinted;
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

// -------------------------------------------- beside the tree: the lit place
// It owns everything there: its own page, or one tool of it. What changes the
// picture lies on the picture, in the sheet, and leaves this side as it is. The
// colours open where they were asked for: on the picture, or under the card.
let tool = null;                 // what is open there: { id, module, close }; null for the cards
let sheet = null;                // what is in the sheet: { key, id, at, module, close, from }; `at` is the show under whose card it stands, if any
let hinted = false;              // somebody came to give an effect other colours: a tap on a card opens them, and a line above says so
const scrolled = {};             // how far each page was scrolled
const scroller = () => (getComputedStyle($('side')).overflowY === 'auto' ? $('side') : document.scrollingElement);
const trail = openTrail(show), pageOf = ({ place, open }) => (open && open !== INSIDE ? open : place), inLab = () => tool?.id === 'lab' && !!here.effect.defaults.recipe && !!$('toolBox').querySelector('.layers');
/** Puts where one is on the screen: only what is not there yet. */
async function show(now, before, { wish, again = false, anew = false } = {}) {
  const { can } = connection, id = pageOf(now), was = pageOf(before);
  // What this tree has not got.
  if (!panels.places(can).some(p => p.id === now.place)) { trail.go('effects', { open: null }); return; }
  if (now.place !== id && !panels.tools(can).some(p => p.id === id)) { trail.go(now.place, { open: null }); return; }
  if (anew || wish || now.place !== before.place || now.open !== before.open) {
    const load = one => (one === 'effects' ? null : panels.load(one, i18n.need)), [root, module] = await Promise.all([load(now.place), load(id)]);
    scrolled[was] = scroller().scrollTop;
    if (sheet?.at) { sheet.scroll = null; sheetHome(); }
    closeTool();
    $('chooser').hidden = id !== 'effects'; $('tool').hidden = id === 'effects';
    if (module) {
      // Setting up and measuring are about the real tree, so that is what they show.
      if (module.ownTree && !ownPicture()) showTree({ tree: null });
      hinted = false;
      headed = { title: t(module.title), above: id === now.place ? '' : t(root.title) };
      heading();
      $('toolTree').hidden = !module.oneTree || module.saysWhich || !state?.trees;
      const box = document.createElement('div'); $('toolBox').replaceChildren(box);
      tool = { id, module, close: module.open(box, { connection, view, page, t, again: again || now.open === INSIDE, wish }) };
      if (!now.sheet) $('toolTitle').focus({ preventScroll: true });
    } else {
      // One step back the address may still have the link that something was made of meanwhile.
      if (location.hash && location.hash === forgotten) forgetLink();
      if (was !== id && !$('places').contains(document.activeElement)) $('places').firstElementChild?.focus({ preventScroll: true });
    }
    document.body.classList.toggle('writing', !!module?.wide);
    scroller().scrollTop = again || !module ? scrolled[id] ?? 0 : 0;
  }
  if (anew || now.sheet !== (sheet?.key ?? null)) await showSheet(now.sheet);
  drawPlaces(); redraw(); refresh();
}
let headed = { title: '', above: '' };      // the line on top of a panel: its name, and what is above it
/** The same line everywhere: where the link leads, then where one is. */
function heading(above = headed.above, title = headed.title) {
  $('toolBack').hidden = !above; $('toolBack').lastElementChild.textContent = above;
  $('toolTitle').textContent = title;
}
function closeTool() {
  const was = tool; tool = null;
  was?.close?.(); $('toolBox').replaceChildren();
}

// ----------------------------------------------- on the picture, or under a card
const SHEET = $('sheet'), small = matchMedia('(max-width:859px),(max-height:500px)');
/** On a phone the sheet covers what is under the tree; on a wide screen it takes a part of the picture. */
const covers = () => small.matches && !sheet?.at;
/** Where a show stands in the lit place: its card, or its row in the list of one's own. */
const spotOf = id => (tool ? $('toolBox').querySelector(`[data-show="${CSS.escape(id)}"]`) : cards.find(id));
function sheetHome() {
  cards.open(null);
  if (SHEET.parentNode !== $('stage')) $('sheetBack').after(SHEET);
  SHEET.classList.remove('under');
}
/** Puts the sheet under the card or the row it belongs to. */
function sheetUnder(id) { SHEET.classList.add('under'); if (!tool) return cards.open(id, SHEET);
  const row = spotOf(id); row.after(SHEET);
  const pencil = row.querySelector('.round').getBoundingClientRect();
  SHEET.style.setProperty('--at', `${Math.round(pencil.left + pencil.width / 2 - SHEET.getBoundingClientRect().left)}px`);
}
/** `key` is the sheet, and after a colon the show under whose card it is to stand, if there is one in sight. */
async function showSheet(key) {
  const within = one => (one?.shadowRoot?.activeElement ? within(one.shadowRoot.activeElement) : one);          // the text of the editor
  const [id, wanted] = key?.split(':') ?? [], at = wanted && !small.matches && spotOf(wanted) ? wanted : null, focused = document.activeElement;
  const from = sheet?.from ?? (focused === document.body ? $(id === 'tree' ? 'shape' : 'tune') : within(focused)), was = sheet, scroll = was?.scroll ?? null;
  sheet = null; was?.close?.(); $('sheetBox').replaceChildren(); sheetHome();
  SHEET.hidden = !id; $('sheetBack').hidden = !id || !!at;
  document.body.classList.toggle('sheeted', !!id && !at);
  if (id) {
    const module = await panels.load(id, i18n.need), box = document.createElement('div');
    $('sheetTitle').textContent = t(module.title); SHEET.dataset.of = id;
    if (at) sheetUnder(at);
    $('sheetBox').replaceChildren(box); $('sheetBox').scrollTop = 0;
    sheet = { key, id, at, module, from, close: module.open(box, { connection, view, page, t, again: true }) };
    if (at) sheet.scroll = bringSheet(at);
    $('sheetTitle').focus({ preventScroll: true });
  } else {
    // Back to where the card was pressed, unless somebody went on from there.
    if (scroll && Math.abs(scroller().scrollTop - scroll.to) < 2) scroller().scrollTop = scroll.from;
    // What the sheet covered takes the focus again, unless that is somewhere else already.
    $('side').inert = $('places').inert = false;
    if (focused === document.body || focused === $('sheetBack') || SHEET.contains(focused)) {
      const button = $(was?.id === 'tree' ? 'shape' : 'tune');
      (from?.isConnected && !from.disabled && from.offsetParent ? from : button).focus({ preventScroll: true });
    }
    // Lists that waited may be drawn again.
    for (const tell of listeners) tell(state);
  }
  fitSheet();
  $('shape').setAttribute('aria-expanded', key === 'tree'); $('tune').setAttribute('aria-expanded', key === 'tune');
}
/** Scrolls so that the colours are in sight, together with a good part of their card. */
function bringSheet(id) {
  const side = scroller(), from = side.scrollTop, edge = side.getBoundingClientRect(), own = SHEET.getBoundingClientRect(), card = spotOf(id).getBoundingClientRect();
  const down = Math.min(own.bottom - edge.bottom + 12, own.top - edge.top - Math.min(card.height, edge.height * 0.35));
  if (down > 0) side.scrollTop += down;
  return { from, to: side.scrollTop };
}
/** What the sheet covers takes no taps and no focus. */
function fitSheet() {
  // Turned, or made smaller: it has to stand somewhere else.
  if (sheet && trail.now.sheet?.includes(':') && !!sheet.at !== (!small.matches && !!spotOf(trail.now.sheet.split(':')[1]))) return showSheet(trail.now.sheet);
  $('side').inert = $('places').inert = !!sheet && covers();
}
const toggleSheet = id => trail.sheet(trail.now.sheet === id ? null : id);
/** Plays a show and opens its colours under its card. */
let moving = false;
async function tuneAt(id) {
  moving = true;
  try { if (await choose(id)) trail.sheet(here.effect.defaults.recipe ? null : `tune:${id}`); } finally { moving = false; }
}
/** A card was pressed while the colours of another one are open: they go along. */
const chooseCard = id => (sheet?.at && sheet.at !== id ? tuneAt(id) : choose(id));

const PLACE = { effects: 'ui.effects', mine: 'ui.place_mine', plan: 'ui.place_plan', groups: 'ui.place_groups', settings: 'ui.place_settings' };
/** The places, always in sight. A dot says that something was left open in one. */
function drawPlaces() {
  const { now } = trail, all = panels.places(connection.can), names = all.map(({ id }) => t(PLACE[id]));
  if ($('places').dataset.names !== names.join()) {
    $('places').dataset.names = names.join();
    $('places').replaceChildren(...all.map(({ id, icon: picture }, k) => {
      const b = Object.assign(document.createElement('button'), { type: 'button', value: id, onclick: () => goTo(id) });
      b.append(pictured(picture), Object.assign(document.createElement('span'), { textContent: names[k] }), Object.assign(document.createElement('span'), { className: 'unseen' }));
      return b;
    }));
  }
  for (const b of $('places').children) {
    const lit = b.value === now.place, left = !lit && ![null, INSIDE].includes(trail.openIn(b.value));
    if (lit) b.setAttribute('aria-current', now.open ? 'true' : 'page'); else b.removeAttribute('aria-current');
    b.classList.toggle('left', left); b.lastElementChild.textContent = left ? t('ui.left_open') : '';
  }
}
/** To a place as it was left; the lit one goes to its root, and then to the top. */
function goTo(id) {
  if (document.body.classList.contains('full')) full(false);
  const { now } = trail;
  if (id === now.place && now.open) return trail.up();
  if (id === now.place) return scroller().scrollTo({ top: 0, behavior: 'smooth' });
  // The colours stay behind: what plays may be another one there.
  trail.go(id, { sheet: !covers() && now.sheet === 'tree' ? 'tree' : null });
}
/** The pencil on a card. What is made of layers has its colours in them, so it opens in the lab. */
function edit(id) {
  const one = entryOf(id);
  if (one) return editOwn(one);
  return find(id).effect.defaults.recipe ? trail.go('mine', { open: 'lab', wish: { show: id } }) : sheet?.key === `tune:${id}` ? trail.sheet(null) : tuneAt(id);
}
/** Opens one of one's own where it was made. */
async function editOwn({ kind, id, key }) {
  if (kind === 'layers') return trail.go('mine', { open: 'lab', wish: key ? { draft: key } : { show: id } });
  if (kind === 'code' || kind === 'file') return trail.go('mine', { open: 'code', wish: kind === 'code' ? { work: key } : { file: id } });
  if (sheet?.key === `tune:${id}`) trail.sheet(null); else await tuneAt(id);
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
const linkOf = show => `${connection.can.clips && !find(show.effect.id)?.titles ? PUBLIC : location.origin + location.pathname}#${toLink(show.effect.id, changed(settings(show), show.effect.defaults), show.name)}${pictureLink()}`;
/** Which tree is in the picture, for a link. Of a real one only the kind of fir goes along. */
function pictureLink() {
  if (!ownPicture() || !state?.look) return screenLink(screen);
  const { kind, baubles } = ownNow().looks;
  return screenLink({ tree: null, fir: kind === 'nordmann' ? null : kind, baubles });
}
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
  try { await Promise.race([view.ready(), stopped]); made = await film(view.canvas, FILM_S, mine.signal); } catch (e) { console.error('not filmed:', e); }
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
  say, inStep: () => inStep() && !all, layout: () => page.layout(), leaveGuest, borrow: next => page.borrow(next),
  /** The program that played by itself has ended. */
  ended() { leaveGuest(); playHere(); playing.returned(); redraw(); },
  /** Resolves to whether it plays, null if something else was chosen meanwhile. A group that takes turns goes on after it. */
  async attempt(id, params) {
    forgetLink();
    const mine = choice + 1, done = await attempt(id, params, { at: 0 }, () => tellTree({ goOn: true }));
    return done || mine === choice ? done : null;
  },
  choosing() { const mine = ++choice; return () => mine === choice; }, choose: id => chooseCard(id),
  wake() { filming?.abort(); view.pause(false); },
  cards: () => [...$('cards').children].filter(card => !card.hidden && card.dataset.id).map(card => card.dataset.id),
  next: () => keep(send(to => to.next())), stopTurns: () => keep(send(to => to.rotate(false, state.group))),
  openGroup(group) { memory.set({ mood: '', onlyFavourites: true, group }); goTo('effects'); redraw(); },
  linkTo: word => `${connection.can.clips ? PUBLIC : location.origin + location.pathname}#${word}${pictureLink()}`,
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
    if (sheet) trail.sheet(null); else if (document.body.classList.contains('full')) full(false); else trail.up();
  });
  $('tune').onclick = () => {
    if (guest?.tune) return guest.tune();
    // A recipe has its own way of being changed: the lab.
    if (!here.effect.defaults.recipe) toggleSheet('tune'); else trail.go('mine', { open: 'lab', wish: { playing: true } });
  };
  $('edit').onclick = () => { const one = entryOf(here.id); if (one && one.kind !== 'layers' && one.kind !== 'colours') editOwn(one); else $('tune').click(); };
  $('toolBack').onclick = () => trail.up();
  $('shape').onclick = () => toggleSheet('tree');
  $('sheetClose').onclick = $('sheetBack').onclick = () => trail.sheet(null);
  pullDown($('sheetHead'), () => trail.sheet(null));
  addEventListener('resize', fitSheet);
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
  showAround();
}
/** The hint at the edge of the picture goes for good once somebody has turned the tree. */
function showAround() {
  if (memory.get('lookedAround') || !$('no3d').hidden) return;
  $('around').hidden = false;
  let from = null;
  const move = e => {
    if (!from || Math.abs(e.clientX - from) < 20) return;
    removeEventListener('pointermove', move); $('around').hidden = true; memory.set({ lookedAround: true });
  };
  $('tree').addEventListener('pointerdown', e => { from = e.clientX; });
  addEventListener('pointerup', () => { from = null; });
  addEventListener('pointermove', move);
}
/** The top of the sheet can be pulled down, as one is used to on a phone. */
function pullDown(handle, close) {
  handle.onpointerdown = e => {
    if (!covers() || e.target.closest('button')) return;
    const from = e.clientY, move = ev => { $('sheet').style.translate = `0 ${Math.max(0, ev.clientY - from)}px`; };
    const end = ev => {
      handle.removeEventListener('pointermove', move); handle.removeEventListener('pointerup', end); handle.removeEventListener('pointercancel', end);
      $('sheet').style.translate = '';
      if (ev.type === 'pointerup' && ev.clientY - from > 70) close();
    };
    handle.setPointerCapture(e.pointerId);
    handle.addEventListener('pointermove', move); handle.addEventListener('pointerup', end); handle.addEventListener('pointercancel', end);
  };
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
  await trail.go('mine', { open: 'code', wish: { received: true } });
}

// ----------------------------------------------------------------- the start
const texts = i18n.start();
if (!RECORD) all = memory.get('all');
const ending = new AbortController();
connection = await connect(RECORD ? {} : { tree: memory.get('tree'), all, signal: ending.signal });
way = openWay(connection, ending);
if (RECORD) (await import('./record.js')).record(view, connection);
else {
  onlyHere = memory.get('onlyHere');
  // The lights first; the cards and the texts may take a moment longer.
  connection.watch(follow);
  openLink(0);
  await texts;
  await i18n.need('tree');
  screen = takeOverFirst(screen, n => t('tree.sample_n', { n }));
  $('project').hidden = false; $('intro').hidden = connection.can.clips;
  for (const one of Object.keys(i18n.LANGUAGES)) $('languages').append(Object.assign(document.createElement('button'), { type: 'button', lang: one, textContent: one.toUpperCase(), title: i18n.LANGUAGES[one] }));
  lights = createLights($('lights'), { t, act: {
    lights(now) {
      if (now.brightness) view.dim(now.brightness / 100); else view.pause(false);
      keep(send(to => to.lights(now)));
    },
    follow() { view.pause(false); keep(send(to => to.timetable({ follow: true }))); },
  } });
  cards = createCards($('cards'), { act: { play: id => (hinted && sheet?.key !== `tune:${id}` ? edit(id) : chooseCard(id)), star: (id, on) => keep(send(to => to.favourite(id, on))), edit }, clipOf, t });
  playing = openPlaying(forPast, t);
  playing.note();
  write(); wire();
  // So that they open at once, also when the Wi-Fi is gone by then.
  await Promise.all(panels.all(connection.can).map(id => panels.load(id, i18n.need)));
  if (codeIn(location.hash)) await openCode(); else if (trail.now.place !== 'effects') await trail.again();
  document.body.classList.add('ready');
}
