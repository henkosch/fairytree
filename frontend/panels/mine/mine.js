/* Everything of one's own in one list, and the three ways to a new one. */
import { fromRecipe } from '../../../effects/engine/recipes/layers.js';
import { find } from '../../../effects/engine/catalogue/catalogue.js';
import { NEW } from '../../../effects/engine/catalogue/recipes.js';
import { codePicture } from './code-picture.js';
import { button, careful, el, icon } from '../../ui/dom.js';
import { dropDraft } from '../../own/drafts.js';
import { thumb } from '../../tree3d/drawn.js';
import { ownEffects } from '../../own/effects.js';
import { ownRow } from './row.js';
import { rebuild } from '../../ui/rebuild.js';

export const title = 'mine.title';

const KINDS = { layers: 'mine.layers', code: 'mine.code', file: 'mine.file', colours: 'mine.colours' };
const keyOf = one => one.key ?? one.id;
/** As a show, to draw its picture. */
function showOf({ kind, id, name, recipe }) {
  return kind === 'layers' ? { id: NEW, name, effect: fromRecipe({ ...recipe, id: NEW }), params: {} } : find(id);
}

export function open(box, { connection, page, t }) {
  let isOpen = true;
  let listed = ''; // what the list shows
  const said = el('div', { className: 'said', role: 'status' });
  const list = el('div');
  function say(text = '', ...buttons) {
    said.replaceChildren(...(text ? [el('span', {}, text), ...buttons] : []));
  }
  const sayFailed = () => {
    if (isOpen) say(t('ui.not_saved'));
  };

  function pictureOf(one) {
    const place = el('span', { className: 'thumb' });
    // The words first: many pictures take a moment.
    setTimeout(async () => {
      if (!place.isConnected) return;
      if (one.kind !== 'code') {
        const show = showOf(one);
        if (show) place.replaceChildren(thumb(show));
        return;
      }
      place.append(icon('code'));
      const drawn = await codePicture(one.work, page, () => place.isConnected);
      if (drawn) place.replaceChildren(drawn);
    });
    return place;
  }

  // ------------------------------------------------------- what can be done with one
  function tellRemoved({ text, undo }) {
    async function bringBack() {
      try {
        await undo();
      } catch (e) {
        return sayFailed();
      }
      if (!isOpen) return;
      say();
      draw();
    }
    say(text, button(t('lab.undo'), bringBack));
  }
  async function remove(one) {
    const isPlaying = page.own.isPlaying(one);
    const undo = await page.own.remove(one).catch(sayFailed);
    if (!undo || !isOpen) return;
    draw();
    tellRemoved({ text: t(isPlaying ? 'mine.removed_plays' : 'mine.removed', { name: one.name }), undo });
  }
  async function copy(one) {
    const name = await page.own.copy(one).catch(sayFailed);
    if (!name || !isOpen) return;
    draw();
    say(t('mine.copied', { name }));
  }
  /** A program is played by its editor. */
  async function choose(one) {
    say();
    if (one.kind === 'code') return page.own.edit(one);
    await page.own.play(one);
    if (isOpen) draw();
  }
  function dropAll(drafts) {
    for (const { key } of drafts) dropDraft(key);
    say();
    draw();
  }

  // -------------------------------------------------------------------- the list
  function row(one) {
    const isFile = one.kind === 'file'; // it is changed where it is
    return ownRow({
      id: keyOf(one),
      show: one.key ? null : one.id,
      name: one.name || t('code.unnamed'),
      picture: pictureOf(one),
      note: t(KINDS[one.kind]),
      unsaved: one.unsaved === 'changed' && t('mine.changes'),
      playing: page.own.isPlaying(one),
      open: () => choose(one),
      edit: () => page.own.edit(one),
      copy: isFile ? null : () => copy(one),
      remove: isFile ? null : () => remove(one),
    });
  }
  function way(symbol, name, what, act) {
    const words = [el('b', {}, t(name)), el('span', {}, t(what))];
    return el('button', { type: 'button', className: 'item choice', onclick: act }, icon(symbol), ...words);
  }
  const note = (key, className = 'note') => el('p', { className }, t(key));
  const rows = entries => el('ul', { className: 'layers' }, ...entries.map(row));
  function parts() {
    const all = ownEffects();
    const waiting = all.filter(one => one.unsaved === 'new');
    const kept = all.filter(one => one.unsaved !== 'new');
    const ways = el(
      'div',
      { className: all.length ? 'ways known' : 'ways' },
      way('layers', 'mine.by_layers', 'mine.by_layers_what', () => page.going.open('lab')),
      way('code', 'mine.by_code', 'mine.by_code_what', () => page.going.open('code', { new: true })),
      way('tune', 'mine.by_colours', 'mine.by_colours_what', () => page.going.toColours()),
    );
    const saved = kept.length ? rows(kept) : note(waiting.length ? 'mine.none_saved' : 'mine.none');
    const hasCode = kept.some(one => one.kind === 'code');
    const first = [
      el('h3', {}, t('mine.new')),
      ways,
      el('h3', {}, t('mine.all')),
      saved,
      hasCode ? note('mine.code_stays', 'note others') : null,
    ];
    if (connection.can.lightShows) {
      first.push(
        el('h3', {}, t('mine.shows')),
        el('div', { className: 'ways' }, way('note', 'mine.light_shows', 'mine.light_shows_what', () => page.going.open('light-shows'))),
      );
    }
    if (!waiting.length) return first;
    const clear = careful(t('mine.clear'), t('mine.clear_sure'), () => dropAll(waiting));
    return [
      ...first,
      el('h3', {}, t('mine.unsaved')),
      note('mine.unsaved_note'),
      rows(waiting),
      el('div', { className: 'row clear' }, clear),
    ];
  }
  const known = () =>
    JSON.stringify([ownEffects().map(one => [keyOf(one), one.name, one.unsaved]), page.show.now().id]);
  function draw() {
    listed = known();
    page.own.drawList(() => rebuild(list, parts));
  }
  /** Not while somebody is being asked something. */
  function follow() {
    const isAsking = !!box.querySelector('.question:not([hidden]), .sure');
    if (known() !== listed && !page.own.isTuning() && !isAsking) draw();
  }

  box.replaceChildren(el('div', { className: 'labtop' }, said), list);
  draw();
  const news = page.own.takeNews();
  if (news) tellRemoved(news);
  const unwatch = page.show.watch(follow);
  const unlisten = page.listen(follow);
  return () => {
    isOpen = false;
    unwatch();
    unlisten();
  };
}
