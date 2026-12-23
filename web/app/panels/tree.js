/* The sample trees: which tree the 3D picture shows. It lies on the picture:
 * first a row of trees to choose from, and the rest behind "Details". The ready
 * ones are as they are; whoever wants another one makes a sample of their own,
 * with a name. A real tree can be made of each. The real tree itself, its
 * strings and its map are the business of the setup and the scan, and how it
 * looks that of the look panel.
 */
import { button, careful, el, icon, nameInput, slider, toggle } from '../dom.js';
import { refill } from '../refill.js';
import { treeName } from '../names.js';
import { addSample, removeSample, saveSample, unkept } from '../samples.js';
import { pictureOf } from '../../shared/tree-choice.js';
import { memory } from '../storage.js';
import { MOST_LEDS, RANGES, mostLeds, tidyOwn } from '../../trees/ready.js';
import { allSamples, card } from './tree/cards.js';
import { choice, firFields, heightField, paced, widthField } from './tree/fields.js';

export const title = 'tree.title';

let details = false; // whether they are open, until the page is loaded again

export function open(box, { connection, view, page, t }) {
  const section = (key, ...children) => el('section', {}, ...(key ? [el('h3', {}, t(key))] : []), ...children);
  const number = v => v.toLocaleString(document.documentElement.lang, { maximumFractionDigits: 1 });
  const say = n => t('tree.sample_n', { n });
  let shown = '';
  let said = '';
  let along = null; // how far the row of trees is pushed
  /** A sample of one's own is kept as it is changed; everything else is only for looking. */
  function put(changes) {
    page.picture.show(changes);
    const now = page.picture.shown();
    if (now.id) saveSample(now);
  }
  const sliders = paced(put);
  const change = changes => {
    sliders.now();
    put(changes);
  };
  const choose = next => {
    sliders.now();
    said = '';
    page.picture.show({ tree: null, id: null, name: '', own: null, fir: null, baubles: true, table: null, ...next });
  };

  // ------------------------------------------------------------ the row of trees
  /** Whether the page has a real tree, or one that is to become one. */
  const isReal = () => {
    const { set_up: setUp, look } = page.state() ?? {};
    return !!(setUp || look);
  };
  const mineCalled = () => {
    const { trees, tree } = page.state();
    return trees ? treeName(trees, tree) : t('tree.mine');
  };
  function choices(now, realLayout) {
    const cards = [];
    const one = (key, name, treeChoice, pressed, onclick) =>
      card({ key, ...pictureOf(treeChoice), name, pressed, onclick }, t);
    if (realLayout)
      cards.push(
        card(
          {
            key: 'mine',
            layout: realLayout,
            looks: pictureOf({ ...now, tree: null }, page.state().look).looks,
            name: mineCalled(),
            pressed: now.tree === null,
            onclick: () => choose({}),
          },
          t,
        ),
      );
    // One that came with a link is there as long as it is looked at.
    if (now.tree === 'own' && !now.id) cards.push(one('own', now.name || t('tree.from_link'), now, true, () => {}));
    const all = allSamples(t);
    const made = all.filter(({ treeChoice }) => treeChoice.id);
    const ready = all.filter(({ treeChoice }) => !treeChoice.id);
    for (const { key, name, treeChoice } of made)
      cards.push(one(key, name, treeChoice, now.id === key, () => choose(treeChoice)));
    cards.push(
      el(
        'button',
        { type: 'button', className: 'new', onclick: () => makeNew() },
        icon('plus'),
        el('b', {}, t('tree.new')),
      ),
    );
    for (const { key, name, treeChoice } of ready) {
      // Without lights of somebody's own the page's tree is the measured one.
      const usual = key === 'living' && !realLayout;
      const on = now.tree === key || (usual && now.tree === null);
      cards.push(one(key, name, on ? { ...now, tree: key } : treeChoice, on, () => choose(usual ? {} : { tree: key })));
    }
    return el(
      'div',
      {
        className: 'shapes',
        role: 'group',
        onscroll: e => {
          along = e.target.scrollLeft;
        },
      },
      ...cards,
    );
  }

  // ------------------------------------------------------------ one's own samples
  /** From the tree in the picture, whichever it is. */
  async function makeNew() {
    sliders.now();
    const one = addSample(await page.picture.sample(), say);
    if (!one) {
      said = t('tree.most');
      return draw();
    }
    details = true;
    along = null;
    choose(one);
    await draw();
    const field = box.querySelector('.name-of input');
    field?.focus({ preventScroll: true });
    field?.select();
    field?.closest('label').scrollIntoView({ block: 'center' });
  }
  const looksOf = now => {
    const { looks } = pictureOf(now);
    return { fir: looks.kind, baubles: looks.baubles, table: looks.base > 0, height: looks.high };
  };
  function ownSample(now) {
    const name = nameInput(now.name);
    name.onchange = () => {
      if (name.value.trim()) change({ name: name.value });
    };
    return [
      el('label', { className: 'field name-of' }, el('span', {}, t('tree.name')), name),
      section('tree.fir', ...firFields(looksOf(now), change, t)),
      winding(now),
      el(
        'div',
        { className: 'row' },
        button(t('tree.copy'), () => makeNew()),
        careful(t('tree.remove'), t('tree.sure'), () => {
          sliders.drop();
          removeSample(now.id);
          choose({});
        }),
      ),
    ];
  }
  function winding(now) {
    let { own } = now;
    const parts = {};
    const move = (key, v) => {
      own = tidyOwn({ ...own, [key]: v });
      sliders.soon({ own });
    };
    const set = (key, v) => {
      own = tidyOwn({ ...own, [key]: v });
      change({ own });
    };
    const one = (key, name) => {
      const [min, max, step] = RANGES[key];
      return (parts[key] = slider(t(name), { min, max, step }, own[key], number, v => {
        move(key, v);
        if (key === 'strings') fit();
      }));
    };
    /** More strings, fewer LEDs on each: all together there is an end. */
    function fit() {
      const input = parts.leds.querySelector('input');
      input.max = mostLeds(own.strings);
      input.value = own.leds;
      parts.leds.querySelector('output').textContent = number(own.leds);
      parts.together.hidden = own.strings < 2;
      parts.turns.querySelector('span').textContent = t(
        own.stacked && own.strings > 1 ? 'tree.turns_all' : 'tree.turns',
      );
    }
    const pick = (key, name, options) =>
      el(
        'fieldset',
        { className: 'pick-one' },
        el('legend', {}, t(name)),
        choice(options, own[key], v => set(key, v), t),
      );
    const all = [
      heightField(own.height, v => move('height', v), t),
      widthField(own.width, v => move('width', v), t),
      one('strings', 'tree.strings'),
      one('leds', 'tree.leds'),
      one('turns', 'tree.turns'),
      pick('from', 'tree.from', [
        ['bottom', 'tree.from_bottom'],
        ['top', 'tree.from_top'],
      ]),
      pick('clockwise', 'tree.way', [
        [true, 'tree.left'],
        [false, 'tree.right'],
      ]),
      (parts.together = pick('stacked', 'tree.together', [
        [false, 'tree.beside'],
        [true, 'tree.above'],
      ])),
      toggle(t('tree.regular'), own.regular, regular => set('regular', regular)),
      // Where nothing is left to chance there is no other arrangement.
      ...(own.regular
        ? []
        : [
            el(
              'div',
              { className: 'row' },
              button(t('tree.shuffle'), () => set('seed', 1 + Math.floor(Math.random() * RANGES.seed[1]))),
            ),
          ]),
    ];
    fit();
    const made = section(
      'tree.winding',
      el('p', { className: 'note' }, t('tree.winding_note', { most: number(MOST_LEDS) })),
      ...all,
    );
    made.className = 'winding';
    return made;
  }

  // ---------------------------------------------------------------- the others
  function about(now, realLayout) {
    if (now.tree === null && realLayout)
      return [
        el('p', { className: 'note' }, t('tree.real')),
        el(
          'div',
          { className: 'row' },
          ...(connection.can.setup
            ? [
                button(t('look.title'), () => page.going.open('look')),
                button(t('setup.title'), () => page.going.open('setup')),
              ]
            : []),
          button(t('look.make_sample'), () => makeNew()),
        ),
      ];
    if (now.id) return ownSample(now);
    return [
      section('tree.fir', ...firFields(looksOf(now), change, t)),
      section(
        null,
        el('p', { className: 'note' }, t('tree.new_note')),
        el(
          'div',
          { className: 'row' },
          button(t('tree.new_from'), () => makeNew()),
        ),
      ),
    ];
  }
  /** A real tree made of the sample in the picture. */
  function realOne(now, realLayout) {
    if ((now.tree === null && realLayout) || !connection.can.setup) return [];
    return [
      section(
        'tree.make_title',
        el('p', { className: 'note' }, t('tree.make_note')),
        el(
          'div',
          { className: 'row' },
          button(t('tree.make'), () => {
            sliders.now();
            page.going.toNewTree(page.picture.shown());
          }),
        ),
      ),
    ];
  }
  /** How light the room is on this screen. */
  function room(kind) {
    const light = { walls: 1, room: 1, fir: 1, ...memory.get('look') };
    return section(
      'tree.room',
      ...[
        ['walls', 'tree.walls', 0, 3],
        ['room', 'tree.around', 0, 20],
        ...(kind === 'none' ? [] : [['fir', 'tree.solid', 0.05, 1]]),
      ].map(([key, name, min, max]) =>
        slider(
          t(name),
          { min, max, step: 0.05 },
          light[key],
          v => Math.round(100 * v) + '%',
          v => {
            light[key] = v;
            memory.set({ look: { ...light } });
            view.lightRoom(light);
          },
        ),
      ),
    );
  }

  const told = () => {
    const { set_up: setUp, look, tree, trees, drawn } = page.state() ?? {};
    return JSON.stringify([
      page.picture.shown(),
      setUp,
      look,
      tree,
      trees?.map(one => one.name),
      drawn,
      memory.get('samples'),
    ]);
  };
  let turn = 0;
  let drawnFor = null;
  async function draw() {
    const mineNow = ++turn;
    const realLayout = isReal() ? await page.picture.ownLayout() : null;
    const now = page.picture.shown();
    if (!box.isConnected || mineNow !== turn) return;
    shown = told();
    drawnFor = now.id;
    const row = choices(now, realLayout);
    const more = el(
      'details',
      {
        className: 'more-tree',
        open: details,
        ontoggle: () => {
          if (details === more.open) return;
          details = more.open;
          if (more.open) more.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        },
      },
      el('summary', {}, t('tree.details')),
      el('p', { className: 'note' }, t('tree.what')),
      ...about(now, realLayout),
      ...realOne(now, realLayout),
      room(pictureOf(now, page.state()?.look).looks.kind),
    );
    refill(
      box,
      row,
      ...(unkept ? [el('p', { className: 'line', textContent: t('tree.not_kept') })] : []),
      ...(said ? [el('p', { className: 'line', textContent: said })] : []),
      more,
    );
    // The chosen one in sight; after that the row stays where it was pushed to.
    const chosen = row.querySelector('[aria-pressed=true]');
    row.scrollLeft = along ?? chosen.offsetLeft - (row.clientWidth - chosen.offsetWidth) / 2;
  }
  // A slider was let go: now the small pictures can follow.
  box.onchange = e => {
    if (e.target.type === 'range' && e.target.closest('.winding')) {
      sliders.now();
      draw();
    }
  };
  draw();
  const unlisten = page.listen(() => {
    // What the sliders did they show already.
    if (sliders.waits || shown === told()) return;
    const active = box.contains(document.activeElement) ? document.activeElement : null;
    if (
      active?.type === 'range' ||
      (active?.type === 'text' && drawnFor === page.picture.shown().id && active.value !== page.picture.shown().name)
    )
      return;
    draw();
  });
  return () => {
    sliders.now();
    unlisten();
  };
}
