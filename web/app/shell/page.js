/* What the panels get of the page, in groups. The table is in
 * docs/contracts/page.md, Panel: a member more here is a line more there.
 */
import { NEW } from '../../shared/recipes.js';
import { same } from '../../shared/settings.js';
import { announcer } from '../announcer.js';
import { t } from '../i18n.js';
import { scroller } from '../layout.js';
import { openMine } from '../mine.js';
import { isSheet, placeOf } from '../panels.js';

/** What plays. */
function showGroup({ news, current }) {
  const watchers = announcer();
  news.listen((what, { show, why } = {}) => {
    if (what === 'plays' || what === 'saved') watchers.tell(show, why);
  });
  const { play, change, become } = current;
  return { now: () => current.now, play, change, become, watch: watchers.listen };
}

/** One's own effects, however they were made (mine.js). */
function ownGroup({ realTree, current, editing, sheet }) {
  const changes = openMine({
    connection: () => realTree.connection,
    state: () => realTree.state,
    current: () => current.now,
    play: current.play,
    t,
  });
  return {
    ...changes,
    /** A draft has no show of its own: it goes by its layers. */
    isPlaying({ kind, id, key, recipe }) {
      const { now } = current;
      if (kind === 'code' || now.id !== id) return false;
      return !key || same(now.params.recipe?.layers, recipe.layers);
    },
    play({ id, key, recipe }) {
      return key ? current.play(NEW, { recipe: { ...recipe, id: NEW } }) : current.choose(id);
    },
    edit: editing.own,
    drawList: sheet.keepThrough,
    isTuning: () => !!sheet.open?.at,
  };
}

/** The tree in the picture. */
function pictureGroup({ picture, does }) {
  const { layout, ownLayout, putOwnUp, watch, tryLook } = picture;
  return {
    shown: () => picture.screen,
    show: changes => does.showTree(changes),
    layout,
    ownLayout,
    putOwnUp,
    watch,
    look: picture.lookNow,
    tryLook,
    sample: picture.sampleNow,
  };
}

/** Ways to other parts of the page. */
function goingGroup({ trail, side, does }) {
  return {
    open(id, wish) {
      if (isSheet(id)) trail.sheet(id);
      else trail.go(placeOf(id), { open: id, wish });
    },
    up: trail.up,
    inside(up, name, title) {
      trail.inside(() => {
        side.heading();
        up();
      });
      side.heading(name, title);
    },
    toTop: () => {
      scroller().scrollTop = 0;
    },
    toColours: does.hint,
    toTree: id => does.lookAt(id, false),
    toSample(one) {
      does.showTree(one);
      trail.go('settings', { open: null, sheet: 'tree' });
    },
    toNewTree: sample => trail.go('settings', { open: null, sheet: null, wish: { sample } }),
  };
}

/** The screen, for tools that draw something of their own on it (borrowing.js). `codeOnTree` keeps
 * what the effect editor says about the real tree. */
function screenGroup({ borrowing, codeOnTree }) {
  return {
    borrow: borrowing.borrow,
    giveBack: () => borrowing.borrow(null),
    isLentTo: guest => borrowing.guest === guest,
    codeOnTree,
  };
}

/** `parts` are those of surroundings.js, and `does` what they do together: showTree(changes), lookAt(id, all),
 * speak(language), redraw() and hint(). `codeOnTree(ask)`: see screenGroup. */
export function openPage(parts) {
  const { realTree, sharing, links, does } = parts;
  return {
    show: showGroup(parts),
    own: ownGroup(parts),
    picture: pictureGroup(parts),
    going: goingGroup(parts),
    screen: screenGroup(parts),
    state: () => realTree.state,
    listen: realTree.listen,
    share: sharing.offer,
    linkWith: links.carrying,
    speak: does.speak,
    redraw: does.redraw,
  };
}
