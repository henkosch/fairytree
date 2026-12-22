/* The tree on the screen: which one the 3D picture shows, which kind of fir it
 * is, and how light the room is. It lies on the picture: first a row of trees to
 * choose from, and the rest behind "Details". Only a picture: the real tree, its strings and
 * its map are the business of the setup and the scan.
 */
import { button, el, refill, slider, toggle } from '../dom.js';
import { KINDS, pictureOf } from '../screen.js';
import { memory } from '../storage.js';
import { MOST_LEDS, RANGES, READY, asOwn, mostLeds, readyTree, tidyOwn } from '../../trees/ready.js';
import { sketch } from './tree/sketch.js';
import { wholeHeight } from '../tree3d/size.js';

export const title = 'tree.title';

const NAMES = { living: 'tree.living', parker: 'tree.parker', slim: 'tree.slim', wide: 'tree.wide', small: 'tree.small', big: 'tree.big', stacked: 'tree.stacked', top: 'tree.top', loose: 'tree.loose', dense: 'tree.dense', spiral: 'tree.spiral' };
const FIRS = { nordmann: 'tree.fir_nordmann', slim: 'tree.fir_slim', spruce: 'tree.fir_spruce', none: 'tree.fir_none' };
const drawn = new Map();                 // the small pictures, by what is on them: the panel is drawn often
let details = false;                     // whether they are open, until the page is loaded again
const SOON_MS = 150;                     // while a slider moves, a new tree not more often than this

export function open(box, { connection, view, page, t }) {
  const section = (key, ...children) => el('section', {}, el('h3', {}, t(key)), ...children);
  const number = (v, digits = 1) => v.toLocaleString(document.documentElement.lang, { maximumFractionDigits: digits });
  let shown = '', timer = 0, wanted = null, along = null;      // `along`: how far the row of trees is pushed
  /** One's own tree goes on with the fir that stood there before. */
  const ownTree = own => { const now = page.shown3d(), { kind } = pictureOf(now).looks; return { tree: 'own', own, ...(now.tree !== 'own' && kind !== 'nordmann' && { fir: kind }) }; };
  const put = changes => { clearTimeout(timer); timer = 0; wanted = null; page.show3d(changes); };
  /** The sliders: at once for the first move, then at a pace a phone can follow. */
  function follow(own) {
    const first = !timer; wanted = own;
    if (first) timer = setTimeout(function next() { timer = 0; if (wanted) { const changes = ownTree(wanted); wanted = null; page.show3d(changes); } }, SOON_MS);
  }

  function choices(now, mine) {
    const own = now.own ?? asOwn(now.tree);
    const pictures = [...(mine ? [['mine', { layout: mine }, 'tree.mine']] : []), ...Object.keys(READY).map(id => [id, readyTree(id), NAMES[id]]), ['own', readyTree('own', own), 'tree.own']];
    // Without lights of somebody's own the page's tree is the measured one.
    const current = now.tree ?? (mine ? 'mine' : 'living');
    return el('div', { className: 'shapes', role: 'group', onscroll: e => { along = e.target.scrollLeft; } }, ...pictures.map(([id, one, name]) => {
      const sizes = one.layout.strings.map(s => s.points.length), alike = sizes.every(n => n === sizes[0]);
      const b = el('button', { type: 'button', onclick: () => put(id === 'own' ? ownTree(own) : { tree: id === 'mine' || (id === 'living' && !mine) ? null : id }) },
        picture(id, one, now.fir ?? one.fir ?? 'nordmann'), el('b', {}, t(name)), el('small', {}, t('tree.lights', { n: alike && sizes.length > 1 ? `${sizes.length} × ${sizes[0]}` : sizes.join(' + ') })));
      b.setAttribute('aria-pressed', id === current);
      return b;
    }));
  }
  function picture(id, one, kind) {
    const known = drawn.get(id), key = id === 'own' || id === 'mine' ? kind + JSON.stringify(one) : kind;
    if (known?.key !== key) drawn.set(id, { key, canvas: sketch(one, kind) });
    return drawn.get(id).canvas;
  }
  function choice(options, now, set) {
    return el('div', { className: 'choices' }, ...options.map(([value, key]) => { const b = button(t(key), () => set(value), 'chip'); b.setAttribute('aria-pressed', value === now); return b; }));
  }
  /** Somebody's own, beginning with the tree that is there. */
  function winding(now) {
    let own = now.tree === 'own' ? tidyOwn(now.own) : asOwn(now.tree);
    const parts = {}, change = (key, v) => { own = tidyOwn({ ...own, [key]: v }); follow(own); };
    const one = (key, name, say) => { const [min, max, step] = RANGES[key]; return parts[key] = slider(t(name), { min, max, step }, own[key], say, v => { change(key, v); if (key === 'strings') fit(); }); };
    const say = v => number(v);
    /** More strings, fewer LEDs on each: all together there is an end. */
    function fit() {
      const input = parts.leds.querySelector('input');
      input.max = mostLeds(own.strings); input.value = own.leds;
      parts.leds.querySelector('output').textContent = say(own.leds);
      parts.together.hidden = own.strings < 2;
      parts.turns.querySelector('span').textContent = t(own.stacked && own.strings > 1 ? 'tree.turns_all' : 'tree.turns');
    }
    const pick = (key, name, options) => el('fieldset', { className: 'pick-one' }, el('legend', {}, t(name)), choice(options, own[key], v => { change(key, v); put(ownTree(own)); }));
    const all = [one('strings', 'tree.strings', say), one('leds', 'tree.leds', say), one('turns', 'tree.turns', say),
      one('height', 'tree.height', v => t('tree.metres', { n: number(wholeHeight(v)) })), one('width', 'tree.width', v => Math.round(100 * v) + '%'),
      pick('from', 'tree.from', [['bottom', 'tree.from_bottom'], ['top', 'tree.from_top']]), pick('clockwise', 'tree.way', [[true, 'tree.left'], [false, 'tree.right']]),
      parts.together = pick('stacked', 'tree.together', [[false, 'tree.beside'], [true, 'tree.above']]),
      toggle(t('tree.regular'), own.regular, regular => { change('regular', regular); put(ownTree(own)); }),
      // Where nothing is left to chance there is no other arrangement.
      ...(own.regular ? [] : [el('div', { className: 'row' }, button(t('tree.shuffle'), () => { change('seed', 1 + Math.floor(Math.random() * RANGES.seed[1])); put(ownTree(own)); }))])];
    fit();
    const made = section('tree.winding', el('p', { className: 'note' }, t('tree.winding_note', { most: number(MOST_LEDS) })), ...all);
    made.className = 'winding';
    return made;
  }
  /** How light the room is on this screen. */
  function room(kind) {
    const look = { walls: 1, room: 1, fir: 1, ...memory.get('look') };
    return section('tree.room', ...[['walls', 'tree.walls', 0, 3], ['room', 'tree.around', 0, 20], ...(kind === 'none' ? [] : [['fir', 'tree.solid', 0.05, 1]])].map(([key, name, min, max]) =>
      slider(t(name), { min, max, step: 0.05 }, look[key], v => Math.round(100 * v) + '%', v => { look[key] = v; memory.set({ look: { ...look } }); view.look(look); })));
  }

  async function draw() {
    const now = page.shown3d(), { kind } = pictureOf(now).looks, own = page.state()?.set_up, mine = own ? await page.myLayout() : null;
    shown = JSON.stringify([now, own]);
    if (!box.isConnected) return;
    const real = connection.can.setup ? [el('p', { className: 'note' }, t('tree.real')), el('div', { className: 'row' }, button(t('setup.title'), () => page.open('setup')), ...(own ? [button(t('scan.title'), () => page.open('scan'))] : []))] : [];
    const row = choices(now, mine), more = el('details', { className: 'more-tree', open: details, ontoggle: () => { details = more.open; if (more.open) more.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } }, el('summary', {}, t('tree.details')), el('p', { className: 'note' }, t('tree.what')),
      section('tree.fir', choice(KINDS.map(k => [k, FIRS[k]]), kind, fir => put({ fir })), ...(kind === 'none' ? [] : [toggle(t('tree.baubles'), now.baubles, baubles => put({ baubles }))])),
      winding(now), room(kind), ...real);
    refill(box, row, more);
    // The chosen one in sight; after that the row stays where it was pushed to.
    const chosen = row.querySelector('[aria-pressed=true]');
    row.scrollLeft = along ?? chosen.offsetLeft - (row.clientWidth - chosen.offsetWidth) / 2;
  }
  // A slider was let go: now the small pictures can follow.
  box.onchange = e => { if (e.target.type === 'range' && e.target.closest('.winding')) { if (wanted) put(ownTree(wanted)); draw(); } };
  draw();
  return page.listen(() => {
    // What the sliders did they show already.
    if (timer || shown === JSON.stringify([page.shown3d(), page.state()?.set_up])) return;
    if (box.contains(document.activeElement) && document.activeElement.type === 'range') return;
    draw();
  });
}
