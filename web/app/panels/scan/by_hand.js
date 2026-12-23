/* Telling the map by hand: one light burns on the string, and for every turn
 * the person moves it to where the wire passes right in front.
 */
import { el } from '../../dom.js';
import markedTree from '../../../trees/marked.js';
import scan from '../../../effects/measuring/scan.js';

/**
 * leds    how many LEDs each string has
 * wound   what the owner said about the winding when setting up the lights, or null
 * change  asks the server: (what, body), resolves to whether it did
 * show    puts a layout (null: the one that is there) and a picture on the 3D tree
 * done    ends it: done(true) if the map is in use now
 */
export function byHand(box, { leds, wound, change, t, button, show, done }) {
  const marks = leds.map(() => []);
  const usual = n => Math.max(2, Math.round(n / (5 + n / 125)));
  let string = 0;
  let at = 0;
  let clockwise = !!wound?.clockwise;
  let stacked = !!wound?.stacked;
  let width = 0.46;
  let shown = '';
  let growing = 0; // the shape on the 3D tree, and the wait for the next

  const slider = el('input', { type: 'range', min: 0, step: 1 });
  const number = el('output');
  const which = el('p', { className: 'scan-advice' });
  const count = el('p', { className: 'note' });
  const step = by => () => move(at + by);
  const mark = button(
    'scan.hand_mark',
    () => {
      const own = marks[string];
      if (!own.includes(at)) own.push(at);
      own.sort((a, b) => a - b);
      // The next turn is about as long as the last, a little shorter towards the top.
      const last = own.length > 1 ? own.at(-1) - own.at(-2) : usual(leds[string]);
      move(own.at(-1) + last);
    },
    'plain scan-main',
  );
  const undo = button('scan.hand_undo', () => {
    marks[string].pop();
    move(marks[string].at(-1) ?? 0);
  });
  const next = button('scan.hand_next', () => {
    string = (string + 1) % leds.length;
    slider.max = leds[string] - 1;
    move(marks[string].at(-1) ?? 0);
  });
  slider.max = leds[0] - 1;
  slider.oninput = () => move(Number(slider.value));

  const choice = (key, options, get, set) => {
    const group = el('div', { className: 'switch' });
    const all = options.map(([value, name]) =>
      Object.assign(
        button(
          name,
          () => {
            set(value);
            redraw();
          },
          '',
        ),
        { value_: value },
      ),
    );
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', t(key));
    group.append(...all);
    return {
      row: el('div', { className: 'scan-choice' }, el('span', {}, t(key)), group),
      draw: () => {
        for (const b of all) b.setAttribute('aria-pressed', b.value_ === get());
      },
    };
  };
  const way = choice(
    'scan.hand_way',
    [
      [false, 'scan.hand_right'],
      [true, 'scan.hand_left'],
    ],
    () => clockwise,
    v => {
      clockwise = v;
    },
  );
  const placed = choice(
    'scan.hand_strings',
    [
      [false, 'scan.hand_beside'],
      [true, 'scan.hand_stacked'],
    ],
    () => stacked,
    v => {
      stacked = v;
    },
  );
  const wide = el('input', {
    type: 'range',
    min: 0.25,
    max: 1.2,
    step: 0.01,
    value: width,
    oninput: () => {
      width = Number(wide.value);
      redraw();
    },
  });
  const use = button(
    'scan.hand_use',
    async () => {
      if (await change('by_hand', told())) done(true);
    },
    'plain scan-main',
  );
  const told = () => ({ strings: marks, clockwise, stacked, width });

  box.replaceChildren(
    el('p', { className: 'note' }, t('scan.hand_intro')),
    which,
    el('label', { className: 'slider' }, el('span', {}, t('scan.hand_light')), number, slider),
    el(
      'div',
      { className: 'row' },
      Object.assign(button('scan.hand_less', step(-1)), { textContent: '−1', ariaLabel: t('scan.hand_less') }),
      Object.assign(button('scan.hand_more', step(1)), { textContent: '+1', ariaLabel: t('scan.hand_more') }),
      mark,
      undo,
    ),
    count,
    ...(leds.length > 1 ? [el('div', { className: 'row' }, next)] : []),
    way.row,
    ...(leds.length > 1 ? [placed.row] : []),
    el('label', { className: 'slider' }, el('span', {}, t('scan.hand_width')), wide),
    el(
      'div',
      { className: 'row' },
      use,
      button('scan.hand_stop', () => done(false)),
    ),
  );

  function move(to) {
    at = Math.min(leds[string] - 1, Math.max(0, to));
    redraw();
    tellTree();
  }
  function redraw() {
    slider.value = at;
    number.textContent = at + 1;
    which.textContent = leds.length > 1 ? t('scan.hand_string', { n: string + 1, all: leds.length }) : '';
    count.textContent = t('scan.hand_count', { n: marks[string].length });
    undo.disabled = !marks[string].length;
    use.disabled = marks.some(m => m.length < 2);
    way.draw();
    placed.draw();
    // Another shape makes the fir grow again, so only when it is another, and not while a slider moves.
    const shape = JSON.stringify([marks, clockwise, stacked, width]);
    clearTimeout(growing);
    if (shape !== shown)
      growing = setTimeout(
        () => {
          shown = shape;
          picture(markedTree({ leds, marks, clockwise, stacked, width }));
        },
        shown ? 400 : 0,
      );
    picture(null);
  }
  function picture(layout) {
    show(layout, {
      id: 'scan-mark',
      defaults: { ...scan.defaults, point: [string + 1, at], marks },
      colors: scan.colors,
    });
  }
  // While the slider is dragged only the latest place is worth sending.
  let sending = false;
  let late = false;
  async function tellTree() {
    if (sending) {
      late = true;
      return;
    }
    sending = true;
    do {
      late = false;
      await change('point', { string: string + 1, at, marks });
    } while (late);
    sending = false;
  }
  move(0);
  return () => {
    clearTimeout(growing);
    box.replaceChildren();
  };
}
