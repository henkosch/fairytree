/* The effect lab: an effect made of layers, changed while it plays.
 *
 * What it works on is always what plays (page.current()), so the 3D tree, and
 * the real one if it is on, show every change at once. It is kept as the show's
 * parameter `recipe` until it is saved as an own effect.
 */
import { BLOCKS } from '../../effects/blocks/index.js';
import { fromRecipe } from '../../effects/lib/layers.js';
import { LIMITS, MOODS, checkRecipe, compactRecipe, newLayer, settingsOf } from '../../effects/lib/recipe.js';
import { PALETTES, recolour, coloursFor } from '../../effects/recipes/palettes.js';
import { surprise } from '../../effects/recipes/surprise.js';
import { find, shows } from '../catalogue.js';
import { button, careful, el, slider } from '../dom.js';
import { has } from '../i18n.js';
import { thumb } from '../drawn.js';
import { titleOf } from '../names.js';
import { NEW } from '../recipes.js';
import { memory } from '../storage.js';

export const title = 'lab.title';

/** The recipe of a show, whether it was tuned, saved, or is one of ours; null if it is no recipe. */
const recipeOf = ({ effect, base, params }) => ({ ...effect.defaults, ...base, ...params }).recipe ?? null;
const json = JSON.stringify;
const anySeed = () => 1 + Math.floor(Math.random() * 9999);

export function open(box, { connection, page, t }) {
  let id = null, recipe = null;        // what is worked on, or null: then there is something to choose first
  let past = [], ahead = [], dragged = '';        // `dragged`: the slider or colour being changed just now
  let choosing = false, asking = false, adding = false, opened = null;     // which part of the panel is open
  let away = false;                    // something else plays now
  let surprises = anySeed();
  const said = el('p', { className: 'note', role: 'status' }), whispered = el('p', { className: 'unseen', role: 'status' });     // the second only for who cannot see a layer move

  const saved = () => (find(id)?.name && id !== NEW ? recipeOf({ effect: { defaults: {} }, base: find(id).params }) : null);
  const original = () => { const show = find(id); return recipeOf({ effect: show.effect, base: show.params }); };
  const isChanged = () => id === NEW || json(original()) !== json(recipe);
  const nameOf = layer => t(`lab.blocks.${layer.block}.name`);
  const icon = name => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), u = document.createElementNS(s.namespaceURI, 'use'); u.setAttribute('href', '#i-' + name); s.setAttribute('aria-hidden', 'true'); s.append(u); return s; };
  const iconButton = (name, label, onclick, props = {}) => { const b = el('button', { type: 'button', className: 'round', title: label, onclick, ...props }, icon(name)); b.setAttribute('aria-label', label); return b; };
  const mark = (e, focus) => { e.dataset.focus = focus; return e; };       // it gets the focus back after the panel is drawn again

  // ------------------------------------------------------------- changing it
  function show(next) {
    recipe = next; said.textContent = '';
    const params = json(next) === json(original()) ? {} : { recipe: next };
    if (page.current().id === id) page.change(params); else page.play(id, params);
    away = false;
  }
  /** One step that can be undone. While `what` is being dragged, all of it is one step. */
  function edit(next, what = '') {
    if (!what || what !== dragged) past.push(recipe);
    dragged = what; ahead = [];
    show(next);
  }
  const editLayer = (k, changes, what) => edit({ ...recipe, layers: recipe.layers.map((l, j) => (j === k ? { ...l, ...changes } : l)) }, what);
  const editLayers = layers => edit({ ...recipe, layers });
  function step(from, to) {
    if (!from.length) return;
    to.push(recipe); dragged = '';
    show(from.pop());
    if (opened !== null && opened >= recipe.layers.length) opened = null;
    draw();
  }
  /** Begins with another recipe: it plays at once, under no name of its own yet. */
  function begin(next) {
    choosing = asking = adding = false; opened = null;
    // What was worked on before can be had back with undo.
    if (recipe) past.push(recipe);
    dragged = ''; ahead = []; said.textContent = ''; id = NEW; recipe = { ...next, id: NEW };
    page.play(NEW, { recipe }); page.change({ recipe });          // the second makes this browser remember it
    draw();
  }
  const surpriseMe = () => begin(checkRecipe({ ...surprise(++surprises, t('lab.surprise_name', { n: surprises % 1000 })), id: NEW }).recipe);
  const empty = () => { begin({ id: NEW, name: t('lab.unnamed'), layers: [newLayer('background', anySeed())] }); adding = true; draw(); };

  function move(from, to) {
    if (to < 0 || to >= recipe.layers.length || to === from) return;
    const layers = [...recipe.layers], [layer] = layers.splice(from, 1);
    layers.splice(to, 0, layer);
    const order = recipe.layers.map((_, k) => k); order.splice(to, 0, ...order.splice(from, 1));
    if (opened !== null) opened = order.indexOf(opened);
    editLayers(layers);
    whispered.textContent = t('lab.moved', { name: nameOf(layer), n: layers.length - to, of: layers.length });
    draw(`grip-${to}`);
  }
  /** Dragging a layer by its handle, with a finger or the mouse. */
  function drag(e, k, row) {
    if (e.button > 0) return;
    const list = row.parentNode, handle = e.currentTarget, scroller = getComputedStyle(box.closest('.side')).overflowY === 'auto' ? box.closest('.side') : document.scrollingElement;
    // Everything folds up while a layer is moving; it stays under the finger.
    const before = row.getBoundingClientRect().top;
    list.classList.add('moving'); row.classList.add('moved');
    scroller.scrollTop += row.getBoundingClientRect().top - before;
    handle.setPointerCapture(e.pointerId);
    const follow = ev => {
      for (const other of list.children) {
        if (other === row) continue;
        const { top, height } = other.getBoundingClientRect(), after = !!(row.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING);
        if (after && ev.clientY > top + height / 2) { other.after(row); handle.setPointerCapture(e.pointerId); }
        else if (!after && ev.clientY < top + height / 2) { other.before(row); handle.setPointerCapture(e.pointerId); break; }
      }
    };
    const end = () => {
      handle.removeEventListener('pointermove', follow); handle.removeEventListener('pointerup', end); handle.removeEventListener('pointercancel', end);
      list.classList.remove('moving'); row.classList.remove('moved');
      move(k, recipe.layers.length - 1 - [...list.children].indexOf(row));
    };
    handle.addEventListener('pointermove', follow); handle.addEventListener('pointerup', end); handle.addEventListener('pointercancel', end);
  }

  // ------------------------------------------------------- the controls of a layer
  const lang = () => document.documentElement.lang;
  /** A number as people read it: 60%, 1.5×, 112. */
  function amount(d, v) {
    if (d.max === 1) return Math.round(100 * v) + '%';
    const n = v.toLocaleString(lang(), { maximumFractionDigits: 2 });
    return ['speed', 'size'].includes(d.key) ? n + '×' : n;
  }
  function choices(label, options, value, set) {
    const group = el('div', { className: 'choices' }, ...options.map(([v, text]) => { const b = button(text, () => set(v), 'chip'); b.setAttribute('aria-pressed', v === value); return mark(b, `${label}-${v}`); }));
    group.setAttribute('role', 'group'); group.setAttribute('aria-label', label);
    return group;
  }
  const palettes = (label, colours, use) => {
    const row = el('div', { className: 'palettes' }, ...PALETTES.map(p => {
      const name = t(`lab.palettes.${p.id}`), b = el('button', { type: 'button', title: name, onclick: () => use(p) }, ...colours(p).slice(0, 3).map(c => { const i = el('i'); i.style.background = c; return i; }));
      b.setAttribute('aria-label', name); return mark(b, `${label}-${p.id}`);
    }));
    row.setAttribute('role', 'group'); row.setAttribute('aria-label', label);
    return row;
  };
  function coloursOf(k, layer, d) {
    const name = t('lab.settings.colors.name'), set = colors => { editLayer(k, { colors }); draw(); };
    const swatches = layer.colors.map((c, j) => {
      const input = mark(el('input', { type: 'color', value: c }), `colour-${j}`);
      input.setAttribute('aria-label', t('lab.colour_n', { n: j + 1 }));
      input.oninput = () => { editLayer(k, { colors: recipe.layers[k].colors.map((x, i) => (i === j ? input.value : x)) }, `colour ${k} ${j}`); refresh(k); };
      input.onchange = () => { dragged = ''; };
      const one = el('span', { className: 'swatch' }, input);
      if (layer.colors.length > 1) one.append(iconButton('close', t('lab.colour_remove', { n: j + 1 }), () => set(layer.colors.filter((_, i) => i !== j)), { className: 'less' }));
      return one;
    });
    if (layer.colors.length < d.max) swatches.push(mark(iconButton('plus', t('lab.colour_add'), () => set([...layer.colors, layer.colors.at(-1)]), { className: 'round more' }), 'colour-add'));
    return el('div', {}, el('p', { className: 'what' }, name), el('div', { className: 'swatches' }, ...swatches),
      palettes(t('lab.palettes_of_layer'), p => coloursFor(p, layer.block, k === 0), p => set(coloursFor(p, layer.block, k === 0).slice(0, d.max))));
  }
  function control(k, layer, d) {
    const name = t(`lab.settings.${d.key}.name`), v = layer[d.key];
    if (d.kind === 'colors') return coloursOf(k, layer, d);
    if (d.kind === 'number') { const s = slider(name, d, v, x => amount(d, x), x => { editLayer(k, { [d.key]: x }, `${k} ${d.key}`); refresh(k); }); s.title = t(`lab.settings.${d.key}.text`); mark(s.querySelector('input'), d.key).onchange = () => { dragged = ''; }; return s; }
    const text = o => (d.key === 'blend' ? t(`lab.blends.${o}.name`) : t(`lab.options.${o}`));
    const group = el('div', {}, el('p', { className: 'what' }, name), choices(name, d.options.map(o => [o, text(o)]), v, o => { editLayer(k, { [d.key]: o }); draw(); }));
    if (d.key === 'blend') group.append(el('p', { className: 'note' }, k === 0 ? t('lab.lowest') : t(`lab.blends.${v}.text`)));
    return group;
  }

  // ------------------------------------------------------------------ pictures
  const pictures = new Map();          // a layer's row -> its small picture
  /** The layer alone, as it looks by itself. */
  const alone = layer => ({ id: NEW, name: nameOf(layer), effect: fromRecipe({ id: NEW, name: 'x', layers: [{ ...layer, blend: 'add', strength: 1, hidden: false }] }), params: {} });
  /** The controls first, then the pictures: a slow phone should not wait for them. */
  function picture(layer) { const c = el('span', { className: 'thumb' }); setTimeout(() => { if (c.isConnected) c.replaceChildren(thumb(alone(layer))); }); return c; }
  let later = 0;
  /** After a slider: the layer's picture and the head of the panel, without drawing the controls again under the finger. */
  function refresh(k) {
    clearTimeout(later);
    later = setTimeout(() => { const c = pictures.get(k), layer = recipe?.layers[k]; if (c?.isConnected && layer) c.replaceChildren(thumb(alone(layer))); }, 250);
    drawHead();
  }

  // ------------------------------------------------------------------ the parts
  /** An open layer goes to the top of the panel, so a phone shows its controls together with the tree. */
  function bring(k) { if (opened === k) box.querySelector('li.open')?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
  function layerRow(layer, k) {
    const name = nameOf(layer), isOpen = opened === k, row = el('li', { className: 'layer' + (isOpen ? ' open' : '') + (layer.hidden ? ' off' : '') });
    const grip = mark(iconButton('grip', t('lab.move', { name }), null, { className: 'round grip' }), `grip-${k}`);
    grip.onpointerdown = e => drag(e, k, row);
    // The list shows the topmost layer first.
    grip.onkeydown = e => { const by = { ArrowUp: 1, ArrowDown: -1 }[e.key]; if (by) { e.preventDefault(); move(k, k + by); } };
    const small = picture(layer); pictures.set(k, small);
    const head = mark(el('button', { type: 'button', className: 'open', onclick: () => { opened = isOpen ? null : k; adding = false; draw(); bring(k); } },
      small, el('span', {}, el('b', {}, name), el('small', {}, k === 0 ? t('lab.at_the_bottom') : t(`lab.blends.${layer.blend}.name`)))), `layer-${k}`);
    head.setAttribute('aria-expanded', isOpen);
    const eye = mark(iconButton(layer.hidden ? 'eye-off' : 'eye', t(layer.hidden ? 'lab.unhide' : 'lab.hide', { name }), () => { editLayer(k, { hidden: !layer.hidden }); draw(); }), `eye-${k}`);
    row.append(el('div', { className: 'head' }, grip, head, eye));
    if (isOpen) {
      const all = settingsOf(layer.block), own = all.filter(d => !['blend', 'strength', 'seed', 'hidden'].includes(d.key)), [blend, strength] = ['blend', 'strength'].map(key => all.find(d => d.key === key));
      const twin = layer.block === 'beat' || recipe.layers.length >= LIMITS.layers;
      row.append(el('div', { className: 'body' }, el('p', { className: 'note' }, t(`lab.blocks.${layer.block}.text`)), ...own.map(d => control(k, layer, d)), control(k, layer, strength), control(k, layer, blend),
        el('div', { className: 'row' },
          mark(button(t('lab.shuffle'), () => { editLayer(k, { seed: anySeed() }); refresh(k); }), 'shuffle'),
          el('button', { type: 'button', className: 'plain', textContent: t('lab.copy_layer'), disabled: twin, onclick: () => { opened = k + 1; editLayers([...recipe.layers.slice(0, k + 1), { ...layer, seed: anySeed() }, ...recipe.layers.slice(k + 1)]); draw(`layer-${k + 1}`); } }),
          el('button', { type: 'button', className: 'plain', textContent: t('lab.remove_layer'), disabled: recipe.layers.length < 2, onclick: () => { opened = null; editLayers(recipe.layers.filter((_, j) => j !== k)); draw(`layer-${Math.max(0, k - 1)}`); } }))));
    }
    return row;
  }
  function picker() {
    const beats = recipe.layers.some(l => l.block === 'beat');
    return el('div', { className: 'blocks' }, ...BLOCKS.map(({ id: block }) => {
      const layer = newLayer(block, anySeed()), taken = block === 'beat' && beats;
      const b = el('button', { type: 'button', disabled: taken, onclick: () => { adding = false; opened = recipe.layers.length; editLayers([...recipe.layers, layer]); draw(`layer-${opened}`); bring(opened); } },
        picture(layer), el('b', {}, t(`lab.blocks.${block}.name`)), el('small', {}, taken ? t('lab.one_beat') : t(`lab.blocks.${block}.text`)));
      return mark(b, `block-${block}`);
    }));
  }
  /** Where to begin: chance, nothing, or something that is there already. */
  function chooser() {
    const kept = memory.get('tuned')[NEW]?.recipe, go = kept && !(id === NEW && recipe) && checkRecipe(kept).recipe;
    const ready = shows().filter(s => recipeOf({ effect: s.effect, base: s.params }));
    return [el('p', { className: 'note' }, t('lab.intro')), el('div', { className: 'row' },
      mark(button(t('lab.surprise'), surpriseMe, 'plain main'), 'surprise'), button(t('lab.empty'), empty), button(t('lab.import'), importFile),
      ...(go ? [button(t('lab.go_on', { name: go.name }), () => begin(go))] : [])),
    el('h3', {}, t('lab.start_from')), el('div', { className: 'blocks' }, ...ready.map(s => el('button', { type: 'button', onclick: () => { choosing = false; page.play(s.id, memory.get('tuned')[s.id] || {}); } }, thumb(s), el('b', {}, titleOf(s.id)))))];
  }

  // -------------------------------------------------------- keeping it
  const tell = key => { said.textContent = t(key); };
  async function save(as) {
    try {
      const now = await connection.saveRecipe(as);
      asking = false; id = now;
      page.become(now);
      tell('lab.saved');
    } catch (e) { tell('lab.not_saved'); }
    draw();
  }
  function saveForm() {
    let mood = recipe.mood ?? '';
    const input = mark(el('input', { type: 'text', value: id === NEW || saved() ? recipe.name : titleOf(id), maxLength: LIMITS.name, enterKeyHint: 'done', required: true }), 'name');
    input.setAttribute('aria-label', t('lab.name'));
    const moods = el('div');
    const drawMoods = () => moods.replaceChildren(choices(t('lab.mood'), [['', t('ui.mood_all')], ...MOODS.map(m => [m, t(`ui.mood_${m}`)])].map(([v, text]) => [v, v ? text : t('lab.any_mood')]), mood, v => { mood = v; drawMoods(); }));
    drawMoods();
    const form = el('form', { className: 'savebox', onsubmit: e => { e.preventDefault(); const { mood: was, id: old, ...rest } = recipe; if (input.value.trim()) save({ ...rest, name: input.value, ...(mood && { mood }) }); } },
      el('label', {}, el('span', { className: 'what' }, t('lab.name')), input), el('p', { className: 'what' }, t('lab.mood')), moods,
      el('div', { className: 'row' }, el('button', { className: 'plain main', textContent: t('lab.save') }), button(t('lab.cancel'), () => { asking = false; draw('save'); })));
    return form;
  }
  function exportFile() {
    const file = new Blob([json(compactRecipe(recipe), null, 2) + '\n'], { type: 'application/json' }), url = URL.createObjectURL(file);
    el('a', { href: url, download: (recipe.name.normalize('NFD').replace(/[^\w]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'effect') + '.json' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  function importFile() {
    const input = el('input', { type: 'file', accept: '.json,application/json' });
    input.onchange = async () => {
      const file = input.files[0];
      if (!file) return;
      const { recipe: good, problems } = checkRecipe(file.size > 10 * LIMITS.text ? ' '.repeat(LIMITS.text + 1) : await file.text());
      if (good) return begin(good);
      said.replaceChildren(t('lab.import_failed'), ...problems.map(p => el('span', { className: 'line' }, t(`lab.problems.${p.problem}`, { ...p, setting: has(`lab.settings.${p.setting}.name`) ? t(`lab.settings.${p.setting}.name`) : p.setting }))));
    };
    input.click();
  }
  function more() {
    const own = saved(), items = [button(t('lab.new'), () => { choosing = true; draw(); })];
    if (own) items.push(button(t('lab.save_copy'), () => { asking = true; draw('name'); }));
    items.push(button(t('lab.export'), exportFile), button(t('lab.import'), importFile));
    if (id !== NEW && isChanged()) items.push(button(t('lab.start_over'), () => { edit(original()); draw(); }));
    if (own) items.push(careful(t('lab.remove'), t('lab.sure'), async () => { try { await connection.remove(id); tell('lab.removed'); } catch (e) { tell('lab.not_saved'); } }));
    return el('details', { open: moreOpen, ontoggle: e => { moreOpen = e.target.open; } }, el('summary', {}, t('lab.more')), el('div', { className: 'row' }, ...items));
  }
  let moreOpen = false;

  // ---------------------------------------------------------------- all of it
  const head = el('div', { className: 'labbar' }), body = el('div');
  function drawHead() {
    if (!recipe || choosing) return head.replaceChildren();
    const undo = mark(iconButton('undo', t('lab.undo'), () => step(past, ahead), { disabled: !past.length }), 'undo'), redo = mark(iconButton('redo', t('lab.redo'), () => step(ahead, past), { disabled: !ahead.length }), 'redo');
    const keep = mark(button(t('lab.save'), () => { if (saved()) save({ ...recipe, id }); else { asking = !asking; draw('name'); } }, 'plain main'), 'save');
    keep.disabled = !isChanged();
    head.replaceChildren(undo, redo, mark(iconButton('dice', t('lab.surprise'), surpriseMe), 'surprise'), el('span', { className: 'space' }), keep);
  }
  function draw(focus = document.activeElement?.dataset.focus) {
    pictures.clear();
    drawHead();
    if (!recipe || choosing) body.replaceChildren(...(choosing ? [button(t('lab.cancel'), () => { choosing = false; draw(); })] : []), ...chooser());
    else {
      const full = recipe.layers.length >= LIMITS.layers;
      const add = mark(el('button', { type: 'button', className: 'plain add', disabled: full, onclick: () => { adding = !adding; opened = null; draw(); } }, icon('plus'), full ? t('lab.full', { max: LIMITS.layers }) : t('lab.add')), 'add');
      add.setAttribute('aria-expanded', adding);
      body.replaceChildren(
        ...(away ? [el('div', { className: 'away' }, el('p', {}, t('lab.away')), button(t('lab.back', { name: recipe.name }), () => { show(recipe); draw(); }))] : []),
        ...(asking ? [saveForm()] : []),
        el('p', { className: 'playing' }, find(id)?.name || id === NEW ? recipe.name : titleOf(id)),
        add, ...(adding ? [picker()] : []),
        el('ol', { className: 'layers' }, ...recipe.layers.map(layerRow).reverse()),
        el('h3', {}, t('lab.palettes_title')), palettes(t('lab.palettes_title'), p => p.main, p => { edit(checkRecipe(recolour(recipe, p)).recipe ?? recipe); draw(); }),
        more());
    }
    if (focus) box.querySelector(`[data-focus="${CSS.escape(focus)}"]`)?.focus({ preventScroll: focus !== 'name' });
  }

  /** What plays was changed elsewhere: by a card, another phone, or the favourites taking turns. */
  function follow(now) {
    const theirs = recipeOf(now);
    if (!theirs) { if (recipe) away = true; return draw(); }
    if (now.id === id && json(theirs) === json(recipe)) { away = false; return draw(); }
    // Saved, or removed, but still the same picture: what can be undone stays.
    if (json(theirs.layers) !== json(recipe?.layers)) { past = []; ahead = []; opened = null; asking = false; }
    id = now.id; recipe = theirs; away = false;
    draw();
  }
  const keys = e => {
    if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z' || /^(text|file)$/.test(e.target.type)) return;
    e.preventDefault();
    if (e.shiftKey) step(ahead, past); else step(past, ahead);
  };
  document.addEventListener('keydown', keys);
  box.replaceChildren(head, said, whispered, body);
  const first = page.current();
  if (recipeOf(first)) { id = first.id; recipe = recipeOf(first); }
  draw();
  const unwatch = page.watch(follow);
  return () => { unwatch(); clearTimeout(later); document.removeEventListener('keydown', keys); };
}
