/* The bar below the picture, on a phone. The row with the lights stands above the
 * cards; when it is out of sight, because somebody has scrolled or is in another
 * place, the bar takes over: lights on and off, how bright, and what plays where.
 * Without a real tree the bar has room for them from the beginning, and the row
 * leaves its place to the cards (css/away.css).
 * What it has no room for opens beside it: the slider, and the switch between the
 * real tree and the screen.
 */
import { byId, label } from '../ui/dom.js';
import { createPopover } from '../ui/popover.js';
import { t } from '../ui/i18n.js';
import { isSmall, scroller, sideScrolls, watchSmall } from '../ui/layout.js';

const SEEN = 0.5; // so much of the switch above the cards has to be in sight to be of use
/** So much of it has to be back before the bar gives up again. The bar is a little lower with the lights in it: if
 * one number decided both, there would be a place where each way of it leads to the other, sixty times a second. */
const BACK = 0.75;

/** `lights` is the row above the cards (lights.js), `realTree` as in page-shell.js. */
export function openBar({ lights, realTree }) {
  const { body } = document;
  const flap = createPopover(byId('barFlap'), byId('barDim'), byId('whereInBar'));
  let row = null; // the switch above the cards, which is made anew now and then
  let isRowAway = false;
  let isNameAway = false; // that of what plays, on the picture
  let covered = 0; // pixels at the top of the window that the bar lies on
  let sight = null;

  function arrange() {
    const hasLights = isSmall() && isRowAway;
    body.classList.toggle('passed', hasLights && isNameAway && !sideScrolls());
    if (hasLights === body.classList.contains('lights-in-bar')) return;
    body.classList.toggle('lights-in-bar', hasLights);
    flap.close();
    if (hasLights) byId('barFlap').append(byId('where'));
    else byId('bar').prepend(byId('where'));
  }
  function watchRow() {
    sight?.disconnect();
    // A busy phone may tell of several moments at once: the last one counts.
    const look = moments => {
      isRowAway = moments.at(-1).intersectionRatio < (isRowAway ? BACK : SEEN);
      arrange();
    };
    // By itself it would count in the window of Home Assistant, if that has the page in a frame.
    sight = new IntersectionObserver(look, { root: document, threshold: [SEEN, BACK], rootMargin: `-${covered}px 0px 0px 0px` });
    sight.observe(row);
  }
  new IntersectionObserver(moments => {
    isNameAway = !moments.at(-1).isIntersecting;
    arrange();
  }).observe(byId('now'));
  watchSmall(arrange);

  function say(brightness) {
    const text = t('lights.percent', { n: brightness });
    byId('barDim').lastElementChild.textContent = text;
    label(byId('barDim'), `${t('lights.brightness')}: ${text}`);
  }
  // The slider is made of one piece with that above the cards; what it is dragged to stands on its button at once.
  byId('barSlider').addEventListener('input', event => say(event.target.value));
  byId('barPower').onclick = () => lights.press();
  byId('nowInBar').onclick = () => {
    scroller().scrollTop = 0;
  };

  return {
    /** So much of the window lies under the bar, or under the picture with it. */
    covers(height) {
      if (height === covered) return;
      covered = height;
      if (row) watchRow();
    },
    /** `where` says in words whether the real tree plays the same as the screen; '' if there is none. `isOnlyHere`:
     * it does not. `tree` is the name of the tree that is controlled, or '' with a single one. */
    draw(where, { isOnlyHere, tree }) {
      const { state, connection } = realTree;
      if (!state) return;
      body.classList.toggle('only-picture', !connection.can.tree);
      if (row !== lights.power) {
        row = lights.power;
        watchRow();
      }
      byId('barPower').setAttribute('aria-checked', lights.isLit());
      byId('whereInBar').hidden = !where;
      byId('whereInBar').textContent = where;
      // While the lights are off nothing plays on the real tree, but the screen may go on by itself.
      const whereNow = lights.isLit() || isOnlyHere ? where : '';
      // The end is cut off on a narrow phone, and that the tree does not follow is what one has to know.
      const words = isOnlyHere ? [whereNow, tree] : [tree, whereNow];
      byId('nowInBar').lastElementChild.textContent = words.filter(Boolean).join(' · ');
      if (lights.held()) return;
      say(state.brightness);
      const slider = byId('barSlider').querySelector('input');
      if (Number(slider?.value) !== state.brightness) byId('barSlider').replaceChildren(lights.slider());
    },
    /** Another language is chosen: the next draw() makes the slider anew. */
    write: () => byId('barSlider').replaceChildren(),
  };
}
