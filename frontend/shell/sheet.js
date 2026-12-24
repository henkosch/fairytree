/* The sheet: what changes the picture lies on the picture, and leaves what is
 * beside the tree as it is. On a phone it comes from below. It holds the choice
 * of the tree ('tree'), or the colours of what plays ('tune'). Colours that were
 * asked for at a card open under that card: 'tune:ID'.
 *
 * Which sheet is open is known by the navigation; here it is put on the screen.
 */
import { same, settings } from '../../effects/engine/catalogue/settings.js';
import { byId } from '../ui/dom.js';
import { need, t } from '../ui/i18n.js';
import { isSmall, scroller } from '../ui/layout.js';
import { load } from '../panels/index.js';

const NEAR = 12; // pixels between the sheet and the edge of the window
const CARD_IN_SIGHT = 0.35; // so much of the window at most is left for the card that the sheet belongs to
const PULLED_AWAY = 70; // pixels by which it has to be pulled down

/** The element that has the focus, also inside of the text of the editor. */
const deepest = one => (one?.shadowRoot?.activeElement ? deepest(one.shadowRoot.activeElement) : one);
/** 'tune:ID' as ['tune', 'ID']. */
const partsOf = key => key?.split(':') ?? [];

/** `side` says where the card of a show stands. `openPanel(module, box)` opens what is in the sheet; it returns
 * what closes it. `letWaitersDraw()`: lists that did not draw themselves anew while it was open may do so. */
export function openSheet({ navigation, side, current, openPanel, letWaitersDraw }) {
  const element = byId('sheet');
  // What is in it: { key, id, at, close, from, scroll }. `at` is the show under whose card it stands, if any,
  // `from` had the focus before, and `scroll` is as bring() returns it.
  let shown = null;
  let isMoving = false; // from one card to another, while that show is chosen

  /** On a phone it covers what is under the tree; on a wide screen it takes a part of the picture. */
  const covers = () => isSmall() && !shown?.at;
  const coverRest = isCovered => {
    byId('side').inert = byId('places').inert = isCovered;
  };
  /** The button on the picture that opens it, or on a phone the one for the menu that it is in. */
  function buttonOf(id) {
    const button = byId(id === 'tree' ? 'shape' : 'tune');
    return button.offsetParent ? button : byId('more');
  }
  /** The show under whose card it is to stand, if there is one in sight and room for it. */
  function cardFor(key) {
    const [, id] = partsOf(key);
    return id && !isSmall() && side.spotOf(id) ? id : null;
  }

  /** Back to its place on the picture. */
  function goHome() {
    side.closeSpot();
    if (element.parentNode !== byId('stage')) byId('sheetBack').after(element);
    element.classList.remove('under');
  }
  function goUnder(id) {
    element.classList.add('under');
    side.openSpot(id, element);
  }
  /** Scrolls so that it is in sight, together with a good part of its card. Returns { from, to }. */
  function bring(id) {
    const box = scroller();
    const from = box.scrollTop;
    const edge = box.getBoundingClientRect();
    const own = element.getBoundingClientRect();
    const card = side.spotOf(id).getBoundingClientRect();
    const cardStays = Math.min(card.height, edge.height * CARD_IN_SIGHT);
    const down = Math.min(own.bottom - edge.bottom + NEAR, own.top - edge.top - cardStays);
    if (down > 0) box.scrollTop += down;
    return { from, to: box.scrollTop };
  }
  /** What was open is gone: back to where its card was pressed, unless somebody went on from there. */
  function scrollBack(was) {
    if (!was?.scroll) return;
    const { from, to } = was.scroll;
    if (Math.abs(scroller().scrollTop - to) < 2) scroller().scrollTop = from;
  }
  /** To where it was before the sheet opened, or to the button for it. */
  function giveFocusBack(was) {
    const { from } = was ?? {};
    const isThere = from?.isConnected && !from.disabled && from.offsetParent;
    (isThere ? from : buttonOf(was?.id)).focus({ preventScroll: true });
  }

  /** Puts the sheet with that key on the screen; null takes it away. */
  async function show(key) {
    const [id] = partsOf(key);
    const at = cardFor(key);
    const focused = document.activeElement;
    const was = shown;
    const from = was?.from ?? (focused === document.body ? buttonOf(id) : deepest(focused));
    // Whoever is somewhere else already stays there.
    const isInSheet = [document.body, byId('sheetBack')].includes(focused) || element.contains(focused);
    shown = null;
    was?.close?.();
    byId('sheetBox').replaceChildren();
    goHome();
    element.hidden = !id;
    byId('sheetBack').hidden = !id || !!at;
    document.body.classList.toggle('sheeted', !!id && !at);
    if (id) await fill({ key, id, at, from });
    else {
      scrollBack(was);
      coverRest(false);
      if (isInSheet) giveFocusBack(was);
      letWaitersDraw();
    }
    await fit();
    byId('shape').setAttribute('aria-expanded', key === 'tree');
    byId('tune').setAttribute('aria-expanded', key === 'tune');
  }
  async function fill({ key, id, at, from }) {
    const module = await load(id, need);
    const box = document.createElement('div');
    byId('sheetTitle').textContent = t(module.title);
    element.dataset.of = id;
    if (at) goUnder(at);
    byId('sheetBox').replaceChildren(box);
    byId('sheetBox').scrollTop = 0;
    shown = { key, id, at, from, scroll: null, close: openPanel(module, box) };
    if (at) shown.scroll = bring(at);
    byId('sheetTitle').focus({ preventScroll: true });
  }
  /** After the window was turned or got another size it may have to stand somewhere else. What it covers takes
   * no taps and no focus. */
  function fit() {
    const { sheet: key } = navigation.now;
    const hasCard = !!partsOf(key)[1];
    if (shown && hasCard && !!shown.at !== !!cardFor(key)) return show(key);
    coverRest(!!shown && covers());
  }

  /** The top of it can be pulled down, as one is used to on a phone. */
  function pull(event) {
    const handle = event.currentTarget;
    if (!covers() || event.target.closest('button')) return;
    const from = event.clientY;
    const move = now => {
      element.style.translate = `0 ${Math.max(0, now.clientY - from)}px`;
    };
    const end = now => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
      element.style.translate = '';
      if (now.type === 'pointerup' && now.clientY - from > PULLED_AWAY) navigation.sheet(null);
    };
    handle.setPointerCapture(event.pointerId);
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  }

  /** Something else plays, so these are not its colours any more. */
  function closeColours(now, before, why) {
    // On the picture they are those of whatever is chosen here; but this was chosen elsewhere.
    if (shown?.key === 'tune' && why === 'followed' && now.id !== before.id) navigation.sheet(null);
    if (!shown?.at || shown.at === now.id || isMoving) return;
    // Only the same under another name: it was just saved, and has a card of its own.
    const isSaved = before.effect === now.effect && same(settings(before), settings(now));
    navigation.sheet(isSaved ? `tune:${now.id}` : null);
  }
  byId('sheetClose').onclick = byId('sheetBack').onclick = () => navigation.sheet(null);
  byId('sheetHead').onpointerdown = pull;
  addEventListener('resize', fit);

  return {
    /** What is in it: { key, id, at }, or null. */
    get shown() {
      return shown;
    },
    /** The news of the current show. */
    hear(what, { show: now, before, why } = {}) {
      if (what === 'plays') closeColours(now, before, why);
      if (what === 'saved' && shown?.at) navigation.sheet(`tune:${now.id}`);
    },
    show,
    covers,
    toggle: id => navigation.sheet(navigation.now.sheet === id ? null : id),
    /** Plays a show and opens its colours under its card. What is made of layers has them in the layers. */
    async tuneAt(id) {
      isMoving = true;
      try {
        if (await current.choose(id)) navigation.sheet(current.show.effect.defaults.recipe ? null : `tune:${id}`);
      } finally {
        isMoving = false;
      }
    },
    /** Its card is about to go: it is put aside, and there is nowhere to scroll back to. */
    letGo() {
      if (!shown?.at) return;
      shown.scroll = null;
      goHome();
    },
    /** Draws a list anew in which it may stand under a row: it is put away and back. */
    keepThrough(draw) {
      const at = shown?.at;
      if (at) goHome();
      draw();
      if (!at) return;
      if (side.spotOf(at)) goUnder(at);
      else navigation.sheet(null);
    },
  };
}
