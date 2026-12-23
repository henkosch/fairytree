/* The page of the cards: the notes on top of it, the buttons that choose which
 * cards are shown, and the cards.
 */
import { find, shows } from '../../shared/catalogue.js';
import { FAVOURITES } from '../../shared/book.js';
import { byId, el } from '../ui/dom.js';
import { t } from '../ui/i18n.js';
import { groupName } from '../ui/names.js';
import { memory } from '../data/storage.js';
import { drawBroken } from './broken.js';
import { shownOn } from './title.js';

const MOODS = ['calm', 'party', 'night'];

/** `keep(promise)` says so if something could not be kept; `redraw()` draws the page anew. */
export function openChooser({ cards, realTree, current, keep, redraw }) {
  // Somebody came to give an effect other colours: a line above the cards says how, and a tap on one opens them.
  let isHinting = false;

  /** The favourites are one of the choices, and not a filter on top of the moods. */
  const onlyFavourites = () => memory.get('onlyFavourites');
  /** Which mood the cards are filtered by; '' for none. */
  function mood() {
    const kept = memory.get('mood');
    return !onlyFavourites() && MOODS.includes(kept) ? kept : '';
  }
  /** The group whose cards are shown when only favourites are. */
  function group() {
    const { groups = [] } = realTree.state ?? {};
    return groups.find(one => one.id === memory.get('group')) || groups[0];
  }
  const press = (button, isOn) => button.setAttribute('aria-pressed', isOn);

  function drawFilter() {
    for (const button of byId('moods').children) press(button, !onlyFavourites() && button.dataset.mood === mood());
    press(byId('favourites'), onlyFavourites());
    byId('groups').hidden = !onlyFavourites() || !group();
    if (group()) drawGroups(realTree.state.groups);
  }
  function drawGroups(groups) {
    const names = groups.map(one => [one.id, groupName(one)]);
    const box = byId('groups');
    if (box.dataset.names !== JSON.stringify(names)) {
      box.dataset.names = JSON.stringify(names);
      box.replaceChildren(...names.map(([value, textContent]) => el('button', { type: 'button', textContent, value })));
    }
    for (const button of box.children) press(button, button.value === group().id);
  }
  /** The switch that lets the effects of the group take turns. */
  function drawTurns() {
    const chosen = group();
    const { state } = realTree;
    // Trees that take turns would not stay in step.
    byId('turns').hidden = !onlyFavourites() || !chosen?.shows.length || realTree.all;
    if (!chosen) return;
    const isOn = !!state.rotate && chosen.id === state.group;
    const isTooSmall = chosen.shows.filter(id => find(id)).length < 2;
    byId('rotate').setAttribute('aria-checked', isOn);
    byId('rotate').disabled = isTooSmall && !isOn;
    byId('turnsNote').textContent = t(isTooSmall && !isOn ? 'ui.turns_few' : 'ui.turns_every');
  }
  function drawCards() {
    const { favourites = [] } = realTree.state ?? {};
    const chosen = onlyFavourites() ? group() : undefined;
    const count = cards.draw({
      shows: shows(),
      mood: mood(),
      only: chosen?.shows ?? null,
      flashing: !realTree.mustNotFlash(),
      favourites,
      here: current.show.id,
      tree: shownOn(realTree),
    });
    byId('none').hidden = count > 0;
    if (count) return;
    const isEmptyGroup = onlyFavourites() && group()?.id !== FAVOURITES;
    byId('none').textContent = t(isEmptyGroup ? 'ui.group_empty' : 'ui.none_yet');
  }

  function choose(changes) {
    memory.set(changes);
    redraw();
  }
  /** What a tap on one of the buttons in a row does. */
  const onButton = act => event => {
    const button = event.target.closest('button');
    if (button) act(button);
  };
  byId('moods').onclick = onButton(button => choose({ mood: button.dataset.mood, onlyFavourites: false }));
  byId('favourites').onclick = () => choose({ mood: '', onlyFavourites: true });
  byId('groups').onclick = onButton(button => choose({ group: button.value }));
  byId('rotate').onclick = () => {
    const on = byId('rotate').getAttribute('aria-checked') !== 'true';
    const { id } = group();
    keep(realTree.send(to => to.rotate(on, id)));
  };
  byId('hintClose').onclick = () => {
    isHinting = false;
    redraw();
  };
  byId('offerLater').onclick = () => choose({ setupLater: true });

  return {
    /** Whether a tap on a card is to open its colours. */
    get isHinting() {
      return isHinting;
    },
    hint(on) {
      isHinting = on;
    },
    /** Shows the cards of a group. */
    openGroup: id => memory.set({ mood: '', onlyFavourites: true, group: id }),
    draw() {
      // Only a server that has no lights yet offers to set them up.
      const { connection, state } = realTree;
      const hasNoLights = connection.can.setup && state?.set_up === false;
      byId('offer').hidden = !hasNoLights || memory.get('setupLater');
      drawFilter();
      drawTurns();
      drawCards();
      byId('hint').hidden = !isHinting;
      drawBroken(state?.broken || []);
    },
  };
}
