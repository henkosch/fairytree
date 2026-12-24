/* The list of the layers, the topmost first, with the controls of the one that is
 * open; and the building blocks to choose from for another one.
 */
import { BLOCKS } from '../../../effects/engine/blocks/index.js';
import { LIMITS, newLayer, settingsOf } from '../../../effects/engine/recipes/recipe.js';
import { button, el, icon, iconButton } from '../../ui/dom.js';
import { t } from '../../ui/i18n.js';
import { keyed, removing } from '../../ui/rebuild.js';
import { openControls } from './controls.js';
import { dragRow } from './dragging.js';
import { openPictures, pictureOf } from './pictures.js';

/** Another arrangement of the same: every layer has its seed. */
export const anySeed = () => 1 + Math.floor(Math.random() * 9999);
/** Every layer has these besides those of its block; they stand below them, or have a button. */
const COMMON = ['blend', 'strength', 'seed', 'hidden'];
/** Only one layer can be a beat: two would flash. */
const ONLY_ONE = 'beat';
const nameOf = layer => t(`lab.blocks.${layer.block}.name`);

/** `bench` is what the lab works on (workbench.js). `say(text, ...buttons)` tells something in the panel,
 * `whisper(text)` only to who cannot see it; `redraw(key)` draws the panel anew and gives the control with that
 * key the focus; `moved()` is called while a slider is moved; `undo()` takes the last step back. */
export function openLayers({ bench, list, say, whisper, redraw, moved, undo }, { open = null } = {}) {
  let isAdding = false; // whether the building blocks are shown
  const pictures = openPictures();
  const layers = () => bench.now.recipe.layers;
  const control = openControls({
    bench,
    redraw,
    moved(k) {
      pictures.refresh(k, () => bench.now.recipe?.layers[k]);
      moved();
    },
  });

  /** An open layer goes to the top of the panel, so a phone shows its controls together with the tree. */
  function bringOpen() {
    list().querySelector('li.open')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  function insert(at, layer) {
    open = at;
    isAdding = false;
    bench.editLayers([...layers().slice(0, at), layer, ...layers().slice(at)]);
    redraw(`layer-${at}`);
  }
  function remove(k) {
    const name = nameOf(layers()[k]);
    // An effect without layers would be dark, and could not be saved.
    if (layers().length < 2) return say(t('lab.last_layer'));
    if (open === k) open = null;
    else if (open > k) open--;
    bench.editLayers(layers().filter((_, j) => j !== k));
    redraw(`layer-${Math.max(0, k - 1)}`);
    say(t('lab.layer_removed', { name }), button(t('lab.undo'), undo));
  }
  function move(from, to) {
    if (to < 0 || to >= layers().length || to === from) return;
    const next = [...layers()];
    const [layer] = next.splice(from, 1);
    const opened = layers()[open];
    next.splice(to, 0, layer);
    if (opened) open = next.indexOf(opened);
    bench.editLayers(next);
    whisper(t('lab.moved', { name: nameOf(layer), n: next.length - to, of: next.length }));
    redraw(`grip-${to}`);
  }

  function grip(k, layer) {
    const handle = iconButton('grip', t('lab.move', { name: nameOf(layer) }), null, { className: 'round grip' });
    handle.onpointerdown = event => dragRow(event, handle.closest('li'), at => move(k, layers().length - 1 - at));
    handle.onkeydown = event => {
      const by = { ArrowUp: 1, ArrowDown: -1 }[event.key];
      if (!by) return;
      event.preventDefault();
      move(k, k + by);
    };
    return keyed(`grip-${k}`, handle);
  }
  function title(k, layer) {
    const meets = k === 0 ? t('lab.at_the_bottom') : t(`lab.blends.${layer.blend}.name`);
    const words = el('span', {}, el('b', {}, nameOf(layer)), el('small', {}, meets));
    const opener = el('button', { type: 'button', className: 'open', onclick: toggle }, pictures.make(k, layer), words);
    opener.setAttribute('aria-expanded', open === k);
    function toggle() {
      open = open === k ? null : k;
      isAdding = false;
      say();
      redraw();
      if (open !== null) bringOpen();
    }
    return keyed(`layer-${k}`, opener);
  }
  function eye(k, { hidden, ...layer }) {
    function toggle() {
      bench.editLayer(k, { hidden: !hidden });
      redraw();
    }
    const label = t(hidden ? 'lab.unhide' : 'lab.hide', { name: nameOf(layer) });
    return keyed(`eye-${k}`, iconButton(hidden ? 'eye-off' : 'eye', label, toggle));
  }
  function controlsOf(k, layer) {
    const all = settingsOf(layer.block);
    const common = key =>
      control(
        k,
        layer,
        all.find(one => one.key === key),
      );
    const own = all.filter(one => !COMMON.includes(one.key)).map(one => control(k, layer, one));
    const shuffle = button(t('lab.shuffle'), () => {
      bench.editLayer(k, { seed: anySeed() });
      pictures.refresh(k, () => bench.now.recipe?.layers[k]);
      moved();
    });
    const copy = button(t('lab.copy_layer'), () => insert(k + 1, { ...layer, seed: anySeed() }));
    copy.disabled = layer.block === ONLY_ONE || layers().length >= LIMITS.layers;
    return el(
      'div',
      { className: 'body' },
      el('p', { className: 'note' }, t(`lab.blocks.${layer.block}.text`)),
      ...own,
      common('strength'),
      common('blend'),
      el('div', { className: 'row' }, keyed('shuffle', shuffle), copy),
    );
  }
  function row(layer, k) {
    const isOpen = open === k;
    const bin = iconButton('bin', t('lab.delete_it', { name: nameOf(layer) }), () => remove(k));
    const head = el(
      'div',
      { className: 'head' },
      grip(k, layer),
      title(k, layer),
      eye(k, layer),
      removing(`bin-${k}`, bin),
    );
    const className = ['layer', isOpen && 'open', layer.hidden && 'off'].filter(Boolean).join(' ');
    return el('li', { className }, head, isOpen ? controlsOf(k, layer) : null);
  }

  function blockButton({ id }) {
    const layer = newLayer(id, anySeed());
    const isTaken = id === ONLY_ONE && layers().some(one => one.block === ONLY_ONE);
    function add() {
      insert(layers().length, layer);
      bringOpen();
    }
    const text = t(isTaken ? 'lab.one_beat' : `lab.blocks.${id}.text`);
    const choice = el(
      'button',
      { type: 'button', disabled: isTaken, onclick: add },
      pictureOf(layer),
      el('b', {}, nameOf(layer)),
      el('small', {}, text),
    );
    return keyed(`block-${id}`, choice);
  }
  function adder() {
    const isFull = layers().length >= LIMITS.layers;
    function toggle() {
      isAdding = !isAdding;
      open = null;
      redraw();
    }
    const text = isFull ? t('lab.full', { max: LIMITS.layers }) : t('lab.add');
    const add = el(
      'button',
      { type: 'button', className: 'plain add', disabled: isFull, onclick: toggle },
      icon('plus'),
      text,
    );
    add.setAttribute('aria-expanded', isAdding);
    return keyed('add', add);
  }

  return {
    /** Which layer is open, by its number, or null. */
    get open() {
      return open;
    },
    /** Shows the building blocks. */
    startAdding() {
      isAdding = true;
    },
    /** Another recipe is worked on. */
    fold() {
      open = null;
      isAdding = false;
    },
    /** The open one may be gone after an undo. */
    keepInside() {
      if (open >= layers().length) open = null;
    },
    draw: () => [
      adder(),
      isAdding ? el('div', { className: 'blocks' }, ...BLOCKS.map(blockButton)) : null,
      el('ol', { className: 'layers' }, ...layers().map(row).reverse()),
    ],
    close: pictures.close,
  };
}
