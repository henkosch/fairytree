/* A small meter: eight bars, from the deep pitches to the high ones, that jump with what a
 * microphone really hears. A fine mark on each says from where on the lights follow it.
 */
import { el } from '../../ui/dom.js';
import { BARS, openBars } from './bars.js';

const seconds = () => performance.now() / 1000;
const SAYS = {
  waiting: 'music.meter_waiting',
  nothing: 'music.meter_nothing',
  quiet: 'music.meter_quiet',
  hears: 'music.meter_hears',
};

/** `isTiny`: for the button on the picture, without words. Returns { element, hear, connect, play }: hear(sound)
 * takes the sound of a moment (effects/engine/hearing/strengths.js), connect(isThere) says whether anything can come, and play() lets it move until what that returns is called. */
export function openMeter(t, { isTiny = false } = {}) {
  const isCalm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const bars = openBars({ isCalm });
  const columns = Array.from({ length: BARS }, () => el('i'));
  const box = el('span', { className: 'meter-bars' }, ...columns);
  box.setAttribute('aria-hidden', 'true');
  const says = el('span', { className: 'meter-says' });
  const words = isTiny ? null : el('p', {}, el('span', {}, t('music.meter_deep')), says, el('span', {}, t('music.meter_high')));
  // Inside a button there may be no block.
  const element = el(isTiny ? 'span' : 'div', { className: isTiny ? 'meter tiny' : 'meter' }, box, words);
  const drawn = columns.map(() => ({}));

  /** Only what has changed: it is drawn many times a second. */
  function put(column, i, name, value) {
    const text = value.toFixed(2);
    if (drawn[i][name] === text) return;
    drawn[i][name] = text;
    column.style.setProperty(name, text);
  }
  function draw(time, lasts_s) {
    const { state, heights, countsFrom } = bars.look(time, lasts_s);
    if (element.dataset.state !== state) {
      element.dataset.state = state;
      // No role: a screen reader says it to whoever comes here, and not every time it changes.
      if (words) says.textContent = t(SAYS[state]);
    }
    element.classList.toggle('marked', !!countsFrom);
    columns.forEach((column, i) => {
      put(column, i, '--height', heights[i]);
      put(column, i, '--from', countsFrom?.[i] ?? 0);
    });
  }
  draw(seconds(), 0);
  return {
    element,
    hear: sound => bars.hear(sound, seconds()),
    connect: bars.connect,
    play() {
      let before = seconds();
      let asked = 0;
      function next() {
        const time = seconds();
        draw(time, time - before);
        before = time;
        asked = requestAnimationFrame(next);
      }
      next();
      return () => cancelAnimationFrame(asked);
    },
  };
}
