/* What is said on the picture: what plays, and what the real tree does if that is
 * something else. And the buttons there, as far as they depend on what plays.
 */
import { find } from '../../effects/engine/catalogue/catalogue.js';
import { NEW } from '../../effects/engine/catalogue/recipes.js';
import { byId, label, turnInto } from '../ui/dom.js';
import { t } from '../ui/i18n.js';
import { spoken, titleOf, treeName } from '../ui/names.js';
import { nameOf } from './show.js';

const ABOUT_LIGHT_SHOW = { making: 'ui.light_show_soon', loading: 'ui.light_show_soon', playing: 'ui.light_show_plays', paused: 'ui.light_show_paused' };
/** Whether its pictures are to be seen. */
export const isOnLights = lightShow => lightShow?.phase === 'playing' || lightShow?.phase === 'paused';

/** Whether there is a real tree, and it has said how it is: on the way to another one nobody has yet. */
export const isKnown = realTree => !!realTree.state && realTree.plays();
/** What the real tree shows, as far as that is a show. */
export function shownOn(realTree) {
  if (!isKnown(realTree)) return null;
  const { live, received, light_show, show } = realTree.state;
  return live || received?.shown || isOnLights(light_show) ? null : show.id;
}

/** `codeOnTree()` says whether code written on this page is on the real tree: 'this' that is open, or that
 * 'before'. */
export function openTitle({ view, realTree, picture, current, screenOwner, sound, side, sheet, filming, codeOnTree }) {
  /** What plays, by its name. */
  const name = () => (screenOwner.guest ? screenOwner.guest.name() : nameOf(current.show));

  function elsewhere() {
    const { guest } = screenOwner;
    const { state } = realTree;
    const code = codeOnTree();
    if (code) return t(code === 'this' && guest && !guest.passing ? 'ui.tree_shows_this' : 'ui.tree_your_code');
    if (isKnown(realTree) && state.live) return t('ui.tree_tries_code');
    if (isKnown(realTree) && state.received?.shown) return t('ui.tree_plays_other', { from: state.received.from });
    if (isKnown(realTree) && state.light_show) return t(ABOUT_LIGHT_SHOW[state.light_show.phase], { name: spoken(state.light_show.name) });
    const shown = shownOn(realTree);
    if (isKnown(realTree) && (guest || shown !== current.show.id)) {
      return shown === null ? t('ui.tree_dark') : t('ui.on_tree_now', { title: titleOf(shown) });
    }
    if (isKnown(realTree) && state.microphone?.by === 'page' && !sound.microphone) return t('ui.tree_follows_music');
    return realTree.all && state?.trees ? t('ui.pictured', { name: treeName(state.trees, state.tree) }) : '';
  }
  /** Whether what plays can be changed with the pencil beside its name: it is one's own, and not being
   * changed already. */
  function canEdit() {
    const { id } = current.show;
    if (screenOwner.guest || id === null) return false;
    const isOwn = id === NEW || !!find(id)?.name;
    return isOwn && !['lab', 'code'].includes(side.tool?.id) && sheet.shown?.id !== 'tune';
  }
  function drawButtons() {
    const { guest } = screenOwner;
    const { show: now } = current;
    const isLit = now.id !== null;
    byId('where').hidden = !isKnown(realTree) || !!guest;
    byId('together').setAttribute('aria-pressed', current.isInStep());
    byId('only').setAttribute('aria-pressed', !current.isInStep());
    byId('edit').hidden = !canEdit();
    if (canEdit()) label(byId('edit'), t('ui.edit_it', { name: nameOf(now) }));
    // In the lab every layer has its colours and its speed: there is nothing more to tune.
    byId('tune').hidden = side.showsLayers() && !!now.effect.defaults.recipe;
    byId('tune').classList.toggle('changed', !guest && Object.keys(now.params).length > 0);
    byId('tune').disabled = guest ? !guest.tune : !isLit;
    byId('share').disabled = guest ? !guest.link : !isLit;
    byId('film').disabled = !guest && !isLit;
    byId('hide').disabled = filming.isRunning;
    byId('shape').disabled = !!side.tool?.module.ownTree;
    turnInto(byId('film'), filming.isRunning ? 'stop' : 'film', filming.isRunning ? 'ui.film_stop' : 'ui.film');
    turnInto(byId('pause'), view.paused ? 'play' : 'pause', view.paused ? 'ui.go_on' : 'ui.pause');
  }
  return {
    name,
    /** Where it plays, as the switch says it; '' if there is no choice. */
    where() {
      if (byId('where').hidden) return '';
      return t(current.isInStep() ? 'ui.together' : 'ui.only_here');
    },
    draw() {
      byId('now').textContent = name();
      byId('nowInBar').firstElementChild.textContent = name();
      byId('nowInBar').title = t('ui.to_top');
      byId('elsewhere').textContent = elsewhere();
      byId('another').hidden = !isKnown(realTree) || picture.isOwn();
      drawButtons();
    },
  };
}
