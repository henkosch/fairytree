/* How a sample of one's own is wound: its size, its strings, and which way they go. */
import { MOST_LEDS, RANGES, mostLeds, tidyOwn } from '../../../shared/trees/ready.js';
import { button, el, slider, toggle } from '../../ui/dom.js';
import { t } from '../../ui/i18n.js';
import { choice, heightField, widthField } from './fields.js';

const number = value => value.toLocaleString(document.documentElement.lang, { maximumFractionDigits: 1 });
const FROM = [
  ['bottom', 'tree.from_bottom'],
  ['top', 'tree.from_top'],
];
const WAY = [
  [true, 'tree.left'],
  [false, 'tree.right'],
];
const TOGETHER = [
  [false, 'tree.beside'],
  [true, 'tree.above'],
];

/** `settings` are those of the sample (shared/trees/ready.js). `slide(settings)` hears of every step of a slider, and
 * `set(settings)` of everything else that was changed. */
export function windingFields(settings, { slide, set }) {
  let own = settings;
  function changed(key, value) {
    own = tidyOwn({ ...own, [key]: value });
    return own;
  }
  const setOne = (key, value) => set(changed(key, value));
  const slideTo = key => value => slide(changed(key, value));

  function sliderFor(key, name, act = slideTo(key)) {
    const [min, max, step] = RANGES[key];
    return slider(t(name), { min, max, step }, own[key], number, act);
  }
  function pick(key, name, options) {
    const answers = choice(options, own[key], value => setOne(key, value), t);
    return el('fieldset', { className: 'pick-one' }, el('legend', {}, t(name)), answers);
  }
  const strings = sliderFor('strings', 'tree.strings', count => {
    slideTo('strings')(count);
    fit();
  });
  const leds = sliderFor('leds', 'tree.leds');
  const turns = sliderFor('turns', 'tree.turns');
  const together = pick('stacked', 'tree.together', TOGETHER);
  /** More strings, fewer LEDs on each: all together there is an end. */
  function fit() {
    const input = leds.querySelector('input');
    input.max = mostLeds(own.strings);
    input.value = own.leds;
    leds.querySelector('output').textContent = number(own.leds);
    together.hidden = own.strings < 2;
    const isEach = own.stacked && own.strings > 1;
    turns.querySelector('span').textContent = t(isEach ? 'tree.turns_all' : 'tree.turns');
  }
  /** Where nothing is left to chance there is no other arrangement. */
  function shuffle() {
    if (own.regular) return null;
    const act = () => setOne('seed', 1 + Math.floor(Math.random() * RANGES.seed[1]));
    return el('div', { className: 'row' }, button(t('tree.shuffle'), act));
  }
  fit();
  return el(
    'section',
    { className: 'winding' },
    el('h3', {}, t('tree.winding')),
    el('p', { className: 'note' }, t('tree.winding_note', { most: number(MOST_LEDS) })),
    heightField(own.height, slideTo('height'), t),
    widthField(own.width, slideTo('width'), t),
    strings,
    leds,
    turns,
    pick('from', 'tree.from', FROM),
    pick('clockwise', 'tree.way', WAY),
    together,
    toggle(t('tree.regular'), own.regular, isRegular => setOne('regular', isRegular)),
    shuffle(),
  );
}
