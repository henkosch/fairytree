/* The picture out of the way: put away by its button, everywhere and until it is
 * wanted again, or scrolled away with the cards on a phone (css/away.css). While
 * nobody sees it nothing is drawn (tree3d/view3d.js); the real tree plays on.
 */
import { memory } from '../data/storage.js';
import { byId, turnInto } from '../ui/dom.js';
import { scroller, sideScrolls } from '../ui/layout.js';
import { openPictureMenu } from './picture-menu.js';

/** `covers(height)` is called when another part of the page is covered by what stays at the top. */
export function openPictureAway({ filming, covers }) {
  const { body } = document;
  const stage = byId('stage');
  const bar = byId('bar');
  const isAway = () => body.classList.contains('no-picture');
  const menu = openPictureMenu({ isAway });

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
    byId('hide').focus({ preventScroll: true }); // it has moved, and that takes the focus away
    if (sideScrolls() || !wasScrolled) return;
    if (isWanted && !byId('chooser').hidden) box.scrollTop = 0;
    else box.scrollTop += byId('side').getBoundingClientRect().top - from;
  };
  byId('nowInBar').onclick = () => {
    scroller().scrollTop = 0;
  };
  const sizes = new ResizeObserver(measure);
  sizes.observe(stage);
  sizes.observe(bar);
  new IntersectionObserver(([name]) => {
    body.classList.toggle('passed', !name.isIntersecting && !sideScrolls());
  }).observe(byId('now'));

  return {
    /** For whatever is about the picture itself: until the page is loaded again it is there. */
    bringBack: () => set(true),
  };
}
