/* The effect lab: an effect made of layers, changed while it plays.
 *
 * Every change shows at once on the 3D tree, and on the real one if it is on.
 * It begins with `wish`: { show: id }, { draft: key }, or `playing` for what plays;
 * without any there are the ways to a new one. All of one's own are in panels/mine/mine.js.
 * When something else is played, by another phone or the favourites taking turns,
 * the lab keeps its work and says so; only its person decides what comes next.
 */
import { recolour } from '../../../effects/engine/recipes/palettes.js';
import { checkRecipe } from '../../../effects/engine/recipes/recipe.js';
import { find } from '../../../effects/engine/catalogue/catalogue.js';
import { NEW } from '../../../effects/engine/catalogue/recipes.js';
import { button, el, icon, iconButton } from '../../ui/dom.js';
import { drafts } from '../../own/drafts.js';
import { titleOf } from '../../ui/names.js';
import { focusOn, keyed, rebuild } from '../../ui/rebuild.js';
import { openBeginnings } from './beginnings.js';
import { palettes } from './controls.js';
import { openKeeping } from './keeping.js';
import { openLayers } from './layers.js';
import { openWorkbench, recipeOf } from './workbench.js';

export const title = 'lab.title';
export const keepsPicture = true;

/** How the lab was when it was closed: { work, open, asked }. */
let left = null;
/** Whether what was worked on then plays still. */
function isLeft(show) {
  const { id, recipe } = left?.work ?? {};
  return !!recipe && show.id === id && JSON.stringify(recipeOf(show)) === JSON.stringify(recipe);
}

export function open(box, { connection, page, t, again, wish }) {
  let isOpen = true;
  let hasChanges = false; // as it was drawn last: whether there is something to save
  const said = el('div', { className: 'said', role: 'status' });
  const bar = el('div', { className: 'labbar' });
  const whispered = el('p', { className: 'unseen', role: 'status' }); // for who cannot see a layer move
  const wrong = el('p', { className: 'note wrong', role: 'status' });
  const body = el('div');
  /** A line that stays at the top, perhaps with a button. */
  function say(text = '', ...buttons) {
    said.replaceChildren(...(text ? [el('span', {}, text), ...buttons] : []));
  }

  const before = again || (wish?.playing && isLeft(page.show.now())) ? left : null;
  const bench = openWorkbench({ page, tell: heard }, before?.work);
  const layers = openLayers(
    {
      bench,
      say,
      undo,
      redraw: draw,
      moved: drawBar,
      list: () => body,
      whisper: text => {
        whispered.textContent = text;
      },
    },
    { open: before?.open },
  );
  const keeping = openKeeping({ connection, page, bench, panel: { say, draw, isOpen: () => isOpen } }, before?.asked);
  const beginnings = openBeginnings({ bench, begin, take, refuse, isOpen: () => isOpen });

  function heard(what) {
    if (what === 'not kept') say(t('lab.not_kept'));
    if (what === 'refused' && isOpen) draw();
    if (what !== 'shown') return;
    say();
    // The controls stay as they are, for somebody may be dragging one of them.
    body.querySelector('.away')?.remove();
    if (!bench.isOurs()) body.querySelector('.ours')?.remove();
  }

  // ------------------------------------------------------- something to work on
  /** Another recipe is there: nothing of the panel is open. */
  function foldAll() {
    keeping.end();
    layers.fold();
  }
  function begin(recipe, how) {
    if (!bench.now.recipe) page.going.toTop();
    foldAll();
    bench.begin(recipe, how);
    if (how?.as === 'empty') layers.startAdding();
    draw();
  }
  /** Works on what plays. */
  function adopt(show, how) {
    foldAll();
    bench.adopt(show, how);
    say();
  }
  /** Works on one that is there already. */
  async function take(id) {
    if (!(await bench.take(id)) || !isOpen) return;
    page.going.toTop();
    adopt(page.show.now());
    draw();
  }
  function refuse(sentences) {
    wrong.replaceChildren(t('lab.import_failed'), ...sentences.map(text => el('span', { className: 'line' }, text)));
    wrong.scrollIntoView({ block: 'nearest' });
  }

  // ------------------------------------------------------------- drawing it
  function undo() {
    afterStep(bench.undo());
  }
  function redo() {
    afterStep(bench.redo());
  }
  function afterStep(isDone) {
    if (!isDone) return;
    keeping.end();
    layers.keepInside();
    draw();
  }
  function drawBar() {
    hasChanges = !!bench.now.recipe && bench.isChanged();
    if (!bench.now.recipe) return bar.replaceChildren();
    rebuild(bar, barButtons);
  }
  function barButtons() {
    const back = keyed('undo', iconButton('undo', t('lab.undo'), undo, { disabled: !bench.canUndo }));
    const forth = keyed('redo', iconButton('redo', t('lab.redo'), redo, { disabled: !bench.canRedo }));
    const isSurprise = bench.now.fresh === 'chance';
    const another = isSurprise ? keyed('surprise', iconButton('dice', t('lab.surprise'), beginnings.surpriseMe)) : null;
    const save = keyed('save', button(t('lab.save'), keeping.save, 'plain main'));
    save.disabled = !hasChanges;
    return [back, forth, another, el('span', { className: 'space' }), save];
  }
  /** Something else plays: back to the work, or on with what plays, if that is made of layers, too. */
  function away() {
    const now = page.show.now();
    const theirs = recipeOf(now);
    const isRefused = bench.absence === 'refused';
    const name = theirs && (now.id === NEW ? theirs.name : titleOf(now.id));
    const isAlike = name === bench.name;
    function playMine() {
      bench.playAgain();
      draw();
    }
    function takeTheirs() {
      const show = page.show.now();
      const { id, draft } = bench.now;
      adopt(show, { isStep: show.id === id });
      if (isRefused) bench.keepIn(draft);
      draw();
    }
    const back = button(isAlike ? t('lab.back_mine') : t('lab.back', { name: bench.name }), playMine);
    const on = button(isAlike ? t('lab.take_playing') : t('lab.take', { name }), takeTheirs);
    const other = isAlike ? 'lab.changed_elsewhere' : 'lab.away';
    return el(
      'div',
      { className: 'away' },
      el('p', {}, t(isRefused ? 'lab.flashes' : other)),
      el('div', { className: 'row' }, isRefused ? null : back, theirs ? on : null),
    );
  }
  /** The name; that of one of ours cannot be changed. */
  function heading() {
    if (bench.isOurs())
      return [
        el('p', { className: 'playing' }, bench.name),
        el('p', { className: 'note ours' }, t('lab.template_note')),
      ];
    const name = [el('span', {}, bench.name), icon('pen')];
    return [
      keyed(
        'rename',
        el(
          'button',
          { type: 'button', className: 'playing rename bare', title: t('lab.rename'), onclick: keeping.rename },
          ...name,
        ),
      ),
    ];
  }
  function paint(palette) {
    const { recipe } = bench.now;
    bench.edit(checkRecipe(recolour(recipe, palette)).recipe ?? recipe);
    draw();
  }
  function parts() {
    return [
      bench.absence ? away() : null,
      keeping.form(),
      ...heading(),
      ...layers.draw(),
      el('h3', {}, t('lab.palettes_title')),
      palettes(t('lab.palettes_title'), palette => palette.main, paint),
      keeping.more(),
    ];
  }
  /** `key` is that of the control that gets the focus; without it, whatever has it keeps it. */
  function draw(key) {
    wrong.replaceChildren();
    drawBar();
    rebuild(body, () => (bench.now.recipe ? parts() : beginnings.draw()));
    if (key) focusOn(box, key, { preventScroll: key !== 'name' });
  }

  // --------------------------------------------------------- what happens elsewhere
  /** What plays was changed elsewhere: by a link, another phone, or the favourites taking turns. */
  function follow(now, why) {
    if (bench.isBusy || !bench.now.recipe) return;
    // Removed, here or elsewhere: it goes on as one that nobody has saved.
    if (!find(bench.now.id)) bench.goOnAs(NEW);
    const { id } = bench.now;
    const isSavedAnew = now.id === id && id !== NEW && !bench.isPlayed(now);
    // There is nothing here that would get lost.
    if (isSavedAnew && !hasChanges) adopt(now);
    else bench.compare(now, why);
    draw();
  }
  function keyDown(event) {
    const isUndo = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z';
    if (!isUndo || /^(text|file)$/.test(event.target.type)) return;
    event.preventDefault();
    if (event.shiftKey) redo();
    else undo();
  }

  // ----------------------------------------------------------------- the start
  function start() {
    const now = page.show.now();
    if (before) {
      if (bench.now.recipe) bench.compare(now);
      return;
    }
    // `again` without anything left: the page was loaded again.
    if ((again || wish?.playing) && recipeOf(now)) return adopt(now);
    if (wish?.show) return take(wish.show);
    const one = wish?.draft && drafts().find(draft => draft.key === wish.draft);
    if (one) begin(one.recipe, { key: one.key });
  }
  document.addEventListener('keydown', keyDown);
  box.replaceChildren(el('div', { className: 'labtop' }, bar, said), whispered, wrong, body);
  start();
  draw();
  const unwatch = page.show.watch(follow);
  return () => {
    isOpen = false;
    left = { work: bench.leave(), open: layers.open, asked: keeping.answers };
    unwatch();
    layers.close();
    document.removeEventListener('keydown', keyDown);
  };
}
