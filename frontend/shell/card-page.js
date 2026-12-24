/* The page of the cards: the notes on top of it, the buttons that choose which
 * cards are shown, and the cards.
 */
import { find, shows } from '../../effects/engine/catalogue/catalogue.js';
import { FAVOURITES } from '../../effects/engine/catalogue/book.js';
import { byId, el, icon, label } from '../ui/dom.js';
import { t } from '../ui/i18n.js';
import { isSmall, sideScrolls } from '../ui/layout.js';
import { groupName, titleOf } from '../ui/names.js';
import { memory } from '../data/storage.js';
import { drawBrokenEffects } from './broken-effects.js';
import { storyOf } from './card.js';
import { SOUND_WORDS, search } from './search.js';
import { shownOn } from './title.js';
import { insideOf } from './navigation.js';

const MOODS = ['calm', 'party', 'night', 'sound'];

/** `keep(promise)` says so if something could not be kept; `redraw()` draws the page anew. */
export function openCardPage({ navigation, cards, realTree, current, keep, redraw }) {
  // Somebody came to give an effect other colours: a line above the cards says how, and a tap on one opens them.
  let isHinting = false;
  let sought = null; // what somebody looks for among all effects, instead of filtering them; null: nothing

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
  /** The field for the search is there instead of the filters. */
  function drawSearch() {
    const isOpen = sought !== null;
    byId('search').hidden = !isOpen;
    byId('filter').hidden = byId('favourites').hidden = isOpen;
    if (isOpen) byId('favouritesBox').hidden = byId('followMusic').hidden = true;
    byId('searchText').placeholder = t('ui.find_what');
    document.body.classList.toggle('searching', isOpen);
  }
  function openSearch() {
    sought = byId('searchText').value = '';
    redraw();
    byId('searchText').focus({ preventScroll: true });
    // On a phone the keyboard covers the lower half, so the field goes up to the bar: what is found is seen above the keyboard.
    if (isSmall() && !sideScrolls()) byId('search').scrollIntoView();
  }
  function closeSearch() {
    sought = null;
    redraw();
    byId('find').focus({ preventScroll: true });
  }
  const press = (button, isOn) => button.setAttribute('aria-pressed', isOn);

  function drawFilter() {
    for (const button of byId('moods').children) press(button, !onlyFavourites() && button.dataset.mood === mood());
    byId('favourites').setAttribute('aria-expanded', onlyFavourites());
    byId('favouritesBox').hidden = !onlyFavourites() || !group();
    byId('followMusic').hidden = mood() !== 'sound';
    if (!group()) return;
    drawGroups(realTree.state.groups);
    label(byId('editGroup'), t('ui.edit_it', { name: groupName(group()) }));
  }
  /** One that is not there yet. */
  function newGroupButton() {
    const button = el('button', { type: 'button', className: 'new' }, icon('plus'));
    label(button, t('groups.new'));
    return button;
  }
  function drawGroups(groups) {
    const names = groups.map(one => [one.id, groupName(one)]);
    const box = byId('groups');
    const drawnOf = JSON.stringify([names, t('groups.new')]);
    if (box.dataset.names !== drawnOf) {
      box.dataset.names = drawnOf;
      const buttons = names.map(([value, textContent]) => el('button', { type: 'button', textContent, value }));
      box.replaceChildren(...buttons, newGroupButton());
    }
    for (const button of box.children) if (button.value) press(button, button.value === group().id);
  }
  /** The switch that lets the effects of the group take turns, and a word on it while it is not in sight. */
  function drawTurns() {
    const chosen = group();
    const { state } = realTree;
    // Trees that take turns would not stay in step.
    byId('rotate').hidden = byId('turnsNote').hidden = !chosen?.shows.length || realTree.all;
    byId('turnsSay').hidden = !chosen || onlyFavourites() || realTree.all;
    if (!chosen) return;
    byId('turnsSay').textContent = t(state.rotate ? 'ui.turning' : 'ui.not_turning');
    byId('turnsSay').classList.toggle('on', !!state.rotate);
    const isOn = !!state.rotate && chosen.id === state.group;
    const isTooSmall = chosen.shows.filter(id => find(id)).length < 2;
    byId('rotate').setAttribute('aria-checked', isOn);
    byId('rotate').disabled = isTooSmall && !isOn;
    byId('turnsNote').textContent = t(isTooSmall && !isOn ? 'ui.turns_few' : 'ui.turns_every');
  }
  /** What is to be shown, in its order: { shows, mood, only } for the cards (cards.js). */
  function choice() {
    const all = shows();
    if (sought === null) return { shows: all, mood: mood(), only: onlyFavourites() ? (group()?.shows ?? null) : null };
    const found = search(
      sought,
      all.map(show => ({
        id: show.id,
        title: titleOf(show.id),
        story: storyOf(show),
        more: show.effect.sound ? `${SOUND_WORDS} ${t('ui.to_sound')}` : '',
      })),
    );
    const inFront = found.map(id => find(id));
    return { shows: [...inFront, ...all.filter(({ id }) => !found.includes(id))], mood: '', only: found };
  }
  function drawCards() {
    const { favourites = [] } = realTree.state ?? {};
    const wanted = choice();
    const count = cards.draw({
      ...wanted,
      flashing: !realTree.mustNotFlash(),
      favourites,
      here: current.show.id,
      tree: shownOn(realTree),
    });
    byId('none').hidden = count > 0;
    byId('searchClear').hidden = sought === null || count > 0;
    byId('searchSays').textContent = sought ? t('ui.found', { n: count }) : '';
    if (count) return;
    if (sought !== null) {
      // What was found, but is not shown, flashes.
      byId('none').textContent = wanted.only.length ? t('ui.no_flashing') : t('ui.found_none', { text: sought });
      return;
    }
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
  byId('favourites').onclick = () => {
    // Its line says that a group takes turns: that one is there then, with its switch on.
    const { rotate, group: inTurn } = realTree.state ?? {};
    const isOpening = !onlyFavourites();
    choose({ mood: '', onlyFavourites: isOpening, ...(isOpening && rotate && { group: inTurn }) });
  };
  byId('followMusic').onclick = () => navigation.go('effects', { open: 'music' });
  byId('groups').onclick = onButton(button => {
    if (button.value) choose({ group: button.value });
    else navigation.go('effects', { open: 'groups', wish: { new: true } });
  });
  byId('editGroup').onclick = () => navigation.go('effects', { open: insideOf('groups'), wish: { group: group().id } });
  byId('rotate').onclick = () => {
    const on = byId('rotate').getAttribute('aria-checked') !== 'true';
    const { id } = group();
    keep(realTree.send(to => to.rotate(on, id)));
  };
  byId('find').onclick = openSearch;
  byId('searchClose').onclick = closeSearch;
  byId('searchText').oninput = () => {
    sought = byId('searchText').value.trim();
    redraw();
  };
  byId('searchText').onkeydown = event => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    closeSearch();
  };
  /** Enter puts the keyboard of a phone away: everything is found already. */
  byId('search').onsubmit = event => {
    event.preventDefault();
    if (isSmall()) byId('searchText').blur();
  };
  byId('searchClear').onclick = () => {
    sought = byId('searchText').value = '';
    redraw();
    byId('searchText').focus({ preventScroll: true });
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
    openGroup(id) {
      sought = null;
      memory.set({ mood: '', onlyFavourites: true, group: id });
    },
    draw() {
      // Only a server that has no lights yet offers to set them up.
      const { connection, state } = realTree;
      const hasNoLights = connection.can.setup && state?.set_up === false;
      byId('offer').hidden = !hasNoLights || memory.get('setupLater');
      drawFilter();
      drawTurns();
      drawSearch();
      drawCards();
      byId('hint').hidden = !isHinting;
      drawBrokenEffects(state?.broken || []);
    },
  };
}
