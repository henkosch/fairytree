/* Everything around the picture: the texts and buttons on it, the sheet, and what
 * stands beside it. Each part is a file of its own; here they get to know each
 * other. It is put up once its texts are there, a moment after the picture.
 */
import { find } from '../../shared/catalogue.js';
import { createCards } from '../cards.js';
import { byId, el } from '../dom.js';
import * as i18n from '../i18n.js';
import { sideScrolls } from '../layout.js';
import { createLights } from '../lights.js';
import { openBackAndForward } from './back-and-forward.js';
import { openChooser } from './chooser.js';
import { openEditing } from './editing.js';
import { openFilming } from './filming.js';
import { openFullScreen } from './full-screen.js';
import { openPage } from './page.js';
import { openPlaces } from './places.js';
import { openSharing } from './sharing.js';
import { openSheet } from './sheet.js';
import { openSide } from './side.js';
import { openTitle } from './title.js';
import { openTrail } from './trail.js';
import { openTreeChooser } from './tree-chooser.js';
import { showTurnHint } from './turn-hint.js';

const { t } = i18n;

/** Where a show's video is: the built-in effects bring theirs, the server keeps those of the owner's shows. */
function clipOf(id, state) {
  if (find(id) && !find(id).name) return { video: `clips/${id}.mp4`, still: `clips/${id}.jpg` };
  const made = state?.clips?.[id];
  return made ? { video: `own-clips/${id}.mp4?${made}`, still: `own-clips/${id}.jpg?${made}` } : null;
}

/** Gets the parts that the page begins with (main.js), and what it `does` with them: showTree(changes, keep),
 * together(on), and follow(state), which hears the connection's news. */
export function openSurroundings({ view, news, realTree, picture, current, borrowing, links, trouble, does }) {
  const { showTree } = does;
  /** Says so if something could not be kept. */
  const keep = promise =>
    promise.then(
      () => trouble.say(''),
      () => trouble.say('ui.not_saved'),
    );
  const send = act => keep(realTree.send(act));

  const trail = openTrail(putOnScreen);
  const fullScreen = openFullScreen();
  const cards = createCards(byId('cards'), {
    act: { play: pickCard, star: (id, on) => send(to => to.favourite(id, on)), edit: id => editing.show(id) },
    clipOf: id => clipOf(id, realTree.state),
    t,
  });
  const lights = createLights(byId('lights'), { act: { lights: switchLights, follow: followTimetable }, t });
  /** Opens a panel (docs/contracts/page.md); returns what closes it. */
  function openPanel(module, box, how = { again: true }) {
    return module.open(box, { connection: realTree.connection, view, page, t, ...how });
  }
  const side = openSide({ realTree, cards: () => cards, openPanel, leaving: () => sheet.letGo(), arriving });
  const sheet = openSheet({ trail, side, current, news, openPanel, letWaitersDraw: realTree.tell });
  const places = openPlaces({ trail, realTree, sheet, fullScreen });
  const editing = openEditing({ trail, sheet, current, borrowing, links });
  const sharing = openSharing({ current, borrowing, links });
  const chooser = openChooser({ cards, realTree, current, keep, redraw });
  /** Whether code written on this page is on the real tree, as the effect editor says: 'this' that is open, or
   * that 'before'. The editor may be closed meanwhile. */
  let askAboutCode = () => null;
  const page = openPage({
    news,
    realTree,
    picture,
    current,
    borrowing,
    trail,
    side,
    sheet,
    editing,
    sharing,
    links,
    does: { showTree, lookAt: (id, all) => treeChooser.lookAt(id, all), speak, redraw, hint },
    codeOnTree(ask) {
      askAboutCode = ask;
    },
  });
  const filming = openFilming({
    view,
    realTree,
    picture,
    current,
    borrowing,
    news,
    redraw,
    title: () => title.name(),
  });
  const title = openTitle({
    view,
    realTree,
    picture,
    current,
    borrowing,
    side,
    sheet,
    filming,
    codeOnTree: () => askAboutCode(),
  });
  const treeChooser = openTreeChooser({
    realTree,
    picture,
    current,
    trail,
    side,
    sheet,
    places,
    filming,
    trouble,
    redraw,
    follow: does.follow,
  });
  // It is told before the page is drawn anew, so its buttons say where they lead now.
  const playing = openBackAndForward({
    view,
    news,
    realTree,
    picture,
    current,
    borrowing,
    trouble,
    links,
    cards,
    chooser,
    places,
    editing,
    filming,
    send,
    choose,
    redraw,
  });

  // ------------------------------------------------------------- the cards
  /** A card was pressed. While the colours of another one are open they go along. */
  function choose(id) {
    const { at } = sheet.open ?? {};
    return at && at !== id ? sheet.tuneAt(id) : current.choose(id);
  }
  function pickCard(id) {
    if (chooser.isHinting && sheet.open?.key !== `tune:${id}`) editing.show(id);
    else choose(id);
  }
  /** To the cards, with a word on how one gets other colours. */
  function hint() {
    chooser.hint(true);
    trail.go('effects');
  }

  // ------------------------------------------------------------ the lights
  function switchLights(now) {
    if (now.brightness) view.dim(now.brightness / 100);
    else view.pause(false);
    send(to => to.lights(now));
  }
  function followTimetable() {
    view.pause(false);
    send(to => to.timetable({ follow: true }));
  }

  // ----------------------------------------------------- where one is
  /** Another panel is there now, or the cards if `module` is null. */
  function arriving(module) {
    if (!module) return links.forgetOld();
    // Setting up and measuring are about the real tree, so that is what they show.
    if (module.ownTree && !picture.isOwn()) showTree({ tree: null });
    chooser.hint(false);
  }
  /** Puts where one is on the screen (trail.js): only what is not there yet. */
  async function putOnScreen(now, before, { wish, again = false, anew = false } = {}) {
    const { place, open } = side.allowed(now);
    if (place !== now.place || open !== now.open) {
      trail.go(place, { open });
      return;
    }
    if (anew || wish || place !== before.place || open !== before.open) await side.show(now, before, { wish, again });
    if (anew || now.sheet !== (sheet.open?.key ?? null)) await sheet.show(now.sheet);
    places.draw();
    redraw();
    picture.refresh();
  }

  news.listen(what => {
    if (!['chosen', 'restricted'].includes(what)) redraw();
  });

  // ------------------------------------------------------- drawing all of it
  /** Everything on the page that says how things stand. Only what has changed is touched. */
  function redraw() {
    const { state, all } = realTree;
    if (state) lights.show(all ? { ...state, timetable: null } : state);
    treeChooser.draw();
    title.draw();
    chooser.draw();
    // The button forward leads to the next one of the cards that are shown now.
    playing.draw();
    trouble.draw();
    // The card is not among those that are shown any more.
    const { at } = sheet.open ?? {};
    if (at && !side.tool && !cards.find(at)) trail.sheet(null);
    sharing.draw();
  }
  function write() {
    i18n.fill(document);
    for (const button of byId('languages').children) {
      button.setAttribute('aria-pressed', button.lang === i18n.current());
    }
    cards.write();
    lights.write();
    places.draw();
    filming.write();
    redraw();
  }
  async function speak(language) {
    await i18n.choose(language);
    write();
    trail.again();
  }

  // ---------------------------------------------------------- the other buttons
  for (const [id, name] of Object.entries(i18n.LANGUAGES)) {
    byId('languages').append(el('button', { type: 'button', lang: id, textContent: id.toUpperCase(), title: name }));
  }
  byId('languages').onclick = event => {
    const button = event.target.closest('button');
    if (button) speak(button.lang);
  };
  byId('pause').onclick = () => {
    filming.abort();
    view.pause(!view.paused);
    redraw();
  };
  byId('tune').onclick = editing.tuneCurrent;
  byId('edit').onclick = editing.current;
  byId('shape').onclick = () => sheet.toggle('tree');
  byId('together').onclick = () => does.together(true);
  byId('only').onclick = () => does.together(false);
  byId('mine').onclick = () => showTree({ tree: null });
  byId('offerYes').onclick = () => page.going.open('setup');
  byId('toolBack').onclick = trail.up;
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (sheet.open) trail.sheet(null);
    else if (fullScreen.isOn()) fullScreen.end();
    else trail.up();
  });
  // On a phone the tree covers the cards that scroll away under it.
  new ResizeObserver(() => cards.watch(sideScrolls() ? 0 : byId('stage').offsetHeight)).observe(byId('stage'));
  showTurnHint();
  playing.note();
  write();

  return {
    redraw,
    lookAt: treeChooser.lookAt,
    openCode: editing.linkedCode,
    /** Whether somebody has just moved the brightness: what the server says is older. */
    holdsBrightness: lights.held,
    isFilming: () => filming.isRunning,
    /** Whether a tool shows something of its own on the page's own tree. */
    isTreeBusy: () => ['setup', 'scan'].includes(side.tool?.id),
    /** Opens what was open when the page was loaded. */
    async goOn() {
      if (trail.now.place !== 'effects') await trail.again();
    },
  };
}
