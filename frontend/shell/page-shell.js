/* Everything around the picture: the texts and buttons on it, the sheet, and what
 * stands beside it. Each part is a file of its own; here they get to know each
 * other. It is put up once its texts are there, a moment after the picture.
 */
import { find } from '../../effects/engine/catalogue/catalogue.js';
import { announcer } from '../data/announcer.js';
import { createCards } from './cards.js';
import { byId } from '../ui/dom.js';
import * as i18n from '../ui/i18n.js';
import { createLights } from './lights.js';
import { openBackAndForward } from './back-and-forward.js';
import { openBar } from './bar.js';
import { openButtons } from './buttons.js';
import { openCardPage } from './card-page.js';
import { openEditing } from './editing.js';
import { openFilming } from './filming.js';
import { openFullScreen } from './full-screen.js';
import { openMicrophoneSign } from './microphone-sign.js';
import { openPanelApi } from './panel-api.js';
import { openHidePicture } from './hide-picture.js';
import { openNavigationBar } from './navigation-bar.js';
import { openSharing } from './sharing.js';
import { openSheet } from './sheet.js';
import { openSidePanel } from './side-panel.js';
import { openPageUpdate } from './page-update.js';
import { openTitle } from './title.js';
import { openNavigation } from './navigation.js';
import { openTreeChooser } from './tree-chooser.js';
import { showTurnHint } from './turn-hint.js';

const { t } = i18n;

/** Where a show's video is: the built-in effects bring theirs, the server keeps those of the owner's shows. */
function clipOf(id, state) {
  if (find(id) && !find(id).name) return { video: `frontend/clips/${id}.mp4`, still: `frontend/clips/${id}.jpg` };
  const made = state?.clips?.[id];
  return made ? { video: `own-clips/${id}.mp4?${made}`, still: `own-clips/${id}.jpg?${made}` } : null;
}

/** `begun` are the parts that the page begins with (main.js), and `does` what they do together: showTree(changes,
 * keep), together(on), and follow(state), which hears the connection's news. */
export function openPageShell(begun) {
  const { view, news, realTree, picture, current, links, errorLine, treePictures, sound, does } = begun;
  const { showTree } = does;
  /** Says so if something could not be kept. */
  const keep = promise =>
    promise.then(
      () => errorLine.say(''),
      () => errorLine.say('ui.not_saved'),
    );
  const send = act => keep(realTree.send(act));

  // ------------------------------------------------------------- the parts
  // Each gets those above it. Where one needs something from further down it gets a function for it, which is
  // called only when somebody does something: by then everything is there.
  const navigation = openNavigation(putOnScreen);
  const fullScreen = openFullScreen();
  const cards = createCards(byId('cards'), {
    act: { play: pickCard, star: (id, on) => send(to => to.favourite(id, on)), edit: id => editing.show(id) },
    clipOf: id => clipOf(id, realTree.state),
  });
  const lights = createLights(byId('lights'), {
    act: { lights: switchLights, follow: followTimetable, endMoment, settled: redraw },
    t,
  });
  const bar = openBar({ lights, realTree });
  const side = openSidePanel({ realTree, cards: () => cards, openPanel, leaving: () => sheet.letGo(), arriving });
  const sheet = openSheet({ navigation, side, current, openPanel, letWaitersDraw: realTree.tell });
  const navigationBar = openNavigationBar({ navigation, realTree, sheet, fullScreen });
  const editing = openEditing({ ...begun, navigation, sheet });
  const sharing = openSharing(begun);
  const cardPage = openCardPage({ ...begun, navigation, cards, keep, redraw });
  const panelsWatch = announcer();
  /** Whether something made on this page is on the real tree, as the effect editor says: 'this' that is
   * open, or that 'before'. The editor may be closed meanwhile. */
  let askAboutCode = () => null;
  const page = openPanelApi({
    ...begun,
    navigation,
    side,
    sheet,
    editing,
    sharing,
    watchShow: panelsWatch.listen,
    codeOnTree(ask) {
      askAboutCode = ask;
    },
    does: { showTree, lookAt: (id, all) => treeChooser.lookAt(id, all), speak, redraw, hint },
  });
  const filming = openFilming({ ...begun, title: () => title.name(), redraw });
  const pictureAway = openHidePicture({ filming, covers: coverTop });
  const title = openTitle({ ...begun, side, sheet, filming, codeOnTree: () => askAboutCode() });
  const microphoneSign = openMicrophoneSign({ ...begun, navigation, side });
  const treeChooser = openTreeChooser({
    ...begun,
    navigation,
    side,
    sheet,
    navigationBar,
    filming,
    redraw,
    follow: does.follow,
  });
  const playing = openBackAndForward({
    ...begun,
    cards,
    cardPage,
    navigationBar,
    editing,
    filming,
    send,
    choose,
    redraw,
  });
  openButtons({ view, navigation, sheet, sharing, fullScreen, editing, filming, does: { ...does, speak, redraw } });

  /** Opens a panel (docs/contracts/page.md); returns what closes it. */
  function openPanel(module, box, how = { again: true }) {
    return module.open(box, { connection: realTree.connection, view, page, t, ...how });
  }

  // ------------------------------------------- what happens to the current show
  // Who hears of it, in this order; the links do before all of them (main.js). What matters is the end: the buttons
  // on the page say how all others stand, so they are drawn when those know.
  news.listen(sheet.hear);
  news.listen(tellPanels);
  news.listen(filming.hear);
  news.listen(playing.hear);
  news.listen(what => {
    if (!['chosen', 'restricted'].includes(what)) redraw();
  });
  function tellPanels(what, { show, why } = {}) {
    if (what === 'plays' || what === 'saved') panelsWatch.tell(show, why);
  }

  // --------------------------------------------------- the cards and the lights
  /** A card was pressed. While the colours of another one are open they go along. */
  function choose(id) {
    const { at } = sheet.shown ?? {};
    return at && at !== id ? sheet.tuneAt(id) : current.choose(id);
  }
  function pickCard(id) {
    if (cardPage.isHinting && sheet.shown?.key !== `tune:${id}`) editing.show(id);
    else choose(id);
  }
  /** To the cards, with a word on how one gets other colours. */
  function hint() {
    cardPage.hint(true);
    navigationBar.toCards();
  }
  function switchLights(now) {
    if (now.brightness) view.dim(now.brightness / 100);
    else view.pause(false);
    send(to => to.lights(now));
  }
  function endMoment() {
    view.pause(false);
    send(to => to.endMoment());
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
    cardPage.hint(false);
  }
  /** Puts where one is on the screen (navigation.js): only what is not there yet. */
  async function putOnScreen(now, before, { wish, again = false, anew = false } = {}) {
    const { place, open } = side.allowed(now);
    if (place !== now.place || open !== now.open) {
      navigation.go(place, { open });
      return;
    }
    if (anew || wish || place !== before.place || open !== before.open) await side.show(now, before, { wish, again });
    if (now.sheet === 'tree') pictureAway.bringBack();
    if (anew || now.sheet !== (sheet.shown?.key ?? null)) await sheet.show(now.sheet);
    navigationBar.draw();
    redraw();
    picture.refresh();
  }

  /** So many pixels at the top of the window are covered by the bar. */
  function coverTop(height) {
    cards.watch(height);
    bar.covers(height);
  }

  // ------------------------------------------------------- drawing all of it
  /** Everything on the page that says how things stand. Only what has changed is touched. */
  function redraw() {
    const { state, all } = realTree;
    if (state) lights.show(all ? { ...state, timetable: null } : state);
    treeChooser.draw();
    title.draw();
    microphoneSign.draw();
    pictureAway.followFilm();
    bar.draw(title.where(), { isOnlyHere: !current.isInStep(), tree: treeChooser.name() });
    cardPage.draw();
    // After the cards: the button forward leads to the next one of those that are shown now.
    playing.follow();
    playing.draw();
    errorLine.draw();
    // The card is not among those that are shown any more.
    const { at } = sheet.shown ?? {};
    if (at && !side.tool && !cards.find(at)) navigation.sheet(null);
    sharing.draw();
    // Whether something else has the picture now, or it stands still.
    treePictures.follow();
    sound.follow();
  }
  function write() {
    i18n.fill(document);
    for (const button of byId('languages').children) {
      button.setAttribute('aria-pressed', button.lang === i18n.current());
    }
    cards.write();
    lights.write();
    bar.write();
    navigationBar.draw();
    filming.write();
    redraw();
  }
  async function speak(language) {
    await i18n.choose(language);
    write();
    navigation.again();
  }

  openPageUpdate({
    realTree,
    /** Reading and choosing can go on after it; what somebody makes or sets up is left alone. */
    mayLeave: () =>
      !filming.isRunning &&
      !sheet.shown &&
      (!side.tool || (['mine', 'timetable', 'settings'].includes(side.tool.id) && !navigation.now.open)) &&
      !document.activeElement?.matches('input, textarea, select'),
  });
  // Another place than the cards has to be loaded first. Its button is lit already, so no cards stand there meanwhile.
  if (navigation.now.place !== 'effects' || navigation.now.open) byId('chooser').hidden = true;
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
      if (navigation.now.place !== 'effects' || navigation.now.open) await navigation.again();
    },
  };
}
