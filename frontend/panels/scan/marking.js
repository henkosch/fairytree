/* One light burns on the string, and for every turn the person moves it to where
 * the wire passes right in front.
 */
import markedTree from '../../../shared/trees/marked.js';
import measuring from '../../../effects/measuring/scan.js';
import { el } from '../../ui/dom.js';
import { t } from '../../ui/i18n.js';
import { button, row } from './pieces.js';

const USUAL_WIDTH_M = 0.46;
const FEWEST_MARKS = 2; // on each string: from one alone nobody knows how long a turn is
const SOON_MS = 400; // another shape makes the fir grow again: not more often than this

/** About how many LEDs make a turn, if there are so many on the string: more on a long one. */
const usualTurn = count => Math.max(2, Math.round(count / (5 + count / 125)));

/** A question with a few answers: { element, draw() }. `answers` are [value, key of its text], `chosen()` is the
 * value of the one that is lit. */
function question(key, answers, chosen, choose) {
  const buttons = answers.map(([value, name]) => [value, button(name, () => choose(value), '')]);
  const group = el('div', { className: 'switch', ariaLabel: t(key) }, ...buttons.map(([, one]) => one));
  group.setAttribute('role', 'group');
  return {
    element: el('div', { className: 'scan-choice' }, el('span', {}, t(key)), group),
    draw() {
      for (const [value, one] of buttons) one.setAttribute('aria-pressed', value === chosen());
    },
  };
}
const slider = (key, ...controls) => el('label', { className: 'slider' }, el('span', {}, t(key)), ...controls);
/** A button for one step, with a sign on it. */
function step(sign, key, onclick) {
  return Object.assign(button(key, onclick), { textContent: sign, ariaLabel: t(key) });
}
/** Calls ask() again as soon as it is through, if somebody wanted it meanwhile; only the latest is worth it. */
function oneAtATime(ask) {
  let isAsking = false;
  let isWanted = false;
  return async () => {
    isWanted = true;
    if (isAsking) return;
    isAsking = true;
    while (isWanted) {
      isWanted = false;
      await ask();
    }
    isAsking = false;
  };
}

/**
 * leds    how many LEDs each string has
 * wound   what the owner said about the winding when setting up the lights, or null
 * change  asks the server: (what, body), resolves to whether it did
 * show    puts a layout (null: the one that is there) and a picture on the 3D tree
 * done    ends it: done(true) if the map is in use now
 */
export function openMarking(box, { leds, wound, change, show, done }) {
  /** The numbers of the LEDs that pass in front, string by string. */
  const marks = leds.map(() => []);
  const winding = { clockwise: !!wound?.clockwise, stacked: !!wound?.stacked, width: USUAL_WIDTH_M };
  const hasMany = leds.length > 1;
  let string = 0;
  let at = 0; // the LED that burns
  let shownShape = ''; // what the 3D tree was made of
  let growing = 0;

  const place = el('input', { type: 'range', min: 0, max: leds[0] - 1, step: 1 });
  place.oninput = () => move(Number(place.value));
  const number = el('output');
  const which = el('p', { className: 'scan-advice' });
  const count = el('p', { className: 'note' });
  const undo = button('scan.hand_undo', () => {
    marks[string].pop();
    move(marks[string].at(-1) ?? 0);
  });
  const next = button('scan.hand_next', () => {
    string = (string + 1) % leds.length;
    place.max = leds[string] - 1;
    move(marks[string].at(-1) ?? 0);
  });
  const use = button('scan.hand_use', putOnTree, 'plain scan-main');
  const wide = el('input', { type: 'range', min: 0.25, max: 1.2, step: 0.01, value: winding.width });
  wide.oninput = () => wind({ width: Number(wide.value) });
  const way = question(
    'scan.hand_way',
    [
      [false, 'scan.hand_right'],
      [true, 'scan.hand_left'],
    ],
    () => winding.clockwise,
    clockwise => wind({ clockwise }),
  );
  const together = question(
    'scan.hand_strings',
    [
      [false, 'scan.hand_beside'],
      [true, 'scan.hand_stacked'],
    ],
    () => winding.stacked,
    stacked => wind({ stacked }),
  );

  /** The wire passes in front here. The light goes on to about where it will do so again. */
  function mark() {
    const own = marks[string];
    if (!own.includes(at)) own.push(at);
    own.sort((a, b) => a - b);
    // The next turn is about as long as the last, a little shorter towards the top.
    const turn = own.length > 1 ? own.at(-1) - own.at(-2) : usualTurn(leds[string]);
    move(own.at(-1) + turn);
  }
  function move(to) {
    at = Math.min(leds[string] - 1, Math.max(0, to));
    draw();
    tellTree();
  }
  function wind(changes) {
    Object.assign(winding, changes);
    draw();
  }
  async function putOnTree() {
    if (await change('by_hand', { strings: marks, ...winding })) done(true);
  }
  const tellTree = oneAtATime(() => change('point', { string: string + 1, at, marks }));

  function draw() {
    place.value = at;
    number.textContent = at + 1;
    which.textContent = hasMany ? t('scan.hand_string', { n: string + 1, all: leds.length }) : '';
    count.textContent = t('scan.hand_count', { n: marks[string].length });
    undo.disabled = !marks[string].length;
    use.disabled = marks.some(own => own.length < FEWEST_MARKS);
    way.draw();
    together.draw();
    keepShape();
    drawPicture(null);
  }
  /** Winds the 3D tree anew when it is another shape, and not while a slider moves. */
  function keepShape() {
    const shape = JSON.stringify([marks, winding]);
    clearTimeout(growing);
    if (shape === shownShape) return;
    const grow = () => {
      shownShape = shape;
      drawPicture(markedTree({ leds, marks, ...winding }));
    };
    growing = setTimeout(grow, shownShape ? SOON_MS : 0);
  }
  function drawPicture(layout) {
    const defaults = { ...measuring.defaults, point: [string + 1, at], marks };
    show(layout, { id: 'scan-mark', defaults, colors: measuring.colors });
  }

  box.replaceChildren(
    ...[
      el('p', { className: 'note' }, t('scan.hand_intro')),
      which,
      slider('scan.hand_light', number, place),
      row(
        step('−1', 'scan.hand_less', () => move(at - 1)),
        step('+1', 'scan.hand_more', () => move(at + 1)),
        button('scan.hand_mark', mark, 'plain scan-main'),
        undo,
      ),
      count,
      hasMany && row(next),
      way.element,
      hasMany && together.element,
      slider('scan.hand_width', wide),
      row(
        use,
        button('scan.hand_stop', () => done(false)),
      ),
    ].filter(Boolean),
  );
  move(0);
  return () => {
    clearTimeout(growing);
    box.replaceChildren();
  };
}
