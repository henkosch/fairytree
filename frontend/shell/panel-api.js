/* What the panels get of the page, in groups. The table is in
 * docs/contracts/page.md, Panel: a member more here is a line more there.
 */
import { NEW } from '../../effects/engine/catalogue/recipes.js';
import { same } from '../../effects/engine/catalogue/settings.js';
import { t } from '../ui/i18n.js';
import { scroller } from '../ui/layout.js';
import { openOwnEffects } from '../own/effects.js';
import { isSheet, placeOf, retitled } from '../panels/index.js';

/** What plays. */
function showGroup({ current, watchShow }) {
  const { play, change, become } = current;
  return { now: () => current.show, play, change, become, watch: watchShow };
}

/** One's own effects, however they were made (own/effects.js). */
function ownGroup({ realTree, current, editing, sheet }) {
  const changes = openOwnEffects({
    connection: () => realTree.connection,
    state: () => realTree.state,
    current: () => current.show,
    play: current.play,
    retitled,
    t,
  });
  return {
    ...changes,
    /** A draft has no show of its own: it goes by its layers. */
    isPlaying({ kind, id, key, recipe }) {
      const { show: now } = current;
      if (kind === 'code' || now.id !== id) return false;
      return !key || same(now.params.recipe?.layers, recipe.layers);
    },
    play({ id, key, recipe }) {
      return key ? current.play(NEW, { recipe: { ...recipe, id: NEW } }) : current.choose(id);
    },
    edit: editing.own,
    drawList: sheet.keepThrough,
    isTuning: () => !!sheet.shown?.at,
  };
}

/** The tree in the picture. */
function pictureGroup({ picture, does }) {
  const { layout, ownLayout, putOwnUp, watch, tryLook } = picture;
  return {
    shown: () => picture.choice,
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
function goingGroup({ navigation, side, does }) {
  return {
    open(id, wish) {
      if (isSheet(id)) navigation.sheet(id);
      else navigation.go(placeOf(id), { open: id, wish });
    },
    up: navigation.up,
    inside(up, name, title) {
      navigation.inside(() => {
        side.heading();
        up();
      });
      side.heading(name, title);
      side.focusTitle(); // what was pressed to get here is gone
    },
    toTop: () => {
      scroller().scrollTop = 0;
    },
    toColours: does.hint,
    toTree: id => does.lookAt(id, false),
    toSample(one) {
      does.showTree(one);
      navigation.go('settings', { open: null, sheet: 'tree' });
    },
    toNewTree: sample => navigation.go('settings', { open: null, sheet: null, wish: { sample } }),
  };
}

/** The screen, for tools that draw something of their own on it (screen-owner.js). `codeOnTree` keeps
 * what a tool says about its pictures on the real tree. */
function screenGroup({ screenOwner, codeOnTree }) {
  return {
    borrow: screenOwner.borrow,
    giveBack: () => screenOwner.borrow(null),
    isLentTo: guest => screenOwner.guest === guest,
    codeOnTree,
  };
}

/** What effects that move to sound follow (sound.js), for the microphone of this page. */
function soundGroup({ sound }) {
  const { listenWith, hear, isForTree, send } = sound;
  return { listenWith, hear, isForTree, send, isListening: () => !!sound.microphone };
}

/** `parts` are those of page-shell.js, and `does` what they do together: showTree(changes),
 * lookAt(id, all), speak(language), redraw() and hint(). `watchShow(tell)` is page.show.watch, and for `codeOnTree(ask)` see
 * screenGroup. */
export function openPanelApi(parts) {
  const { realTree, sharing, links, does } = parts;
  return {
    show: showGroup(parts),
    own: ownGroup(parts),
    picture: pictureGroup(parts),
    going: goingGroup(parts),
    screen: screenGroup(parts),
    sound: soundGroup(parts),
    state: () => realTree.state,
    listen: realTree.listen,
    share: sharing.offer,
    linkWith: links.carrying,
    speak: does.speak,
    redraw: does.redraw,
  };
}
