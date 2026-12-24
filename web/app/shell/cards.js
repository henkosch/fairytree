/* The effects as cards (card.js). Profiles stand after the effect they come from,
 * own recipes come first.
 */
import { createCard } from './card.js';

/** So many cards come before the tile: on a phone the first two rows, so all that is seen at first stays in its place. */
const BEFORE_TILE = 4;
const PLAYS_FROM = 0.35; // so much of a video has to be in sight before it runs
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/** Whether the card of one may stay for the other: the texts and the picture are the same. */
function isAlike(a, b) {
  const partsOf = show => JSON.stringify([show.name, show.flashes, show.params, show.titles, show.stories]);
  return a.effect === b.effect && partsOf(a) === partsOf(b);
}

/** `act.play(id)`, `act.star(id, on)` and `act.edit(id)` say what a tap does; `clipOf(id)` is
 * { video, still }, their addresses, or null: then the card's picture is drawn. `tile` is in the box, too: it leads to
 * the lights that follow music, and stands among the cards as long as all of them are shown. */
export function createCards(box, { act, clipOf, tile }) {
  const cards = new Map(); // id -> its card; made once, then only shown, hidden and marked
  let state = { shows: [], mood: '', only: null, flashing: true, favourites: [], here: null, tree: null };

  // Only the videos on screen are loaded and played, so a phone does not play
  // fifty at once next to the 3D tree. What the tree covers is not on screen:
  // on a phone the cards scroll away under it.
  let sight = { observe() {}, unobserve() {}, disconnect() {} };
  function watch(covered) {
    sight.disconnect();
    const rootMargin = `-${covered}px 0px 0px 0px`;
    sight = new IntersectionObserver(playWhatIsSeen, { root: document, threshold: [0, PLAYS_FROM], rootMargin });
    for (const { shot } of cards.values()) sight.observe(shot);
  }
  function playWhatIsSeen(entries) {
    for (const { target, isIntersecting: isInSight, intersectionRatio } of entries) {
      const card = cards.get(target.closest('.card').dataset.id);
      if (card?.shot !== target) continue; // removed a moment ago
      card.seen({ isInSight, mayPlay: intersectionRatio >= PLAYS_FROM && !calm.matches });
    }
  }
  function lookAgain(shot) {
    sight.unobserve(shot);
    sight.observe(shot);
  }
  calm.addEventListener('change', () => {
    for (const { shot } of cards.values()) lookAgain(shot);
  });

  // What is opened under a card stands after the last one of its row, whatever changes around it.
  let under = null; // { id, element }
  function after(element) {
    const next = element ? element.nextSibling : box.firstChild;
    return next && next === under?.element ? next.nextSibling : next;
  }
  function putUnder() {
    if (!under) return;
    const { id, element } = under;
    const own = cards.get(id)?.element;
    if (!own || own.hidden) return;
    let last = own;
    for (let next = after(own); next && next.offsetTop === own.offsetTop; next = after(next)) {
      if (!next.hidden) last = next;
    }
    if (last.nextSibling !== element) last.after(element);
    const card = own.getBoundingClientRect();
    const middle = card.left + card.width / 2 - element.getBoundingClientRect().left;
    element.style.setProperty('--at', `${Math.round(middle)}px`);
  }
  new ResizeObserver(putUnder).observe(box);

  function drop(id) {
    const card = cards.get(id);
    sight.unobserve(card.shot);
    card.remove();
    cards.delete(id);
  }
  function add(show) {
    const card = createCard(show, { act, again: lookAgain });
    cards.set(show.id, card);
    card.write();
  }
  function putTile(shows) {
    const next = cards.get(shows[BEFORE_TILE]?.id)?.element;
    if (next && after(tile) !== next) next.before(tile);
  }
  /** Own shows come, go and change; the other cards stay as they are. */
  function sync(shows) {
    const wanted = new Map(shows.map(show => [show.id, show]));
    for (const [id, { show }] of [...cards]) if (!wanted.has(id) || !isAlike(wanted.get(id), show)) drop(id);
    let before = null;
    for (const show of shows) {
      if (!cards.has(show.id)) add(show);
      const { element, shot } = cards.get(show.id);
      const next = after(before);
      const place = next === tile ? after(tile) : next;
      if (element !== place) {
        box.insertBefore(element, place);
        lookAgain(shot); // a video that is moved stands still
      }
      before = element;
    }
    putTile(shows);
  }
  function isWanted({ id, effect, flashes }) {
    if (state.mood && effect.mood !== state.mood) return false;
    if (state.only && !state.only.includes(id)) return false;
    return state.flashing || !flashes;
  }
  /** Draws what has changed. Returns how many cards are shown. */
  function draw(changes = {}) {
    state = { ...state, ...changes };
    if (changes.shows) sync(changes.shows);
    let count = 0;
    for (const [id, card] of cards) {
      card.setClip(clipOf(id));
      card.element.hidden = !isWanted(card.show);
      if (!card.element.hidden) count++;
      card.mark({
        isFavourite: state.favourites.includes(id),
        isHere: id === state.here,
        isOnTree: id === state.tree,
      });
    }
    tile.hidden = !!(state.mood || state.only);
    putUnder();
    return count;
  }
  return {
    draw,
    /** Writes the texts, again after another language was chosen. */
    write() {
      for (const card of cards.values()) card.write();
      draw();
    },
    /** Which cards can be seen; `covered` is how many pixels of the window lie under the tree. */
    watch,
    /** The ids of the shows whose cards can be seen, in their order. */
    shown: () => [...box.children].filter(card => !card.hidden && card.dataset.id).map(card => card.dataset.id),
    /** The card of a show, if it is in sight among the others now. */
    find(id) {
      const element = cards.get(id)?.element;
      return element && !element.hidden ? element : null;
    },
    /** Puts an element under the row of a card; null takes nothing away, it only lets go of it. */
    open(id, element) {
      under = id === null ? null : { id, element };
      putUnder();
    },
  };
}
