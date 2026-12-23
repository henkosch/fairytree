/* The effect editor: write an effect as a program and see it on the 3D tree
 * while you type. The same file works in data/effects/ on a real tree.
 *
 * The code runs in a closed box (../sandbox/) in this browser; the server never
 * gets it. To try it on the real tree the page sends the pictures it makes
 * (code/on-tree.js). What came with a link or a file is shown, but does not run
 * before its reader says so.
 */
import { stringsOf } from '../../effects/draw.js';
import { shows } from '../../shared/catalogue.js';
import { PROJECT } from '../addresses.js';
import { button, el, icon, iconButton } from '../dom.js';
import { thumb } from '../drawn.js';
import { touch } from '../drafts.js';
import { current as language, has, need } from '../i18n.js';
import { chooseFile, saveFile } from '../files.js';
import { freeName, titleOf } from '../names.js';
import { ownEffects } from '../mine.js';
import { FPS, openBox } from '../sandbox/box.js';
import { fromServer } from '../sandbox/library.js';
import { flashes, record } from '../sandbox/recording.js';
import { streamOf } from '../sandbox/stream.js';
import { changed } from '../../shared/settings.js';
import { controls, shuffle } from '../tuning.js';
import { check } from './code/checks.js';
import { argumentText, cardFor, helperCard, lineFor, sentenceFor, signature } from './code/cards.js';
import { ALL, EXAMPLES, HELPERS, LED, LESSONS, MATH, NAMES } from './code/lists.js';
import { LARGEST, packCode, unpackCode } from './code/links.js';
import { onTree } from './code/on-tree.js';
import { explain, isUnknown, misfit, missingHelper } from './code/problems.js';
import { endedBadly, fileName, isHomeless, keepWork, lessonKey, newKey, ownWorks, progress, remember, starting, wentWell, works } from './code/works.js';
import { SOLUTIONS, TASKS } from './code/tasks.js';

export const title = 'code.title';
/** It needs more room beside the tree than the others. */
export const wide = true;

const TABS = ['lessons', 'examples', 'helpers', 'settings', 'check', 'files'];
/** What a new effect begins with. */
const NEW_TEXT = `import { paintBy } from 'magic-fairy-tree';

export default {
  title: '@',
  defaults: { warm: [255, 90, 8] },
  colors(time, settings) {
    return paintBy(settings, (height) => settings.warm.map((value) => value * (0.1 + 0.5 * height)));
  },
};
`;
const TYPING_MS = 500, KEEPING_MS = 400;

/** What was worked on when the editor was closed, also when only another tree or language was chosen:
 * { work, tab, good, editing, language, seconds }; `good` is the last text that worked. `work` is
 * { key, name, text, trusted }, and for a step of the tutorial also `lesson`, its number, `original`, its
 * own code, and `fresh`, the lines that are new in it. */
let left = null, received = null;
/** A link brought a program: it is there when the editor opens. */
export function receive(word) {
  received = word;
}

/** `wish` is what to work on: { work: key }, { inside: id } for a copy of one of ours, { file: id } for one of a file
 * in data/effects/, { new: true }. Without it, it goes on where it was. */
export function open(box, { connection, view, page, t, wish }) {
  const before = left, opened = language();        // when it is closed, the page may speak another one already
  let work = left?.work ?? null, tab = left?.tab ?? 'lessons';
  let editor = null, source = null, meaning = null, sentences = {}, layout = null, leds = [], closed = false;
  let live = null;                 // what is on the screen: { text, box, stream, made, tuned }
  let trying = null, turn = 0;     // the box of a newer version that has to show first what it can do
  let lastGood = before?.good ?? null;     // the last text of this work that worked
  let trouble = null;              // the mistake that is shown: { line, column, said, fix }
  let checked = null, checking = null;

  const style = document.head.appendChild(el('link', { rel: 'stylesheet', href: new URL('./code/code.css', import.meta.url).href }));

  // ------------------------------------------------------------- keeping it
  let keeping = 0;
  function keep() {
    clearTimeout(keeping);
    keeping = 0;
    const kept = keepWork(work);
    if (!work.lesson) touch(work.key);
    if (!kept) inform('code.not_kept');
    else if (told === 'code.not_kept') inform(null);
    if (kept === 'beside') {
      inform('code.beside');
      if (tab === 'files') drawTab();
    }
  }
  const keepSoon = () => {
    clearTimeout(keeping);
    keeping = setTimeout(keep, KEEPING_MS);
  };
  const keepNow = () => {
    if (keeping) keep();
  };
  addEventListener('pagehide', keepNow);

  // --------------------------------------------------------------- running it
  let soon = 0;
  /** The person changed the text. */
  function typed(text) {
    const before = work.text === work.original;
    slowly = 0;
    const hinted = !!helping;
    helping = null;
    work.text = text;
    called(source.titleIn(text, language()));
    keepSoon();
    drawBar();
    real.touch();
    if (work.lesson && tab === 'lessons' && (hinted || before !== (text === work.original))) drawTab();
    checking?.close();
    if (checked || checking) {
      checking = checked = null;
      if (tab === 'check') drawTab();
    }
    clearTimeout(soon);
    if (work.trusted) soon = setTimeout(run, TYPING_MS);
  }
  const dark = { id: 'code', defaults: {}, colors: (t, { string }) => Array.from({ length: leds[string - 1] ?? 0 }, () => [0, 0, 0]) };
  /** The title in the code is the name of the effect: here, in the list, and on the card it gets on a tree. */
  function called(title) {
    if (title && title !== work.name) {
      work.name = title;
      if (nameField !== document.activeElement) nameField.value = title;
      renamed();
    }
  }
  /** The other way round: the name in the field goes into the code. A program that has no place for it only keeps the name. */
  function rename(name) {
    const change = source.titleInto(work.text, name, language()), isLive = live?.text === work.text;
    work.name = name;
    if (change) {
      editor.change(change, { silent: true });
      work.text = editor.text();
      if (isLive) live.text = lastGood = work.text;
    }
    keepSoon();
    drawBar();
    renamed();
  }
  /** The page says the name, too, unless something else has the screen just now. */
  function renamed() {
    if (page.screen.isLentTo(guest)) page.screen.borrow(guest);
  }
  const guest = {
    name: () => work.name || t('code.unnamed'), link,
    // For going back to it, and from there to here again (../playing.js). The steps of the tutorial are one.
    step: () => (live ? { work: work.lesson ? 'lessons' : work.key, noted: work.key, lesson: !!work.lesson, name: work.name, text: live.text } : null),
    again() {
      page.screen.borrow(guest);
      if (live && !moved) view.play(live.stream.effect, {}, { at: view.seconds(), blend: 0.3 });
      else {
        moved = false;
        run();
      }
    },
    tune() {
      tab = 'settings';
      drawTab();
      if (narrow()) side.scrollIntoView({ block: 'start' });
    } };
  function stop() {
    turn++;
    clearTimeout(soon);
    trying?.close();
    live?.box.close();
    trying = live = null;
    checking?.close();
    checking = checked = null;
    view.play(dark, {}, { at: 0, blend: 0.3 });
    page.screen.borrow(guest);
  }
  /** From its first second, because somebody asked for it: only so does the code of a stranger begin. */
  function fromStart() {
    work.trusted = true;
    stopped = false;
    say('');
    keep();
    run({ again: true });
    drawBar();
    said.focus({ preventScroll: true });
  }
  /** Tries the text as it is now. If it is good it takes the place of the one on the screen, which otherwise goes on. */
  async function run({ again = false, from = 0, text = work.text } = {}) {
    clearTimeout(soon);
    const mine = ++turn, at = again || !live ? Math.floor(from * FPS) : Math.max(0, Math.floor(view.seconds() * FPS));
    trying?.close();
    const one = trying = openBox(text, layout, { leds });
    starting(work.key);
    let made, asked = 0;
    // What was wrong before is not true any more, and somebody waits: an endless loop takes a while to be known.
    const slow = setTimeout(() => {
      trouble = null;
      editor.mark(null);
      say(t('code.trying'));
      drawBar();
    }, 700), over = () => clearTimeout(slow);
    try {
      made = await one.ready;
      // As it begins, now, and later: some mistakes wait.
      for (asked of [0, at, at + 60 * FPS]) await one.frames(asked, 3, {});
      if (page.state()?.flashing === false && await flashes(await record(one, {}, { seconds: 15 }), leds)) throw Object.assign(new Error(), { problem: { flashing: true } });
    } catch (e) {
      one.close();
      over();
      if (mine !== turn || closed) return;
      trying = null;
      wentWell();
      return fail(e, text, asked);
    }
    over();
    if (mine !== turn || closed) return one.close();
    trying = null;
    stopped = false;
    wentWell();
    const old = live, stream = streamOf(one, {}, (problem, over) => {
      if (live?.box === one) fail({ problem }, text, Math.floor(view.seconds() * FPS), over);
    });
    live = { text, box: one, stream, made, tuned: {} };
    lastGood = text;
    page.screen.borrow(guest);
    view.play(stream.effect, {}, { at: at / FPS, blend: 0.3 });
    real.play(text, {});
    old?.box.close();
    // It runs, but every string would show something else.
    const chance = source.unsteady(text);
    trouble = chance ? { line: chance.line, column: 1, said: t(chance.clock ? 'code.wrong.clock' : 'code.wrong.random', chance) } : slipIn(text);
    editor.mark(trouble);
    say(trouble?.said ?? '');
    drawBar();
    if (tab === 'settings' || tab === 'check') drawTab();
    if (work.lesson) checkTask(text, made);
  }
  const slipIn = (text, line) => misfit(meaning.misfits(text), meaning.argumentNames(text), t, line);
  /** Something is wrong with this text: which line, and what. */
  async function fail(e, text, at) {
    let problem = e.problem ?? { message: e.message };
    if (problem.reason === 'closed') return;
    if (problem.reason === 'endless') {
      // With every loop counted it came to an end: then it was only slow, and may try again.
      if (text === work.text) {
        trouble = null;
        editor.mark(null);
        say(explain(problem, t, has));
      }
      const found = await findLoop(text, at);
      if (found?.ends && !closed && text === work.text && slowly < 2) {
        slowly++;
        return run();
      }
      problem = found?.line ? found : problem;
    }
    if (closed || text !== work.text) return;
    // What is on the screen may not go on when nothing may flash from now on.
    if (problem.flashing && live?.text === text && page.screen.isLentTo(guest)) stop();
    // Browsers say this in many ways, and none says where.
    const foreign = !problem.line && !problem.reason && source.foreignImport(text);
    if (foreign) problem = { line: foreign, message: '', foreign: true };
    // An argument that does not fit explains more than what the helper stumbled over because of it.
    const slip = problem.foreign || problem.flashing || problem.library || problem.loop || isUnknown(problem) ? null : slipIn(text, problem.line);
    const said = slip?.said ?? (problem.foreign ? t('code.wrong.no_such_file') : problem.flashing ? t('code.flashes') : problem.library ? t('code.wrong.no_sandbox') : explain(problem, t, has, text));
    trouble = { line: problem.line, column: problem.column, ...slip, said, fix: missingHelper(problem) };
    stopped = (problem.reason === 'endless' && !problem.loop) || !!problem.library;
    editor.mark(trouble.line ? trouble : null);
    say(said);
    drawBar();
    if (!live) real.waits();
  }
  let stopped = false;             // whether the code came to a bad end that its text does not explain: it may be worth another try
  let slowly = 0;                  // how often this text was too slow for our patience
  /** The same once more, with every loop counted: the one that never ends says its line. `ends` if there is none. */
  async function findLoop(text, at) {
    const counting = openBox(source.countingLoops(text), layout, { leds, patience: { library: 60, code: 14, frames: 14 } });
    try {
      await counting.ready;
      await counting.frames(at, 3, {});
      return { ends: true };
    } catch (e) {
      return e.problem?.loop ? e.problem : null;
    } finally {
      counting.close();
    }
  }

  // ------------------------------------------------------- another one to work on
  /** What is not said to be `trusted` waits until its reader starts it. */
  function begin(next) {
    keepNow();
    work = { key: newKey(), trusted: false, ...next };
    work.name = source.titleIn(work.text, language()) ?? work.name;
    trouble = lastGood = null;
    stopped = false;
    inform(null);
    editor.open(work.text);
    editor.mark(null);
    editor.fresh(work.fresh ?? []);
    nameField.value = work.name;
    stop();
    say('');
    noWord();
    if (work.trusted) run({ again: true });
    else {
      keep();
      real.waits();
    }
    drawBar();
    drawTab();
    if (narrow()) parts.scrollIntoView({ block: 'start' });
  }
  /** Whether the tabs stand below the code, not beside it. */
  const narrow = () => getComputedStyle(parts).gridTemplateColumns.split(' ').length < 2;
  /** A small one that works, all of it selected: whoever brings code only has to paste it. */
  function blank() {
    begin({ name: '', trusted: true, text: NEW_TEXT.replace('@', t('lab.unnamed').replace(/'/g, '’')) });
    keep();
    editor.all();
  }
  /** A file of ours, with its comments in the language of the page. */
  const inOurWords = async name => meaning.translated(await fromServer(name), sentences);
  async function example(name) {
    sawSomething('example');
    beginCopy(t(`code.examples.${name}.title`), await inOurWords(`effects/examples/${name}.js`));
  }

  // ------------------------------------------------------------------ the tutorial
  let helping = null, solving = false;     // { key, values } of the sentence that helps with the task, and whether the solution is shown
  /** A step and its code belong together: whoever goes to a step gets its code, as they left it there, and it plays. */
  async function showLesson(n) {
    keepNow();
    const [original, before] = await Promise.all([n, n - 1].map(k => (k ? inOurWords(`effects/lessons/${k}.js`) : null)));
    if (closed) return;
    const kept = works().find(w => w.key === lessonKey(n)), text = kept?.text ?? original;
    helping = null;
    solving = false;
    tab = 'lessons';
    remember({ step: n });
    // The first step is about its one line that says a colour.
    const fresh = before ? meaning.newLines(before, text) : [text.split('\n').findIndex(line => line.includes('return')) + 1];
    begin({ key: lessonKey(n), trusted: true, name: t('code.lesson_name', { n }), text, seen: kept?.seen, own: kept?.own, lesson: n, original, fresh, known: await knownBefore(n) });
  }
  /** The words that the steps before have explained. */
  const knownBefore = async n => (await Promise.all(Array.from({ length: n - 1 }, (_, k) => fromServer(`effects/lessons/${k + 1}.js`)))).flatMap(text => meaning.wordsOf(text));
  const isDone = n => progress().done.includes(n);
  function solved(n) {
    if (!isDone(n)) remember({ done: [...progress().done, n] });
    helping = null;
    if (tab === 'lessons') drawTab();
  }
  /** For the last step, which is about looking around. */
  function sawSomething(what) {
    const { seen, step } = progress();
    if (!seen.includes(what) && (work?.lesson === LESSONS || step === LESSONS)) remember({ seen: [...seen, what] });
    if (['check', 'example'].every(one => progress().seen.includes(one)) && !isDone(LESSONS)) solved(LESSONS);
  }
  /** Looks at what the tree shows now: is the task solved? In a box of its own, so what plays goes on. */
  async function checkTask(text, made) {
    const task = TASKS[work.lesson], n = work.lesson;
    if (!task) return;
    const mine = turn, one = openBox(text, layout, { leds }), own = openBox(work.original, layout, { leds });
    const pictures = async box => {
      await box.ready;
      const out = [];
      for (const at of task.times) {
        if (mine !== turn || closed) return null;
        out.push((await box.frames(Math.round(at * FPS), 1, {})).frames);
      }
      return out;
    };
    try {
      const [now, original] = await Promise.all([pictures(one), pictures(own)]), was = (await own.ready).defaults;
      if (!now || !original || mine !== turn || closed) return;
      const answer = text === work.original ? false : task.look({ pictures: now, original, places: stringsOf(layout).flat(), defaults: made.defaults, was });
      if (answer === true) return solved(n);
      // Whoever solved it only plays with it now.
      const hint = isDone(n) ? null : meaning.afterReturn(text) ? { key: 'after_return' } : answer || null;
      if (hint || helping) {
        helping = hint;
        if (tab === 'lessons') drawTab();
      }
    } catch (e) { /* what is wrong with the code is said already */ } finally {
      one.close();
      own.close();
    }
  }
  const replaceAll = text => editor.change([{ from: 0, to: work.text.length, insert: text }]);
  /** The step's own code again. It is a change like any other, and "undo" takes it back; the version that stood there is kept as well. */
  function toOriginal() {
    work.own = work.text;
    replaceAll(work.original);
  }
  /** Writes one way to solve it into the code; into the step's own code if this one is no longer like that. */
  function putSolution() {
    const changes = SOLUTIONS[work.lesson], start = changes.every(([a]) => work.text.split(a).length === 2) ? work.text : work.original;
    if (work.text !== work.original) work.own = work.text;
    replaceAll(changes.reduce((text, [a, b]) => text.replace(a, () => b), start));
  }
  /** The code of a step as an effect of one's own, under a name that is free. If it was made one before, that one is opened. */
  function keepLesson() {
    const { text } = work, before = ownWorks().find(w => w.text === titled(text, w.name)), name = before?.name ?? freeName(work.name, ownEffects().map(one => one.name));
    if (before) resume(before);
    else {
      begin({ name, trusted: true, text: titled(text, name) });
      keep();
    }
    if (told !== 'code.not_kept') inform(before ? 'code.kept_before' : 'code.kept_as', { name });
  }
  /** One of our own effects, as a file that stands alone. */
  async function lookInside(id) {
    const [file, english] = await Promise.all([source.fileOf(id, fromServer), import('../../locales/en/effects.js')]), here = titleOf(id);
    const text = await source.standingAlone(id, file, { read: fromServer, helpers: NAMES, title: { en: english.default[id].title, ...(language() !== 'en' && { [language()]: here }) } });
    beginCopy(here, text);
  }
  const titled = (text, name) => {
    const change = source.titleInto(text, name, language());
    return change ? source.patched(text, [change]) : text;
  };
  /** Another one of these: with a number if there is one of this name already. */
  function beginCopy(title, text) {
    const name = freeName(title, ownEffects().map(one => one.name));
    begin({ name, trusted: true, text: name === title ? text : titled(text, name) });
  }
  /** A copy of a file on the server: this page cannot write there. */
  async function ownFile(id) {
    const { version, file } = page.state().effects.find(e => e.id === id), answer = await fetch(`own-effects/${version}/${file}`);
    if (!answer.ok) throw new Error(`${file}: ${answer.status}`);
    beginCopy(titleOf(id), await answer.text());
    inform('code.file_copy', { file });
  }
  function openFile() {
    chooseFile('.js,text/javascript', async file => {
      if (file.size > LARGEST) return tell('code.file_large');
      begin({ name: file.name.replace(/\.js$/, ''), text: (await file.text()).replace(/^\uFEFF/, '').replaceAll('\r', ''), trusted: false });
    });
  }
  const saveWork = () => saveFile(fileName(work.name), work.text, 'text/javascript');
  async function link() {
    const word = await packCode(work.text).catch(() => null);
    if (!word) {
      tell('code.link_long');
      return null;
    }
    return page.linkWith(`code=${word}`);
  }

  // --------------------------------------------------------------- what is said
  const note = el('p', { className: 'code-note' });
  note.setAttribute('role', 'status');
  const lineButton = button('', () => editor.show(trouble.line)), fixButton = button('', () => {
    const change = source.importing(work.text, [trouble.fix]);
    if (change) editor.change(change);
  });
  const stranger = el('div', { className: 'away', hidden: true }), news = el('div', { className: 'away', hidden: true }), restart = button(t('code.restart'), () => fromStart()), said = el('div', { className: 'code-said', tabIndex: -1 }, note, lineButton, fixButton, restart), help = el('p', { className: 'code-help' });
  let told = null;                 // the key of what stands in `news`
  function say(text) {
    note.textContent = text;
  }
  const tell = key => say(t(key));
  /** Something that has to be read: it stays until another effect is begun. */
  function inform(key, values) {
    told = key;
    news.hidden = !key;
    news.replaceChildren(...(key ? [el('p', {}, t(key, values)), ...(key === 'code.not_kept' ? [button(t('code.save_file'), saveWork)] : [])] : []));
  }

  // -------------------------------------------------------------- the main part
  const nameField = el('input', { type: 'text', maxLength: 60, enterKeyHint: 'done', title: t('code.name'), placeholder: t('code.name'), oninput: () => {
    if (editor) rename(nameField.value);
  } });
  nameField.setAttribute('aria-label', t('code.name'));
  const undo = iconButton('undo', t('lab.undo'), () => editor.undo()), redo = iconButton('redo', t('lab.redo'), () => editor.redo()), search = iconButton('find', t('code.find'), () => editor.find());
  const first = iconButton('first', t('code.from_start'), fromStart);
  first.title += ' (Ctrl+Enter)';
  const field = el('div', { className: 'code-field' }, el('p', { className: 'note' }, t('code.loading')));
  const bar = el('div', { className: 'code-bar' }, nameField, first, undo, redo, search);
  const real = onTree({ connection, page, t, seconds: () => (live && page.screen.isLentTo(guest) && !view.paused ? view.seconds() : null) });
  const head = el('div', { className: 'code-head' }, bar, real.box, said, help), main = el('div', { className: 'code-main' }, head, real.note, news, stranger, field);
  function drawBar() {
    const can = editor?.can() ?? {};
    undo.disabled = !can.undo;
    redo.disabled = !can.redo;
    search.disabled = !editor;
    first.disabled = !live;
    lineButton.hidden = !trouble?.line;
    if (trouble?.line) lineButton.textContent = t('code.to_line', { line: trouble.line });
    fixButton.hidden = !trouble?.fix;
    if (trouble?.fix) fixButton.textContent = t('code.import_it', { name: trouble.fix });
    restart.hidden = !stopped;
    said.classList.toggle('wrong', !!trouble);
    stranger.hidden = !work || work.trusted;
  }
  stranger.append(el('p', {}, t('code.stranger')), button(t('code.run'), fromStart, 'plain main'));

  // ------------------------------------------------------------ beside it: the tabs
  const panel = el('div', { className: 'code-panel' }), tabs = el('div', { className: 'code-tabs' }, ...TABS.map(name => el('button', { type: 'button', value: name, textContent: t(`code.tabs.${name}`), onclick: () => {
    tab = name;
    drawTab();
  } })));
  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', t('code.tabs_label'));
  const side = el('div', { className: 'code-side' }, tabs, panel), parts = el('div', { className: 'code-parts' }, main, side);

  /** 4, 5, 6, 9 as 4–6, 9. */
  const ranges = list => list.reduce((out, n) => {
    const last = out.at(-1);
    if (last && n === last[1] + 1) last[1] = n;
    else out.push([n, n]);
    return out;
  }, []).map(([a, b]) => (a === b ? a : `${a}–${b}`)).join(', ');
  /** What stands between ` and ` in a text is code. */
  const withCode = text => text.split('`').map((part, k) => (k % 2 ? el('code', {}, part) : part));

  const DRAW = {
    lessons() {
      const { done, step } = progress(), n = work?.lesson;
      const row = el('div', { className: 'code-steps', role: 'group' }, ...Array.from({ length: LESSONS }, (_, k) => {
        const is = done.includes(k + 1), b = el('button', { type: 'button', className: is ? 'done' : '', onclick: () => showLesson(k + 1) }, String(k + 1), ...(is ? [icon('check')] : []));
        b.setAttribute('aria-label', t(is ? 'code.step_solved' : 'code.step', { n: k + 1 }));
        if (k + 1 === n) b.setAttribute('aria-current', 'step');
        return b;
      }));
      if (!n) return [el('p', { className: 'note' }, t('code.intro')), el('p', { className: 'note' }, t('code.to_lessons')), row, el('div', { className: 'row' }, button(t('code.start_lesson', { n: step }), () => showLesson(step), 'plain main'))];
      const known = new Set(work.known), fresh = meaning.wordsOf(work.original).filter(word => !known.has(word)), meant = word => sentenceFor(word, t, has, true);
      const lines = ranges(work.fresh), is = done.includes(n), changed = work.text !== work.original;
      const words = fresh.length ? [el('h4', {}, t('code.words_title')), el('ul', { className: 'code-words' }, ...fresh.map(word => el('li', {}, Object.hasOwn(ALL, word) ? signature(word, t) : el('code', {}, word), ' ', ...withCode(meant(word)))))] : [];
      const ring = el('span', { className: 'code-ring' + (is ? ' done' : '') }, ...(is ? [icon('check')] : []), el('b', {}, t('code.task')), el('span', { className: is ? '' : 'unseen' }, t(is ? 'code.solved' : 'code.not_solved')));
      ring.setAttribute('role', 'status');
      return [row, ...(n === 1 ? [el('p', { className: 'note' }, t('code.intro'))] : []), el('h3', { tabIndex: -1 }, `${n}. ${t(`code.lessons.${n}.title`)}`),
        ...(lines && !changed ? [el('p', { className: 'code-marked' }, t(n === 1 ? 'code.this_line' : 'code.new_lines', { lines }))] : []), el('p', {}, ...withCode(t(`code.lessons.${n}.text`))),
        el('div', { className: 'code-task' + (is ? ' done' : '') }, ring, el('p', {}, ...withCode(t(`code.lessons.${n}.task`))), ...(helping ? [el('p', { className: 'code-hint' }, ...withCode(t(`code.helps.${helping.key}`, helping.values)))] : []), ...(n === 1 ? [el('p', { className: 'note' }, t('code.tasks_note'))] : []),
          el('div', { className: 'row' }, ...(SOLUTIONS[n] ? [button(t(solving ? 'code.solution_hide' : 'code.solution'), () => {
            solving = !solving;
            drawTab();
          })] : []), ...(changed ? [button(t('code.original'), toOriginal)] : work.own ? [button(t('code.own_version'), () => replaceAll(work.own))] : [])),
          ...(solving && SOLUTIONS[n] ? [el('pre', {}, SOLUTIONS[n].map(([, b]) => b.split('\n').filter(line => !SOLUTIONS[n].some(([a]) => a === line)).map(line => line.trim()).join('\n')).join('\n')), el('div', { className: 'row' }, button(t('code.solution_in'), putSolution))] : [])),
        ...words,
        el('div', { className: 'row' }, Object.assign(button(t('code.before'), () => showLesson(n - 1)), { disabled: n === 1 }), Object.assign(button(t('code.next'), () => showLesson(n + 1), 'plain main'), { disabled: n === LESSONS }), ...(changed ? [button(t('code.keep_lesson'), keepLesson)] : []))];
    },
    examples() {
      const ours = el('div', { className: 'code-list' }, ...EXAMPLES.map(name => el('button', { type: 'button', className: 'item', onclick: () => example(name) }, el('b', {}, t(`code.examples.${name}.title`)), el('span', {}, t(`code.examples.${name}.text`)))));
      const inside = el('div', { className: 'blocks' }), more = el('details', { ontoggle: () => {
        if (more.open && !inside.children.length) inside.replaceChildren(...shows().filter(s => !s.name && !s.titles && !s.effect.defaults.recipe).map(s => el('button', { type: 'button', onclick: () => lookInside(s.id) }, thumb(s), el('b', {}, titleOf(s.id)))));
      } },
        el('summary', {}, t('code.inside')), el('p', { className: 'note' }, t('code.inside_note')), inside);
      return [ours, more];
    },
    helpers: () => [el('p', { className: 'note' }, t('code.helpers_note')), ...Object.entries(HELPERS).flatMap(([group, list]) => [el('h3', {}, t(`code.groups.${group}`)), el('div', { className: 'code-list' }, ...Object.keys(list).map(name => el('button', { type: 'button', className: 'item', onclick: () => insert(name) }, helperCard(name, { t, has, example: false }))))])],
    settings() {
      const own = live?.made.defaults ?? {}, set = values => tune(changed(values, own));
      const all = live ? [...shuffle({ own, t, set: seeds => {
        tune({ ...live.tuned, ...changed(seeds, own) });
        drawTab();
      } }), ...controls({ own, now: { ...own, ...live.tuned }, t, set })] : [];
      return [el('p', { className: 'note' }, t(!live ? 'code.run_first' : all.length ? 'code.settings_note' : 'code.no_settings')), ...all];
    },
    check() {
      const list = checked?.map(({ key, value, verdict }) => {
        const good = verdict === 'good';
        return el('li', { className: good ? '' : 'weak' }, el('b', {}, t(`code.checks.${key}.name`)), el('span', {}, value === null ? t(`code.checks.${key}.${verdict}_short`) : t(`code.checks.${key}.value`, { n: value.toLocaleString(language()) })), el('p', {}, t(`code.checks.${key}.${verdict}`)));
      });
      const progress = el('progress', { max: 1, value: 0, hidden: !checking });
      progress.setAttribute('aria-label', t('code.checking'));
      return [el('p', { className: 'note' }, t(live ? 'code.check_note' : 'code.run_first')), el('div', { className: 'row' }, Object.assign(button(t('code.check'), () => measure(progress), 'plain main'), { disabled: !live || !!checking })), progress, ...(list ? [el('ul', { className: 'code-checks' }, ...list)] : [])];
    },
    files() {
      return [el('div', { className: 'row' }, button(t('code.save_file'), saveWork), button(t('code.open_file'), openFile), button(t('code.share'), async () => {
        const url = await link();
        if (url) page.share(url, work.name);
      })),
        el('p', { className: 'note' }, t('code.kept_note')),
        el('h3', {}, t('code.to_tree')), el('p', {}, t('code.to_tree_text', { file: fileName(work.name) }), ' ', el('a', { href: `${PROJECT}/blob/main/docs/effects${language() === 'hu' ? '.hu' : ''}.md`, target: '_blank', rel: 'noopener' }, t('code.to_tree_more')))];
    },
  };
  function drawTab() {
    for (const b of tabs.children) b.setAttribute('aria-pressed', b.value === tab);
    panel.replaceChildren(...DRAW[tab]());
  }
  /** Puts a helper where the cursor is, with its arguments as fields to fill, and its name into the import line. */
  function insert(name) {
    if (!editor) return;
    if (editor.selection().to <= source.importsEnd(work.text)) return tell('code.place_first');
    editor.put(name);
  }

  // ------------------------------------------------- what the word at the cursor means
  const how = { t, has };
  const inLesson = () => !!work?.lesson;
  let tabHint = false;             // whether the line under the editor says how to get to the next argument
  /** The first time that somebody gets a helper with several arguments. */
  function filling(n) {
    if (n > 1 && !progress().tab && !matchMedia('(pointer: coarse)').matches) {
      tabHint = true;
      remember({ tab: true });
    }
  }
  function describe(found, text, top) {
    return { ...how, inLesson: inLesson(), written: found && text.slice(found.from, found.to), value: found?.kind === 'setting' ? meaning.defaultsIn(text, top)[found.name] : undefined };
  }
  /** The line under the editor: where one is in the arguments of a function, and what the word there means. */
  function cursor(text, top, pos) {
    const found = meaning.meaningAt(text, top, pos), call = meaning.callAt(text, top, pos), line = lineFor(found, describe(found, text, top)), hint = tabHint && call ? [el('b', {}, t('code.tab_next'))] : [];
    if (!hint.length) tabHint = false;
    if (call && found?.name !== call.name) {
      const arg = ALL[call.name].args[call.k];
      return help.replaceChildren(signature(call.name, t, call.k), el('span', {}, ...(line ? [line.head, ' – ', line.text] : [el('code', {}, arg === 'colourOf' ? '=>' : arg), ' – ', argumentText(call.name, arg, t, has)])), ...hint);
    }
    help.replaceChildren(...(line ? [line.head, el('span', {}, line.text)] : [el('span', {}, t('code.help_here'))]));
  }
  const noWord = () => help.replaceChildren(el('span', {}, t('code.help_here')));
  function card(text, top, pos) {
    const found = meaning.meaningAt(text, top, pos), dom = found && cardFor(found, describe(found, text, top));
    return dom && { from: found.from, to: found.to, dom };
  }
  /** What can stand where somebody types: after `settings.` the settings, after `Math.` the usual, else our functions and the names in the text. */
  function complete({ text, top, pos, object }) {
    const beside = matchMedia('(min-width:700px)').matches, info = dom => (beside ? { info: () => dom() } : {});
    if (object === 'Math') return MATH.map(name => ({ label: name, type: 'function', detail: '', ...info(() => el('div', { className: 'card-help' }, el('p', {}, t(`helpers.math.${name}`)))) }));
    if (object === 'place') return LED.map(name => ({ label: name, type: 'property', detail: '', ...info(() => el('div', { className: 'card-help' }, el('p', {}, t(`helpers.words.${name}`)))) }));
    if (object !== null) return object === meaning.argumentNames(text, top).settings ? Object.entries(meaning.defaultsIn(text, top)).map(([name, value]) => ({ label: name, type: 'property', detail: value })) : [];
    // What the code uses already comes first.
    const known = new Set(NAMES), used = new Set(source.imported(text));
    return [...NAMES.map(name => ({ label: name, type: 'function', helper: name, boost: used.has(name) ? 50 : 0, ...info(() => helperCard(name, how)) })), ...meaning.ownNames(text, top).filter(name => !known.has(name)).map(name => ({ label: name, type: 'variable', boost: 40 }))];
  }

  // ------------------------------------------------------------- tuning it
  let writing = 0, write = () => {};
  /** At once on the screen, and a moment later in the text: what the sliders say is what the file says. */
  function tune(tuned) {
    live.tuned = tuned;
    live.stream.tune(tuned);
    real.tune(tuned);
    clearTimeout(writing);
    const { made, text } = live;
    write = () => {
      clearTimeout(writing);
      write = () => {};
      if (live?.text !== text || work.text !== text) return;
      const changes = source.settingsInto(work.text, { ...made.defaults, ...tuned });
      if (!changes.length) return;
      editor.change(changes, { silent: true });
      work.text = live.text = lastGood = editor.text();
      keep();
      drawBar();
    };
    writing = setTimeout(() => write(), 300);
  }

  // ----------------------------------------------------------- measuring it
  async function measure(progress) {
    const { text, tuned, made } = live, one = checking = openBox(text, layout, { leds });
    checked = null;
    drawTab();
    sawSomething('check');
    const shown = () => panel.querySelector('progress');
    try {
      await one.ready;
      checked = await check(one, tuned, { night: made.mood === 'night', told: share => {
        const p = shown();
        if (p) p.value = share;
      } });
    }
    catch (e) { if (checking === one) fail(e, text, 0); }
    one.close();
    if (checking !== one || closed) return;
    checking = null;
    if (tab === 'check') drawTab();
  }

  // ------------------------------------------------------------------ the start
  /** On a phone the tree stands over the text that scrolls away under it, and so do the buttons. */
  const covered = () => {
    const { position, top } = getComputedStyle(head);
    return position === 'sticky' ? Math.max(0, parseFloat(top) || 0) + head.offsetHeight : 0;
  };
  /** What was on the screen before goes on, even if the text has a mistake by now. */
  async function comeBack(from) {
    if (lastGood && lastGood !== work.text) {
      const mine = work;
      await run({ again: true, from, text: lastGood });
      if (closed || work !== mine) return;
    }
    run({ from });
  }
  function resume(w, { from, inPlace } = {}) {
    work = w;
    trouble = null;
    stopped = false;
    inform(isHomeless(w.key) ? 'code.not_kept' : null);
    work.name = source.titleIn(work.text, language()) ?? work.name;
    if (!inPlace) editor.open(work.text);
    editor.mark(null);
    if (!inPlace) editor.fresh(work.fresh && work.text === work.original ? work.fresh : []);
    nameField.value = work.name;
    stop();
    say('');
    noWord();
    if (!work.trusted) real.waits();
    else if (endedBadly(work.key)) {
      stopped = true;
      real.waits();
      tell('code.ended_badly');
    } else comeBack(from);
    drawBar();
    drawTab();
  }
  async function start() {
    const word = received;
    received = null;
    const [editing, reading, saying, own, text, , words] = await Promise.all([import('./code/editor.js'), import('./code/source.js'), import('./code/meaning.js'), page.picture.layout(), word ? unpackCode(word) : null, need('helpers'), language() === 'en' ? {} : import(`../../locales/${language()}/comments.js`).then(m => m.default, () => ({}))]);
    if (closed) return;
    source = reading;
    meaning = saying;
    sentences = words;
    layout = own;
    leds = layout.strings.map(s => s.points.length);
    const phrases = Object.fromEntries(['Find', 'Replace', 'next', 'previous', 'all', 'match case', 'regexp', 'by word', 'replace', 'replace all', 'close', 'current match', 'on line', 'replaced $ matches', 'replaced match on line $', 'Completions', 'Diagnostics', 'No diagnostics', 'Control character'].map(said => [said, t(`code.editor.${said.replace(/ \$|\$ /g, '').replace(/\W/g, '_').toLowerCase()}`)]));
    const host = el('div', { className: 'code-host' });
    field.replaceChildren(host);
    const was = before?.language === language() && before.editing?.doc.toString() === work?.text ? before.editing : undefined;
    editor = editing.createEditor(host, { text: '', was, label: t('code.field'), phrases, colourLabel: t('code.colour'), changed: typed, cursor, card, complete, filling, covered });
    const wanted = wish?.work && ownWorks().find(w => w.key === wish.work);
    if (text) begin({ name: t('code.from_link'), text, trusted: false });
    else if (wanted && wanted.key !== work?.key) {
      lastGood = null;
      resume(wanted);
    }
    else if (wish?.inside) await lookInside(wish.inside);
    else if (wish?.file) await ownFile(wish.file);
    else if (wish?.new && (ownWorks().length || progress().done.length === LESSONS)) blank();
    else if (wish?.new) await showLesson(progress().step);
    else if (work?.lesson && work.text === work.original && before.language !== language()) await showLesson(work.lesson);
    else if (work) resume(work, { from: before?.seconds, inPlace: !!was });
    else if (ownWorks().length) {
      tab = 'files';
      resume(ownWorks()[0]);
    }
    else await showLesson(progress().step);
    if (word && text === null) inform('code.link_damaged');
  }
  const keys = e => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && editor) {
      e.preventDefault();
      e.stopPropagation();
      if (work.trusted) {
        stopped = false;
        run({ again: true });
      }
    }
  };
  box.addEventListener('keydown', keys, true);
  // On a phone the keyboard takes half of the window: the tree makes room for the text while somebody types.
  field.addEventListener('focusin', () => document.body.classList.toggle('typing', matchMedia('(pointer: coarse)').matches));
  field.addEventListener('focusout', () => document.body.classList.remove('typing'));
  // Another tree in the picture: the same goes on there, from the same moment. Nothing of the text is touched.
  let moving = 0, moved = false;     // `moved`: it was not on the screen then, or when nothing might flash any more: it has to be tried anew
  const untree = page.picture.watch(() => {
    clearTimeout(moving);
    moving = setTimeout(async () => {
      const own = await page.picture.layout();
      if (closed || !editor) return;
      write();
      layout = own;
      leds = layout.strings.map(s => s.points.length);
      moved = !page.screen.isLentTo(guest);
      if (live && !moved) comeBack(view.seconds());
    }, 200);
  });
  let mayFlash = page.state()?.flashing !== false;
  const unlisten = page.listen(state => {
    const now = state.flashing !== false;
    if (mayFlash && !now && live) {
      if (page.screen.isLentTo(guest)) run();
      else moved = true;
    }
    mayFlash = now;
  });
  box.replaceChildren(parts);
  drawBar();
  start().catch(e => {
    console.error(e);
    field.replaceChildren(el('p', { className: 'note wrong' }, t('code.not_loaded')));
  });

  return () => {
    write();
    closed = true;
    turn++;
    keepNow();
    clearTimeout(soon);
    clearTimeout(writing);
    removeEventListener('pagehide', keepNow);
    unlisten();
    untree();
    clearTimeout(moving);
    real.close();
    trying?.close();
    live?.box.close();
    checking?.close();
    wentWell();
    if (work) left = { work, tab, good: lastGood, editing: editor?.close() ?? before?.editing, language: opened, seconds: live ? view.seconds() : before?.seconds ?? 0 };
    page.screen.giveBack();
    document.body.classList.remove('typing');
    style.remove();
  };
}
