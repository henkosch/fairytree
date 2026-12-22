/* The effect lab: an effect made of layers, changed while it plays.
 *
 * Every change shows at once on the 3D tree, and on the real one if it is on: the
 * recipe is the show's parameter `recipe` until it is saved as an own effect.
 * It has two levels: the list of one's own effects, and one level in the one that
 * is being worked on. One of ours is never changed: the first change makes it an
 * effect of one's own.
 * When something else is played, by another phone or the favourites taking turns,
 * the lab keeps its work and says so; only its person decides what comes next.
 */
import { BLOCKS } from '../../effects/blocks/index.js';
import { fromRecipe } from '../../effects/lib/layers.js';
import { LIMITS, MOODS, checkRecipe, compactRecipe, newLayer, settingsOf } from '../../effects/lib/recipe.js';
import { PALETTES, recolour, coloursFor } from '../../effects/recipes/palettes.js';
import { surprise } from '../../effects/recipes/surprise.js';
import { find, shows } from '../catalogue.js';
import { button, careful, el, icon, iconButton, slider } from '../dom.js';
import { changesTo, dropDraft, drafts, forget, keepChanges, keepDraft, newDraft, ownWork, touch } from '../drafts.js';
import { flashes } from '../flashing.js';
import { has } from '../i18n.js';
import { thumb } from '../drawn.js';
import { titleOf } from '../names.js';
import { freeName, ownRow } from '../own-list.js';
import { NEW } from '../recipes.js';

export const title = 'lab.title';

/** The recipe of a show, whether it was tuned, saved, or is one of ours; null if it is no recipe. */
const recipeOf = ({ effect, base, params }) => ({ ...effect.defaults, ...base, ...params }).recipe ?? null;
const json = JSON.stringify;
const anySeed = () => 1 + Math.floor(Math.random() * 9999);

/** Where the lab was when it was closed: { id, recipe, draft, past, ahead, opened, asking }; at the list `recipe` is null. */
let left = null;

export function open(box, { connection, page, t, again, playing }) {
  let id = null, recipe = null;        // what is worked on, or null: then the list is there to choose from
  let draft = null;               // the key in drafts.js of an unsaved one that was changed
  let fresh = '';                      // for one that nobody has changed yet, so it is not kept: 'chance' made it, or it is 'empty'
  let past = [], ahead = [], dragged = '';        // each { id, draft, recipe, fresh }; `dragged`: the slider or colour being changed just now
  let asking = null, adding = false, opened = null;     // which part of the panel is open; `asking`: the name and mood in the form, and `keep`, the id it is saved under
  let away = false, refused = false;   // something else plays now; or what is here must not, for it would flash
  let changed = false;                 // as it was drawn last: whether there is something to save
  let own = false, closed = false;     // `own`: the lab itself is playing something just now
  let surprises = anySeed();
  const said = el('div', { className: 'said', role: 'status' }), whispered = el('p', { className: 'unseen', role: 'status' });     // the second only for who cannot see a layer move

  const saved = () => (find(id)?.name && id !== NEW ? recipeOf({ effect: { defaults: {} }, base: find(id).params }) : null);
  const original = () => { const show = find(id); return recipeOf({ effect: show.effect, base: show.params }); };
  const isChanged = () => id === NEW || json(original()) !== json(recipe);
  const workName = () => (find(id)?.name || id === NEW ? recipe.name : titleOf(id));
  const nameOf = layer => t(`lab.blocks.${layer.block}.name`);
  const mark = (e, focus) => { e.dataset.focus = focus; return e; };       // it gets the focus back after the panel is drawn again

  // ------------------------------------------------------------- changing it
  const mine = f => { own = true; try { return f(); } finally { own = false; } };
  const here = () => ({ id, draft, recipe, fresh });
  function show(next) {
    recipe = next; say(); away = refused = false;
    body.querySelector('.away')?.remove();
    if (id === NEW && !fresh) keepDraft(draft ??= newDraft(), next);
    const params = json(next) === json(original()) ? {} : { recipe: next };
    if (page.current().id === id) return mine(() => page.change(params));
    // It may not be played when it flashes and nothing may.
    mine(() => page.play(id, params)).then(played => { if (!played && recipe === next && !closed) { away = refused = true; draw(); } });
  }
  /** One step that can be undone. While `what` is being dragged, all of it is one step. */
  function edit(next, what = '') {
    if (!what || what !== dragged) past.push(here());
    dragged = what; ahead = []; fresh = '';
    if (id !== NEW && !saved()) { next = { ...next, id: NEW, name: freeName(titleOf(id), [titleOf(id), ...ownWork().map(one => one.name)]) }; id = NEW; draft = null; ours?.remove(); }
    show(next);
  }
  const editLayer = (k, changes, what) => edit({ ...recipe, layers: recipe.layers.map((l, j) => (j === k ? { ...l, ...changes } : l)) }, what);
  const editLayers = layers => edit({ ...recipe, layers });
  function step(from, to) {
    if (!from.length) return;
    to.push(here()); dragged = ''; asking = null;
    const back = from.pop();
    // Undone to where it was not there yet: it comes back with "redo".
    if (draft && draft !== back.draft) dropDraft(draft);
    id = find(back.id) ? back.id : NEW; ({ draft, fresh } = back);
    show(back.recipe);
    if (opened !== null && opened >= recipe.layers.length) opened = null;
    draw();
  }
  /** Begins with another recipe: it plays at once. One surprise after the other can be undone. */
  function begin(next, { key = null, as = '', instead = false } = {}) {
    if (fresh !== 'chance') past = []; else if (!instead) past.push(here());
    adding = false; asking = opened = null;
    dragged = ''; ahead = []; id = NEW; draft = key; fresh = as;
    show({ ...next, id: NEW });
    draw();
  }
  /** One in fifty flashes. Nobody asked for that: another one takes its place. */
  async function surpriseMe() {
    for (let instead = false; ; instead = true) {
      begin(checkRecipe({ ...surprise(++surprises, t('lab.surprise_name', { n: surprises % 1000 })), id: NEW }).recipe, { as: 'chance', instead });
      const now = recipe;
      if (!await flashes(fromRecipe(now), {}, 20) || recipe !== now || closed) return;
    }
  }
  /** Works on what plays. */
  function adopt(show) {
    refused = false;
    ({ id } = show); recipe = recipeOf(show);
    draft = id === NEW ? drafts().find(d => json(d.recipe) === json(recipe))?.key ?? null : null;
    past = []; ahead = []; dragged = ''; asking = opened = null; adding = away = false; fresh = '';
    say();
  }
  /** The work goes on under another id, and all that can be undone goes along:
   * undo never leads out of it, not to the template either that it was made from. */
  function rename(next) {
    if (draft) dropDraft(draft);
    const { name, mood } = recipe, of = e => checkRecipe({ layers: e.recipe.layers, id: next, name, ...(mood && { mood }) }).recipe, others = list => list.findLastIndex(e => e.fresh === 'chance');
    id = next; draft = next === NEW ? newDraft() : null; recipe = of({ recipe });
    // Other surprises are not this one.
    past = fresh === 'chance' ? [] : past.slice(Math.max(0, others(past))); ahead = ahead.slice(others(ahead) + 1); fresh = '';
    [past, ahead] = [past, ahead].map(list => list.map(e => ({ id, draft, recipe: of(e), fresh })));
    if (draft) keepDraft(draft, recipe);
  }
  const empty = () => { begin({ id: NEW, name: free(t('lab.unnamed')), layers: [newLayer('background', anySeed())] }, { as: 'empty' }); adding = true; draw(); };
  const free = name => freeName(name, ownWork().map(one => one.name));

  /** Back to the list. What was worked on is kept: as a draft, or as changes to what is saved. */
  function toList() {
    if (!recipe) return;                 // it was deleted, and the list is there already
    const focus = `own-${draft ?? id}`;
    id = recipe = draft = null; past = []; ahead = []; asking = opened = null; templatesOpen = adding = away = refused = false; fresh = '';
    say(); draw(focus);
  }
  function remove(k) {
    const layer = recipe.layers[k], name = nameOf(layer);
    // An effect without layers would be dark, and could not be saved.
    if (recipe.layers.length < 2) return say(t('lab.last_layer'));
    if (opened !== null) opened = opened === k ? null : opened - (opened > k);
    editLayers(recipe.layers.filter((_, j) => j !== k));
    draw(`layer-${Math.max(0, k - 1)}`);
    say(t('lab.layer_removed', { name }), button(t('lab.undo'), () => step(past, ahead)));
  }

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
  function picture(show) { const c = el('span', { className: 'thumb' }); setTimeout(() => { if (c.isConnected) c.replaceChildren(thumb(show)); }); return c; }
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
    const small = picture(alone(layer)); pictures.set(k, small);
    const head = mark(el('button', { type: 'button', className: 'open', onclick: () => { opened = isOpen ? null : k; adding = false; say(); draw(); bring(k); } },
      small, el('span', {}, el('b', {}, name), el('small', {}, k === 0 ? t('lab.at_the_bottom') : t(`lab.blends.${layer.blend}.name`)))), `layer-${k}`);
    head.setAttribute('aria-expanded', isOpen);
    const eye = mark(iconButton(layer.hidden ? 'eye-off' : 'eye', t(layer.hidden ? 'lab.unhide' : 'lab.hide', { name }), () => { editLayer(k, { hidden: !layer.hidden }); draw(); }), `eye-${k}`);
    const bin = mark(iconButton('bin', t('lab.delete_it', { name }), () => remove(k)), `bin-${k}`);
    row.append(el('div', { className: 'head' }, grip, head, eye, bin));
    if (isOpen) {
      const all = settingsOf(layer.block), own = all.filter(d => !['blend', 'strength', 'seed', 'hidden'].includes(d.key)), [blend, strength] = ['blend', 'strength'].map(key => all.find(d => d.key === key));
      const twin = layer.block === 'beat' || recipe.layers.length >= LIMITS.layers;
      row.append(el('div', { className: 'body' }, el('p', { className: 'note' }, t(`lab.blocks.${layer.block}.text`)), ...own.map(d => control(k, layer, d)), control(k, layer, strength), control(k, layer, blend),
        el('div', { className: 'row' },
          mark(button(t('lab.shuffle'), () => { editLayer(k, { seed: anySeed() }); refresh(k); }), 'shuffle'),
          el('button', { type: 'button', className: 'plain', textContent: t('lab.copy_layer'), disabled: twin, onclick: () => { opened = k + 1; editLayers([...recipe.layers.slice(0, k + 1), { ...layer, seed: anySeed() }, ...recipe.layers.slice(k + 1)]); draw(`layer-${k + 1}`); } }))));
    }
    return row;
  }
  function picker() {
    const beats = recipe.layers.some(l => l.block === 'beat');
    return el('div', { className: 'blocks' }, ...BLOCKS.map(({ id: block }) => {
      const layer = newLayer(block, anySeed()), taken = block === 'beat' && beats;
      const b = el('button', { type: 'button', disabled: taken, onclick: () => { adding = false; opened = recipe.layers.length; editLayers([...recipe.layers, layer]); draw(`layer-${opened}`); bring(opened); } },
        picture(alone(layer)), el('b', {}, t(`lab.blocks.${block}.name`)), el('small', {}, taken ? t('lab.one_beat') : t(`lab.blocks.${block}.text`)));
      return mark(b, `block-${block}`);
    }));
  }
  // ------------------------------------------------------- the list of one's own
  let templatesOpen = false, listed = '';
  const now = () => json(ownWork().map(({ id, key, name, unsaved }) => [id, key, name, unsaved]));
  function list() {
    const mine = ownWork(), current = page.current(), plays = recipeOf(current);
    listed = now();
    const isPlaying = one => one.id === current.id && (one.id !== NEW || json(one.recipe) === json(plays));
    const templates = el('details', { className: 'templates', open: templatesOpen, ontoggle: () => { templatesOpen = templates.open; } }, el('summary', {}, t('lab.templates')), el('p', { className: 'note' }, t('lab.templates_note')),
      el('div', { className: 'blocks' }, ...shows().filter(s => !s.name && recipeOf({ effect: s.effect, base: s.params })).map(s => el('button', { type: 'button', onclick: () => take(s.id) }, thumb(s), el('b', {}, titleOf(s.id))))));
    const showTemplates = () => { templates.open = true; templates.scrollIntoView({ block: 'start', behavior: 'smooth' }); };
    const rows = some => el('ul', { className: 'layers' }, ...some.map(one => ownRow({
      id: one.key ?? one.id, name: one.name, picture: picture({ id: NEW, name: one.name, effect: fromRecipe({ ...one.recipe, id: NEW }), params: {} }),
      note: one.recipe.layers.map(nameOf).reverse().join(', '), unsaved: one.unsaved === 'changed' && t('lab.unsaved_changes'), playing: isPlaying(one),
      open: () => (one.key ? begin(one.recipe, { key: one.key }) : take(one.id)), copy: () => copy(one), remove: () => removeOwn(one) }, t)));
    const [kept, waiting] = [mine.filter(one => !one.key), mine.filter(one => one.key)];
    return [...(mine.length ? [] : [el('p', { className: 'note' }, t('lab.intro'))]),
      el('h3', {}, t('lab.new')), el('div', { className: 'row ways' }, mark(button(t('lab.empty'), empty), 'empty'), mark(button(t('lab.surprise'), surpriseMe), 'surprise'), button(t('lab.from_template'), showTemplates)),
      el('h3', {}, t('lab.mine')), kept.length ? rows(kept) : el('p', { className: 'note' }, t(waiting.length ? 'lab.none_saved' : 'lab.none')),
      ...(waiting.length ? [el('h3', {}, t('lab.unsaved')), rows(waiting), el('div', { className: 'row clear' }, careful(t('lab.clear'), t('lab.clear_sure'), () => { for (const { key } of waiting) dropDraft(key); say(); draw(); }))] : []),
      el('p', { className: 'note others' }, t('lab.others')),
      templates, el('div', { className: 'row' }, button(t('lab.import'), importFile))];
  }
  /** Works on one that is there already. */
  async function take(wanted) {
    if (await mine(() => page.play(wanted, changesTo(wanted) || {})) === false || closed) return;
    adopt(page.current()); draw();
  }
  /** Of what is saved a saved one, of a draft another draft. */
  async function copy({ key, recipe: one }) {
    const { id: of, ...rest } = one, next = { ...rest, name: free(one.name) };
    let made = newDraft();
    if (key) keepDraft(made, { ...next, id: NEW });
    else try { made = await connection.saveRecipe(next); touch(made); } catch (e) { return tell('lab.not_saved'); }
    if (closed || recipe) return;
    draw(`own-${made}`); say(t('lab.copied', { name: next.name }));
  }
  /** The list, or the editor, has asked whether it is meant; and it can still be undone. */
  async function removeOwn({ id: which, key, name, recipe: one }) {
    const current = page.current(), plays = which === current.id && (which !== NEW || json(recipeOf(current)) === json(one));
    const changes = changesTo(which), { id: old, ...rest } = key ? one : find(which).params.recipe, { groups = [], timetable } = page.state() ?? {};
    const places = [groups.filter(g => g.shows.includes(which)), timetable?.slots.filter(slot => slot.play?.show === which) ?? []];
    if (key) dropDraft(key);
    else {
      keepChanges(which, {});            // or they would be kept as an effect of their own
      own = true;
      try { await connection.remove(which); forget(which); } catch (e) { keepChanges(which, changes ?? {}); return tell('lab.not_saved'); } finally { own = false; }
    }
    if (closed) return;
    const wasOpen = !!recipe;
    if (wasOpen) { toList(); page.up(); } else draw();
    say(t(plays ? 'lab.removed_plays' : 'lab.removed', { name }), button(t('lab.undo'), () => putBack({ key, rest, changes, places })));
  }
  /** One that was saved comes back under another id, and goes where it was: into its groups and the timetable. */
  async function putBack({ key, rest, changes, places: [groups, slots] }) {
    say();
    let back = key;
    if (key) keepDraft(key, { ...rest, id: NEW });
    else try {
      back = await connection.saveRecipe(rest); touch(back);
      if (changes) keepChanges(back, { recipe: { ...changes.recipe, id: back } });
      for (const g of groups) await connection.favourite(back, true, g.id);
      for (const slot of slots) await connection.timetable({ slot: { ...slot, play: { show: back } } });
    } catch (e) { tell('lab.not_saved'); }
    if (!closed && !recipe) draw(`own-${back}`);
  }

  // -------------------------------------------------------- keeping it
  /** A line that stays at the top, perhaps with a button; nothing takes it away. */
  function say(text = '', ...buttons) { said.replaceChildren(...(text ? [el('span', {}, text), ...buttons] : [])); }
  const tell = key => say(t(key));
  let saving = false;
  async function save(as) {
    if (saving) return;                 // a double tap
    const elsewhere = away, was = here();
    saving = true;
    try {
      // The show gets its new id on the way: that is no other one.
      own = true;
      const now = await connection.saveRecipe(as).finally(() => { own = false; });
      touch(now);
      if (closed || id !== was.id || draft !== was.draft) { dropDraft(was.draft); if (!closed) draw(); return; }
      // What was changed is in it now: it must not come back as another effect.
      keepChanges(now, {});
      asking = null; recipe = recipeOf({ effect: find(now).effect, base: find(now).params }); rename(now);
      // What plays goes on under its new name, unless it is something else.
      if (!elsewhere) mine(() => page.become(now));
      away = elsewhere && !isPlayed(page.current());
      tell('lab.saved');
    } catch (e) { tell('lab.not_saved'); } finally { saving = false; }
    draw();
  }
  const ask = ({ name = recipe.name, keep = null } = {}) => { asking = { name, mood: recipe.mood ?? '', keep }; say(); draw('name'); box.querySelector('.savebox').scrollIntoView({ block: 'start' }); box.querySelector('.savebox input').select(); };
  function saveForm() {
    const input = mark(el('input', { type: 'text', value: asking.name, maxLength: LIMITS.name, enterKeyHint: 'done', required: true, oninput: () => { asking.name = input.value; } }), 'name');
    input.setAttribute('aria-label', t('lab.name'));
    const moods = el('div'), cancel = () => { asking = null; draw('save'); };
    const drawMoods = () => moods.replaceChildren(choices(t('lab.mood'), [['', t('lab.any_mood')], ...MOODS.map(m => [m, t(`ui.mood_${m}`)])], asking.mood, v => { asking.mood = v; drawMoods(); }));
    drawMoods();
    return el('form', { className: 'savebox',
      onsubmit: e => { e.preventDefault(); const { mood: was, id: old, ...rest } = recipe; if (asking.name.trim()) save({ ...rest, name: asking.name, ...(asking.keep && { id: asking.keep }), ...(asking.mood && { mood: asking.mood }) }); },
      // Only the form: the lab stays open.
      onkeydown: e => { if (e.key === 'Escape') { e.stopPropagation(); cancel(); } } },
    el('label', {}, el('span', { className: 'what' }, t('lab.name')), input), el('p', { className: 'what' }, t('lab.mood')), moods,
    el('div', { className: 'row' }, el('button', { className: 'plain main', textContent: t('lab.save') }), button(t('lab.cancel'), cancel)));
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
      const text = file.size > 10 * LIMITS.text ? ' '.repeat(LIMITS.text + 1) : await file.text();
      let from = text;
      // Whatever its id was, it gets a new one here.
      if (text.length <= LIMITS.text) try { const read = JSON.parse(text.replace(/^\uFEFF/, '')); if (read && typeof read === 'object' && !Array.isArray(read)) from = { ...read, id: NEW }; } catch (e) { /* said below */ }
      const { recipe: good, problems } = checkRecipe(from);
      if (good) return begin(good);
      wrong.replaceChildren(t('lab.import_failed'), ...problems.map(p => el('span', { className: 'line' }, t(`lab.problems.${p.problem}`, { ...p, setting: has(`lab.settings.${p.setting}.name`) ? t(`lab.settings.${p.setting}.name`) : p.setting }))));
      wrong.scrollIntoView({ block: 'nearest' });
    };
    input.click();
  }
  function more() {
    const kept = saved(), items = [];
    if (kept) items.push(button(t('lab.rename'), () => ask({ keep: id })), button(t('lab.save_copy'), () => ask({ name: free(recipe.name) })));
    items.push(button(t('lab.export'), exportFile));
    if (kept && isChanged()) items.push(button(t('lab.start_over'), () => { edit(original()); draw(); }));
    if (kept || draft) items.push(careful(t('lab.remove'), t('lab.sure'), () => removeOwn({ id, key: draft, name: recipe.name, recipe })));
    return el('details', { open: moreOpen, ontoggle: e => { moreOpen = e.target.open; } }, el('summary', {}, t('lab.more')), el('div', { className: 'row' }, ...items));
  }
  let moreOpen = false;

  // ---------------------------------------------------------------- all of it
  let ours = null;                     // says that this is one of ours, until the first change
  const bar = el('div', { className: 'labbar' }), head = el('div', { className: 'labtop' }, bar, said), wrong = el('p', { className: 'note wrong', role: 'status' }), body = el('div');
  function drawHead() {
    changed = !!recipe && isChanged();
    if (!recipe) return bar.replaceChildren();
    const undo = mark(iconButton('undo', t('lab.undo'), () => step(past, ahead), { disabled: !past.length }), 'undo'), redo = mark(iconButton('redo', t('lab.redo'), () => step(ahead, past), { disabled: !ahead.length }), 'redo');
    const keep = mark(button(t('lab.save'), () => { if (asking) box.querySelector('.savebox').requestSubmit(); else if (saved()) save({ ...recipe, id }); else ask(); }, 'plain main'), 'save');
    keep.disabled = !changed;
    bar.replaceChildren(undo, redo, ...(fresh === 'chance' ? [mark(iconButton('dice', t('lab.surprise'), surpriseMe), 'surprise')] : []), el('span', { className: 'space' }), keep);
  }
  /** Something else plays: back to the work, or on with what plays, if that is made of layers, too. */
  function elsewhere() {
    const now = page.current(), theirs = recipeOf(now), name = theirs && (now.id === NEW ? theirs.name : titleOf(now.id)), alike = name === workName();
    const buttons = refused ? [] : [button(alike ? t('lab.back_mine') : t('lab.back', { name: workName() }), () => { show(recipe); draw(); })];
    // The same one in another state is a step like any other, and can be undone.
    if (theirs) buttons.push(button(alike ? t('lab.take_playing') : t('lab.take', { name }), () => { const one = page.current(), step = one.id === id ? [...past, here()] : [], key = refused ? draft : null; adopt(one); past = step; draft ??= key; draw(); }));
    return el('div', { className: 'away' }, el('p', {}, t(refused ? 'lab.flashes' : alike ? 'lab.changed_elsewhere' : 'lab.away')), el('div', { className: 'row' }, ...buttons));
  }
  function draw(focus = document.activeElement?.dataset.focus) {
    pictures.clear(); wrong.replaceChildren();
    drawHead();
    if (!recipe) body.replaceChildren(...list());
    else {
      page.inside(toList, t('lab.mine'));
      const full = recipe.layers.length >= LIMITS.layers;
      const add = mark(el('button', { type: 'button', className: 'plain add', disabled: full, onclick: () => { adding = !adding; opened = null; draw(); } }, icon('plus'), full ? t('lab.full', { max: LIMITS.layers }) : t('lab.add')), 'add');
      add.setAttribute('aria-expanded', adding);
      ours = id !== NEW && !saved() ? el('p', { className: 'note' }, t('lab.template_note')) : null;
      body.replaceChildren(
        ...(away ? [elsewhere()] : []),
        ...(asking ? [saveForm()] : []),
        ...(ours ? [el('p', { className: 'playing' }, workName()), ours] : [mark(el('button', { type: 'button', className: 'playing rename', title: t('lab.rename'), onclick: () => ask({ keep: saved() ? id : null }) }, el('span', {}, workName()), icon('pen')), 'rename')]),
        add, ...(adding ? [picker()] : []),
        el('ol', { className: 'layers' }, ...recipe.layers.map(layerRow).reverse()),
        el('h3', {}, t('lab.palettes_title')), palettes(t('lab.palettes_title'), p => p.main, p => { edit(checkRecipe(recolour(recipe, p)).recipe ?? recipe); draw(); }),
        more());
    }
    if (focus) box.querySelector(`[data-focus="${CSS.escape(focus)}"]`)?.focus({ preventScroll: focus !== 'name' });
  }

  const isPlayed = now => now.id === id && json(recipeOf(now)) === json(recipe);
  /** What plays was changed elsewhere: by a link, another phone, or the favourites taking turns. */
  function follow(now, why) {
    if (own) return;
    if (!recipe) return drawList();
    refused = why === 'flashing' && now.id === id;
    // Removed, here or elsewhere: it goes on as one that nobody has saved.
    if (!find(id)) rename(NEW);
    const same = isPlayed(now);
    // Somebody saved it anew, and there is nothing here that would get lost.
    if (!same && now.id === id && id !== NEW && !changed) adopt(now); else away = !same;
    draw();
  }
  /** The list again, unless somebody is being asked something in it. */
  function drawList() { if (!box.querySelector('.question:not([hidden])')) draw(); }
  const keys = e => {
    if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z' || /^(text|file)$/.test(e.target.type)) return;
    e.preventDefault();
    if (e.shiftKey) step(ahead, past); else step(past, ahead);
  };
  document.addEventListener('keydown', keys);
  box.replaceChildren(head, whispered, wrong, body);
  const first = page.current(), playsLeft = left?.recipe && first.id === left.id && json(recipeOf(first)) === json(left.recipe);
  if (left && (again || (playing && playsLeft))) { ({ id, recipe, draft, fresh, past, ahead, opened, asking } = left); away = !!recipe && !playsLeft; }
  else if (playing && recipeOf(first)) adopt(first);
  draw();
  const unwatch = page.watch(follow), unlisten = page.listen(() => { if (!recipe && !own && now() !== listed) drawList(); });
  return () => { closed = true; left = { id, recipe, draft, fresh, past, ahead, opened, asking }; unwatch(); unlisten(); clearTimeout(later); document.removeEventListener('keydown', keys); };
}
