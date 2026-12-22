/* What the panels get of the page (docs/contracts/page.md, Panel). */
import { NEW } from '../../shared/recipes.js';
import { same } from '../../shared/settings.js';
import { announcer } from '../announcer.js';
import { t } from '../i18n.js';
import { scroller } from '../layout.js';
import { openMine } from '../mine.js';
import { titleOf } from '../names.js';
import { isSheet, placeOf } from '../panels.js';

/** `does` is what the page does: showTree(changes), lookAt(id, all), speak(language), redraw() and hint(). */
export function openPage({ news, realTree, picture, current, borrowing, trail, side, sheet, editing, sharing, does }) {
  const watchers = announcer();
  news.listen((what, { show, why } = {}) => {
    if (what === 'plays' || what === 'saved') watchers.tell(show, why);
  });
  const mine = openMine({
    connection: () => realTree.connection, state: () => realTree.state,
    current: () => current.now, play: current.play, t,
  });
  /** Whether one of one's own (mine.js) plays now. A draft has no show of its own: it goes by its layers. */
  function isPlaying({ kind, id, key, recipe }) {
    const { now } = current;
    if (kind === 'code' || now.id !== id) return false;
    return !key || same(now.params.recipe?.layers, recipe.layers);
  }
  function playOwn({ id, key, recipe }) {
    return key ? current.play(NEW, { recipe: { ...recipe, id: NEW } }) : current.choose(id);
  }
  return {
    current: () => current.now,
    title: titleOf,
    play: current.play,
    change: current.change,
    become: current.become,
    watch: watchers.listen,
    plays: isPlaying,
    playOwn,
    mine,
    edit: editing.own,

    leave: trail.up,
    up: trail.up,
    open(id, wish) {
      if (isSheet(id)) trail.sheet(id);
      else trail.go(placeOf(id), { open: id, wish });
    },
    inside(up, name, title) {
      trail.inside(() => {
        side.heading();
        up();
      });
      side.heading(name, title);
    },
    top: () => { scroller().scrollTop = 0; },
    hint: does.hint,
    speak: does.speak,
    look: id => does.lookAt(id, false),
    redrawn: sheet.keepThrough,
    tuning: () => !!sheet.open?.at,
    share: sharing.offer,

    borrow: borrowing.borrow,
    borrowing: () => borrowing.guest,
    hasScreen: one => borrowing.guest === one,
    codeOnTree: () => null,

    state: () => realTree.state,
    listen: realTree.listen,
    refresh: does.redraw,

    ownTree: picture.putOwnUp,
    layout: picture.layout,
    myLayout: picture.ownLayout,
    onTree: picture.watch,
    shown3d: () => picture.screen,
    show3d: changes => does.showTree(changes),
    pictureLink: picture.link,
    lookNow: picture.lookNow,
    tryLook: picture.tryLook,
    sampleNow: picture.sampleNow,
    showSample(one) {
      does.showTree(one);
      trail.go('settings', { open: null, sheet: 'tree' });
    },
    newTree: sample => trail.go('settings', { open: null, sheet: null, wish: { sample } }),
  };
}
