/* Where a light show is, over the picture of the whole show: a line goes across it, and whoever moves the line goes to
 * another place. Under it lies a slider of the browser, for the keyboard and for those who have the page read to them; a
 * finger may touch the picture anywhere, which not every browser allows with a slider.
 */
import { el } from '../../ui/dom.js';

const SETTLES_MS = 250;                  // after the last key, before it goes there
const SURE_PX = 6;                       // a finger that has gone so far to the side does not scroll the page
const LAST_S = 0.1;                      // the very end is no place to go on from

export const clockOf = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

/** `name` is what it is called, `seconds` how long the show is. `pass(second)` is called for each place on the way, and
 * `go(second)` when somebody has chosen one; until what that returns is done the line stays there. */
export function openSeekBar({ name, seconds, pass, go }) {
  const range = el('input', { type: 'range', min: 0, max: seconds, step: 'any', value: 0 });
  const picture = el('img', { alt: '', hidden: true, draggable: false });
  const words = el('p', { className: 'soon', hidden: true });
  const line = el('i');
  const strip = el('div', { className: 'strip' }, picture, words, range, line);
  const time = el('span', { className: 'time' });
  let at_s = 0;
  let chosen = null;                     // the place somebody is just choosing
  let touched = null;                    // by a finger, or the mouse: { pointer, x, isMeant }, where it began, and whether
                                         // it does not just scroll the page
  let timer = 0;

  range.setAttribute('aria-label', name);
  function draw() {
    const second = chosen ?? at_s, text = `${clockOf(second)} / ${clockOf(seconds)}`;
    line.style.left = `${(100 * second) / seconds}%`;
    if (Number(range.value) !== second) range.value = second;
    if (time.textContent === text) return;
    time.textContent = text;
    range.setAttribute('aria-valuetext', text);
  }
  async function goThere() {
    const mine = chosen;
    await go(mine);
    if (chosen !== mine) return;
    at_s = mine;
    chosen = null;
  }
  function choose(second) {
    chosen = Math.min(seconds - LAST_S, Math.max(0, second));
    draw();
    clearTimeout(timer);
    if (!touched) timer = setTimeout(goThere, SETTLES_MS);
    if (!touched || touched.isMeant) pass(chosen);
  }
  range.oninput = () => choose(Number(range.value));

  function follow({ clientX }) {
    const { left, width } = strip.getBoundingClientRect();
    choose((seconds * (clientX - left)) / width);
  }
  strip.onpointerdown = event => {
    if (event.button || touched) return;
    event.preventDefault();
    touched = { pointer: event.pointerId, x: event.clientX, isMeant: event.pointerType === 'mouse' };
    strip.setPointerCapture(event.pointerId);
    range.focus({ preventScroll: true });
    follow(event);
  };
  const isTouching = ({ pointerId }) => touched?.pointer === pointerId;
  strip.onpointermove = event => {
    if (!isTouching(event)) return;
    touched.isMeant ||= Math.abs(event.clientX - touched.x) >= SURE_PX;
    follow(event);
  };
  function letGo() {
    touched = null;
    goThere();
  }
  strip.onpointerup = event => isTouching(event) && letGo();
  function lose(event) {
    if (!isTouching(event)) return;
    if (touched.isMeant) return letGo();
    // The page is being scrolled instead: nothing was chosen.
    touched = null;
    chosen = null;
    draw();
  }
  strip.onpointercancel = lose;
  // The strip was taken out of the page for a moment. Without this it would wait for the finger for ever.
  strip.onlostpointercapture = lose;
  draw();

  return {
    strip,
    time,
    range,
    at_s: () => chosen ?? at_s,
    /** The show is there now. */
    show(second) {
      at_s = Math.min(seconds, second);
      if (chosen === null) draw();
    },
    /** The picture of the whole show, by its address, or words as long as there is none. */
    setPicture(address) {
      picture.src = address;
      picture.hidden = false;
      words.hidden = true;
    },
    say(text) {
      words.textContent = text;
      words.hidden = !text;
    },
  };
}
