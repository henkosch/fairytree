/* The picture out of the way: put away by its button, everywhere and until it is
 * wanted again, or scrolled away with what is below it on a phone (css/away.css). While
 * nobody sees it nothing is drawn (tree3d/view3d.js); the real tree plays on.
 */
import { memory } from '../data/storage.js';
import { byId, turnInto } from '../ui/dom.js';
import { pictureHeight, scroller, sideScrolls, watchSmall } from '../ui/layout.js';
import { openPictureMenu } from './picture-menu.js';

/** `covers(height)` is called when another part of the page is covered by what stays at the top: the bar. */
export function openHidePicture({ filming, covers }) {
  const { body } = document;
  const stage = byId('stage');
  const bar = byId('bar');
  const isAway = () => body.classList.contains('no-picture');
  const menu = openPictureMenu({ isAway, isFilming: () => filming.isRunning });

  function set(isWanted) {
    if (isWanted !== isAway()) return;
    filming.abort();
    body.classList.toggle('no-picture', !isWanted);
    if (isWanted) turnInto(byId('hide'), 'eye-off', 'ui.picture_hide');
    else turnInto(byId('hide'), 'eye', 'ui.picture_show', 'ui.picture');
    menu.arrange();
  }
  function measure() {
    body.style.setProperty('--stage', `${stage.offsetHeight}px`);
    body.style.setProperty('--bar', `${bar.offsetHeight}px`);
    covers(sideScrolls() ? 0 : bar.offsetHeight);
  }

  set(!memory.get('pictureAway'));
  /** What somebody was reading below it stays where it is. Whoever wants the picture sees it. */
  byId('hide').onclick = () => {
    const isWanted = isAway();
    const box = scroller();
    const from = byId('side').getBoundingClientRect().top;
    const wasScrolled = box.scrollTop > 0;
    set(isWanted);
    memory.set({ pictureAway: !isWanted });
    // The button has moved, and that takes the focus away; on a phone it is in the closed menu now.
    const button = byId('hide').offsetParent ? byId('hide') : byId('more');
    button.focus({ preventScroll: true });
    if (sideScrolls() || !wasScrolled) return;
    if (isWanted && !body.classList.contains('keeps-picture')) box.scrollTop = 0;
    else box.scrollTop += byId('side').getBoundingClientRect().top - from;
  };
  // ------------------------------------------------- pulled out on a phone, where it has scrolled away
  const isPulled = () => body.classList.contains('pulled');
  function pull(isOut) {
    body.classList.toggle('pulled', isOut);
    if (isOut) turnInto(byId('pull'), 'eye-off', 'ui.picture_hide');
    else turnInto(byId('pull'), 'fir', 'ui.picture_show');
  }
  /** Over what somebody is reading, which stays where it is; and away again, also at the top of the page. */
  byId('pull').onclick = () => {
    pull(!isPulled());
    const box = scroller();
    if (!isPulled()) box.scrollTop = Math.max(box.scrollTop, pictureHeight());
  };
  watchSmall(() => pull(false));

  const sizes = new ResizeObserver(measure);
  sizes.observe(stage);
  sizes.observe(bar);

  return {
    /** For whatever is about the picture itself: until the page is loaded again it is there. */
    bringBack: () => set(true),
    /** A video is begun or ended: its button goes onto the picture of a phone, or back into the menu. */
    followFilm: menu.placeFilm,
  };
}
