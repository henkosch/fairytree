/* The sample trees: which tree the 3D picture shows. It lies on the picture:
 * first a row of trees to choose from, and the rest behind "Details". The ready
 * ones are as they are; whoever wants another one makes a sample of their own,
 * with a name. A real tree can be made of each. The real tree itself, its
 * strings and its map are the business of the setup and the scan, and how it
 * looks that of the look panel.
 */
import { pictureOf } from '../../../shared/tree-choice.js';
import { button, careful, el, nameInput } from '../../ui/dom.js';
import { rebuild } from '../../ui/rebuild.js';
import { addSample, removeSample, saveSample, unkept } from '../../own/samples.js';
import { memory } from '../../data/storage.js';
import { firFields, paced } from './fields.js';
import { roomFields } from './room.js';
import { treeRow } from './row.js';
import { windingFields } from './winding.js';

export const title = 'tree.title';

let isMoreOpen = false; // whether the details are open, until the page is loaded again

/** Nothing chosen: the page's own tree, as it is. */
const NOTHING = { tree: null, id: null, name: '', own: null, fir: null, baubles: true, table: null };
/** How a sample looks, as the fields want it (tree/fields.js). */
function looksOf(treeChoice) {
  const { looks } = pictureOf(treeChoice);
  return { fir: looks.kind, baubles: looks.baubles, table: looks.base > 0, height: looks.high };
}
const row = (...children) => el('div', { className: 'row' }, ...children);

export function open(box, { connection, view, page, t }) {
  const note = key => el('p', { className: 'note' }, t(key));
  const line = text => el('p', { className: 'line', textContent: text });
  let shown = ''; // what it was drawn of
  let shownId = null; // the sample whose name stands in the field
  let said = '';
  let pushedTo = null; // how far the row of trees is pushed
  let latest = 0; // counts how often it was drawn: the layout may take a moment

  // ------------------------------------------------------- what is changed here
  /** A sample of one's own is kept as it is changed; everything else is only for looking. */
  function put(changes) {
    page.picture.show(changes);
    const now = page.picture.shown();
    if (now.id) saveSample(now);
  }
  const sliders = paced(put);
  function change(changes) {
    sliders.now();
    put(changes);
  }
  function choose(next) {
    sliders.now();
    said = '';
    page.picture.show({ ...NOTHING, ...next });
  }
  /** A sample made of the tree in the picture, whichever it is. */
  async function makeNew() {
    sliders.now();
    const one = addSample(await page.picture.sample(), n => t('tree.sample_n', { n }));
    if (!one) {
      said = t('tree.most');
      return draw();
    }
    isMoreOpen = true;
    pushedTo = null;
    choose(one);
    await draw();
    const field = box.querySelector('.name-of input');
    field?.focus({ preventScroll: true });
    field?.select();
    field?.closest('label').scrollIntoView({ block: 'center' });
  }
  function remove(id) {
    sliders.drop();
    removeSample(id);
    choose({});
  }

  // --------------------------------------------------------------- the details
  const makeNewButton = key => button(t(key), () => makeNew());
  const firSection = now => el('section', {}, el('h3', {}, t('tree.fir')), ...firFields(looksOf(now), change, t));
  function ownSample(now) {
    const name = nameInput(now.name);
    name.onchange = () => {
      if (name.value.trim()) change({ name: name.value });
    };
    return [
      el('label', { className: 'field name-of' }, el('span', {}, t('tree.name')), name),
      firSection(now),
      windingFields(now.own, { slide: own => sliders.soon({ own }), set: own => change({ own }) }),
      row(
        makeNewButton('tree.copy'),
        careful(t('tree.remove'), t('tree.sure'), () => remove(now.id)),
      ),
    ];
  }
  function realTree() {
    const goTo = (id, name) => button(t(name), () => page.going.open(id));
    const ways = connection.can.setup ? [goTo('look', 'look.title'), goTo('setup', 'setup.title')] : [];
    return [note('tree.real'), row(...ways, makeNewButton('look.make_sample'))];
  }
  const readySample = now => [
    firSection(now),
    el('section', {}, note('tree.new_note'), row(makeNewButton('tree.new_from'))),
  ];
  /** Making a real tree of the sample in the picture. */
  function toRealTree() {
    const make = button(t('tree.make'), () => {
      sliders.now();
      page.going.toNewTree(page.picture.shown());
    });
    return el('section', {}, el('h3', {}, t('tree.make_title')), note('tree.make_note'), row(make));
  }
  function about(now, isReal) {
    if (isReal) return realTree();
    const fields = now.id ? ownSample(now) : readySample(now);
    return connection.can.setup ? [...fields, toRealTree()] : fields;
  }
  function moreOf(now, isReal) {
    const { kind } = pictureOf(now, page.state()?.look).looks;
    const more = el(
      'details',
      { className: 'more-tree', open: isMoreOpen },
      el('summary', {}, t('tree.details')),
      note('tree.what'),
      ...about(now, isReal),
      roomFields({ view, hasFir: kind !== 'none' }),
    );
    more.ontoggle = () => {
      if (isMoreOpen === more.open) return;
      isMoreOpen = more.open;
      if (more.open) more.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    };
    return more;
  }

  // ---------------------------------------------------------------- drawing it
  /** Everything it is drawn of, as text. */
  function whatIsThere() {
    const { set_up: setUp, look, tree, trees, drawn } = page.state() ?? {};
    const names = trees?.map(one => one.name);
    return JSON.stringify([page.picture.shown(), setUp, look, tree, names, drawn, memory.get('samples')]);
  }
  /** Whether the page has a real tree, or one that is to become one. */
  function hasRealTree() {
    const { set_up: setUp, look } = page.state() ?? {};
    return !!(setUp || look);
  }
  async function draw() {
    const thisTime = ++latest;
    const realLayout = hasRealTree() ? await page.picture.ownLayout() : null;
    const now = page.picture.shown();
    if (!box.isConnected || thisTime !== latest) return;
    shown = whatIsThere();
    shownId = now.id;
    rebuild(box, () => [
      treeRow({ now, realLayout, state: page.state(), choose, makeNew: () => makeNew() }),
      unkept ? line(t('tree.not_kept')) : null,
      said ? line(said) : null,
      moreOf(now, now.tree === null && !!realLayout),
    ]);
    const trees = box.querySelector('.shapes');
    trees.onscroll = () => {
      pushedTo = trees.scrollLeft;
    };
    // The chosen one in sight; after that the row stays where it was pushed to.
    const chosen = trees.querySelector('[aria-pressed=true]');
    trees.scrollLeft = pushedTo ?? chosen.offsetLeft - (trees.clientWidth - chosen.offsetWidth) / 2;
  }
  /** Whether somebody is in the middle of something that drawing would spoil: a slider, or the name. */
  function isInUse() {
    const active = box.contains(document.activeElement) ? document.activeElement : null;
    if (active?.type === 'range') return true;
    const { id, name } = page.picture.shown();
    return active?.type === 'text' && shownId === id && active.value !== name;
  }

  // A slider was let go: now the small pictures can follow.
  box.onchange = ({ target }) => {
    if (target.type !== 'range' || !target.closest('.winding')) return;
    sliders.now();
    draw();
  };
  draw();
  const unlisten = page.listen(() => {
    // What the sliders did they show already.
    if (sliders.waits || shown === whatIsThere() || isInUse()) return;
    draw();
  });
  return () => {
    sliders.now();
    unlisten();
  };
}
