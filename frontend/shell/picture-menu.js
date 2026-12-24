/* The buttons for the picture that nobody needs all the time: sample trees, a video,
 * sharing, hiding the picture. Each says in words what it does. On a wide screen
 * they stand on the picture and below it; on a phone they wait in a menu behind "…".
 */
import { byId } from '../ui/dom.js';
import { createPopover } from '../ui/popover.js';
import { isSmall, watchSmall } from '../ui/layout.js';

/** `isAway()` says whether the picture is hidden: then there is nothing to have a menu on. `isFilming()`: a video
 * is being recorded. */
export function openPictureMenu({ isAway, isFilming }) {
  const menu = byId('moreMenu');
  const flap = createPopover(menu, byId('more'));
  menu.addEventListener('click', () => {
    // What was pressed is about to be hidden, and whoever uses a keyboard goes on from where the menu was opened.
    if (menu.contains(document.activeElement)) byId('more').focus({ preventScroll: true });
    flap.close();
  });

  /** Puts the buttons where they belong now. */
  function arrange() {
    flap.close();
    const [shape, film, share, hide] = ['shape', 'film', 'share', 'hide'].map(byId);
    if (isSmall() && !isAway()) {
      menu.append(shape, film, share, hide);
    } else {
      byId('pause').before(shape, film, hide);
      byId('bar').append(share);
    }
    placeFilm();
  }
  /** While a video is recorded, its button stands on the picture: stopping it must not take a tap on "…" first. */
  function placeFilm() {
    const film = byId('film');
    if (!isSmall() || isAway()) return;
    if (isFilming()) {
      byId('pause').before(film);
    } else if (film.parentElement !== menu) {
      // The focus goes with the button into the closed menu: it stays where one can see it.
      if (document.activeElement === film) byId('more').focus({ preventScroll: true });
      byId('shape').after(film);
    }
  }
  watchSmall(arrange);
  arrange();
  return { arrange, placeFilm };
}
