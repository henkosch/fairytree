/* The effect editor: write an effect as a program and see it on the 3D tree
 * while you type. The same file works in data/effects/ on a real tree.
 *
 * The code runs in a closed box (../sandbox/) in this browser; the server never
 * gets it. To try it on the real tree the page sends the pictures it makes
 * (code/on-tree.js). What came with a link or a file is shown, but does not run
 * before its reader says so.
 *
 * Here is what one sees at once, and what to begin with. The rest is put together
 * in code/desk.js when it has been loaded.
 */
import { addStyles, el } from '../dom.js';
import { current as language, need } from '../i18n.js';
import { openBar } from './code/bar.js';
import { openDesk } from './code/desk.js';
import { unpackCode } from './code/links.js';
import { LESSONS } from './code/lists.js';
import { onTree } from './code/on-tree.js';
import { openSaid } from './code/said.js';
import { openTabs } from './code/tabs.js';
import { ownWorks, progress } from './code/works.js';

export const title = 'code.title';
/** It needs more room beside the tree than the others. */
export const wide = true;

const MOVING_MS = 200; // somebody may be moving a slider of the tree

/** How it was left when it was closed, also when only another tree or language was chosen: { work, tab, good, editing,
 * language, seconds }. `work` is as in code/writing.js, `good` its last text that worked, and `editing` the state of
 * the editor. */
let left = null;
/** A link brought a program: it is there when the editor opens. */
let received = null;
export function receive(word) {
  received = word;
}

/** What is fetched when somebody opens the editor: it is much. */
async function load(page) {
  const comments =
    language() === 'en'
      ? {}
      : import(`../../locales/${language()}/comments.js`).then(
          file => file.default,
          () => ({}),
        );
  const [{ createEditor }, source, meaning, layout, sentences] = await Promise.all([
    import('./code/editor.js'),
    import('./code/source.js'),
    import('./code/meaning.js'),
    page.picture.layout(),
    comments,
    need('helpers'),
  ]);
  return { createEditor, source, meaning, layout, sentences };
}

/** The parts that are there from the start. `does` is what they do as soon as the desk is there. */
function openFrame({ connection, page, t, does, seconds, tab }) {
  const bar = openBar(does);
  const said = openSaid(does);
  const tabs = openTabs(tab);
  const real = onTree({ connection, page, t, seconds });
  const help = el('p', { className: 'code-help' });
  const field = el('div', { className: 'code-field' });
  const head = el('div', { className: 'code-head' }, bar.element, real.box, said.line, help);
  const main = el('div', { className: 'code-main' }, head, real.note, said.news, said.stranger, field);
  const element = el('div', { className: 'code-parts' }, main, tabs.element);
  field.append(el('p', { className: 'note' }, t('code.loading')));
  // On a phone the keyboard takes half of the window: the tree makes room for the text while somebody types.
  field.addEventListener('focusin', () =>
    document.body.classList.toggle('typing', matchMedia('(pointer: coarse)').matches),
  );
  field.addEventListener('focusout', () => document.body.classList.remove('typing'));
  return {
    element,
    bar,
    said,
    tabs,
    real,
    help,
    field,
    host: el('div', { className: 'code-host' }),
    /** Whether the pages stand below the text, not beside it. */
    isNarrow: () => getComputedStyle(element).gridTemplateColumns.split(' ').length < 2,
    show: () => element.scrollIntoView({ block: 'start' }),
    /** On a phone the tree stands over the text that scrolls away under it, and so do the buttons. */
    covered() {
      const { position, top } = getComputedStyle(head);
      return position === 'sticky' ? Math.max(0, parseFloat(top) || 0) + head.offsetHeight : 0;
    },
  };
}

/** Begins with what is wished for (see open), or goes on where it was. `text` came with a link. */
async function begin(desk, { wish = {}, text, before, isThere, t }) {
  const { ways, tutorial } = desk;
  const work = before?.work;
  const own = ownWorks();
  const { step, done } = progress();
  const wanted = wish.work && own.find(one => one.key === wish.work);
  if (text) return desk.begin({ name: t('code.from_link'), text, trusted: false });
  if (wanted && wanted.key !== work?.key) return desk.resume(wanted);
  if (wish.inside) return ways.inside(wish.inside);
  if (wish.file) return ways.ownFile(wish.file);
  if (wish.new && (own.length || done.length === LESSONS)) return desk.blank();
  if (wish.new) return tutorial.show(step);
  // The comments in the code of a step are in the language of the page.
  if (work?.lesson && work.text === work.original && before.language !== language()) return tutorial.show(work.lesson);
  if (work) return desk.resume(work, { good: before.good, from: before.seconds, isThere });
  if (own.length) return desk.resume(own[0], { tab: 'files' });
  return tutorial.show(step);
}

/** `wish` is what to work on: { work: key }, { inside: id } for a copy of one of ours, { file: id } for one of a file
 * in data/effects/, { new: true }. Without it, it goes on where it was. */
export function open(box, { connection, view, page, t, wish }) {
  const before = left;
  const openedIn = language(); // when it is closed, the page may speak another one already
  let desk = null;
  let isClosed = false;
  const does = {
    rename: name => desk?.rename(name),
    start: () => desk?.start(),
    save: () => desk.save(),
    undo: () => desk.editor.undo(),
    redo: () => desk.editor.redo(),
    find: () => desk.editor.find(),
    showLine: () => desk.showTrouble(),
    importIt: () => desk.importIt(),
  };
  const seconds = () => desk?.runner.seconds() ?? null;
  const frame = openFrame({ connection, page, t, does, seconds, tab: before?.tab ?? 'lessons' });
  const style = addStyles(new URL('./code/code.css', import.meta.url).href);
  box.replaceChildren(frame.element);
  frame.bar.draw({ can: null, isLive: false });
  frame.said.draw({ trouble: null, hasBadEnd: false, isStranger: false });

  async function start() {
    const word = received;
    received = null;
    // The editor measures its lines as soon as it is there: the page has to look then as it will.
    const [loaded, text] = await Promise.all([load(page), word ? unpackCode(word) : null, style.ready]);
    if (isClosed) return;
    const isThere = before?.language === language() && before.editing?.doc.toString() === before.work?.text;
    frame.field.replaceChildren(frame.host);
    desk = openDesk({ view, page }, frame, loaded, isThere ? before.editing : undefined);
    await begin(desk, { wish, text, before, isThere, t });
    if (word && text === null) frame.said.inform('code.link_damaged');
  }
  start().catch(e => {
    console.error(e);
    frame.field.replaceChildren(el('p', { className: 'note wrong' }, t('code.not_loaded')));
  });

  function keyDown(event) {
    if (!(event.ctrlKey || event.metaKey) || event.key !== 'Enter' || !desk) return;
    event.preventDefault();
    event.stopPropagation();
    if (desk.writing.now.trusted) desk.runner.fromStart();
  }
  box.addEventListener('keydown', keyDown, true);
  const keepNow = () => desk?.writing.keepNow();
  addEventListener('pagehide', keepNow);
  let moving = 0;
  const unwatch = page.picture.watch(() => {
    clearTimeout(moving);
    moving = setTimeout(async () => {
      const layout = await page.picture.layout();
      if (!isClosed) desk?.moveTo(layout);
    }, MOVING_MS);
  });
  let mayFlash = page.state()?.flashing !== false;
  const unlisten = page.listen(state => {
    const isForbidden = mayFlash && state.flashing === false;
    mayFlash = state.flashing !== false;
    if (isForbidden) desk?.runner.lookAgain();
  });

  return () => {
    isClosed = true;
    removeEventListener('pagehide', keepNow);
    unlisten();
    unwatch();
    clearTimeout(moving);
    const now = desk?.close(before?.seconds ?? 0);
    frame.real.close();
    if (now?.work) left = { ...now, tab: frame.tabs.open, language: openedIn };
    page.screen.giveBack();
    document.body.classList.remove('typing');
    style.remove();
  };
}
