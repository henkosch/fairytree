/* The page: puts the tree up, then everything around it, and keeps the screen and
 * the real tree in step. The parts are in shell/; they are put together here and
 * in shell/surroundings.js.
 */
import { codeIn } from '../effects/engine/catalogue/settings.js';
import { tidyTreeChoice } from '../shared/tree-choice.js';
import { announcer } from './data/announcer.js';
import { connect } from './data/connection.js';
import { byId } from './ui/dom.js';
import * as i18n from './ui/i18n.js';
import * as panels from './panels/index.js';
import { remembered, takeOverFirst } from './own/samples.js';
import { openBorrowing } from './shell/borrowing.js';
import { openCurrentShow } from './shell/current-show.js';
import { openLinks } from './shell/links.js';
import { openPicture } from './shell/picture.js';
import { openRealTree } from './shell/real-tree.js';
import { openSound } from './shell/sound.js';
import { openSurroundings } from './shell/surroundings.js';
import { openTreePictures } from './shell/tree-pictures.js';
import { openTrouble } from './shell/trouble.js';
import { memory } from './data/storage.js';
import { createView } from './tree3d/view3d.js';

const IS_RECORDING = new URLSearchParams(location.search).has('record'); // only the bare tree (record.js)
document.body.classList.toggle('record', IS_RECORDING);

/** The tree in 3D; without one the rest of the page still works, and so does the real tree. */
function openView() {
  try {
    return createView(byId('tree'));
  } catch (e) {
    console.error('no tree in 3D:', e);
    byId('no3d').hidden = false;
    const nothing = () => {};
    return {
      play: nothing,
      setLayout: nothing,
      lightRoom: nothing,
      lookFrom: nothing,
      dim: nothing,
      pause: nothing,
      film: nothing,
      hear: nothing,
      allowFlashing: nothing,
      seconds: () => 0,
      paused: false,
      ready: async () => {},
    };
  }
}

// ---------------------------------------------------- the picture and the show
let surroundings = null; // what is around the picture, once its texts are there
const redraw = () => surroundings?.redraw();

const view = openView();
window.view3d = view; // for looking around from the console
const news = announcer(); // what the current show and whoever borrows the screen tell: see there
const realTree = openRealTree();
const treeChoice = IS_RECORDING ? tidyTreeChoice(null) : remembered(tidyTreeChoice(memory.get('screen')));
const picture = openPicture(treeChoice, { view, realTree, isBusy: () => !!surroundings?.isTreeBusy() });
view.lightRoom(IS_RECORDING ? {} : memory.get('look'));
const trouble = openTrouble({ realTree, redraw });
const borrowing = openBorrowing({ news, current: () => current });
const isStill = () => view.paused || !!surroundings?.isFilming();
const current = openCurrentShow({
  view,
  realTree,
  picture,
  news,
  isStill,
  say: trouble.say,
  borrowing: () => borrowing,
});
const treePictures = openTreePictures({ view, realTree, news, current, borrowing, isStill });
const sound = openSound({ view, realTree, current, borrowing, news, redraw });
const openCode = () => surroundings?.openCode();
const links = openLinks({ realTree, picture, current, showTree, openCode, redraw });
news.listen(links.hear); // the others: shell/surroundings.js

/** Shows another tree in the picture, or another kind of fir. `keep`: for the next visit, too. */
function showTree(changes, keep) {
  picture.show(changes, keep);
  // On another tree something else may flash.
  if (realTree.mustNotFlash()) current.stopFlashing();
  picture.announce();
  redraw();
  realTree.tell();
}
/** Whether the real tree is to show the same as the screen, or is left alone. Some of those who borrow the screen see
 * to that themselves (borrowing.js). */
function together(on) {
  const { guest } = borrowing;
  current.together(on);
  if (on && !picture.isOwn()) showTree({ tree: null });
  if (guest?.switched) guest.switched();
  // If it is there already, telling it would only end the pictures of another program that cover it.
  else if (on && (realTree.all || !current.isOnTree())) current.tellTree();
  redraw();
}
/** The connection's news. */
function follow(now) {
  // On the way to another tree: this one must not undo what is tapped for that one.
  if (realTree.going) return;
  // Its tree was removed, perhaps on another phone.
  if (now.gone) {
    surroundings?.lookAt(null, realTree.all);
    return;
  }
  const before = realTree.state;
  realTree.take(now);
  if (!surroundings?.holdsBrightness()) view.dim(now.brightness / 100);
  view.allowFlashing(!realTree.mustNotFlash());
  current.follow(now, before);
  if (before?.flashing !== false && realTree.mustNotFlash()) current.stopFlashing();
  picture.refresh();
  redraw();
  realTree.tell();
}

// ----------------------------------------------------------------- the start
/** The lights first; the cards and the texts may take a moment longer. */
async function start(texts) {
  realTree.connection.watch(follow);
  links.open(0);
  await texts;
  await i18n.need('tree');
  picture.rename(takeOverFirst(picture.choice, n => i18n.t('tree.sample_n', { n })));
  byId('project').hidden = false;
  byId('intro').hidden = realTree.connection.can.clips;
  const does = { showTree, together, follow };
  surroundings = openSurroundings({ view, news, realTree, picture, current, borrowing, links, trouble, treePictures, sound, does });
  addEventListener('hashchange', () => links.open());
  // First what was open when the page was loaded: its name stands in the menu already.
  if (codeIn(location.hash)) await surroundings.openCode();
  else await surroundings.goOn();
  // Then all others, so that they open at once, also when the Wi-Fi is gone by then. One that does not come is
  // asked for again when somebody opens it.
  await Promise.allSettled(panels.all(realTree.connection.can).map(id => panels.load(id, i18n.need)));
  document.body.classList.add('ready');
}

const texts = i18n.start();
const ending = new AbortController();
const all = !IS_RECORDING && memory.get('all');
const connection = await connect(IS_RECORDING ? {} : { tree: memory.get('tree'), all, signal: ending.signal });
realTree.begin(connection, ending, all);
if (IS_RECORDING) (await import('./tree3d/record.js')).record(view, connection);
else await start(texts);
