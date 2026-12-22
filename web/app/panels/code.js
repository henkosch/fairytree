/* The effect editor: write an effect as a program and see it on the 3D tree
 * while you type. The same file works in data/effects/ on a real tree.
 *
 * The code runs in a closed box (../sandbox/), on this screen only; the server
 * never gets it. What came with a link or a file is shown, but does not run
 * before its reader says so.
 */
import { shows } from '../catalogue.js';
import { button, el } from '../dom.js';
import { thumb } from '../drawn.js';
import { current as language, has } from '../i18n.js';
import { titleOf } from '../names.js';
import { freeName, ownRow } from '../own-list.js';
import { FPS, openBox } from '../sandbox/box.js';
import { fromServer } from '../sandbox/library.js';
import { flashes, record } from '../sandbox/recording.js';
import { streamOf } from '../sandbox/stream.js';
import { screenLink } from '../screen.js';
import { changed } from '../settings.js';
import { controls, shuffle } from '../tuning.js';
import { check } from './code/checks.js';
import { EXAMPLES, HELPERS, LESSONS, nameOf } from './code/lists.js';
import { LARGEST, packCode, unpackCode } from './code/links.js';
import { explain, missingHelper } from './code/problems.js';
import { dropWork, endedBadly, fileName, keepWork, newKey, starting, wentWell, works } from './code/works.js';

export const title = 'code.title';
/** It needs more room beside the tree than the others. */
export const wide = true;

const NAMES = Object.values(HELPERS).flat().map(nameOf);
const TABS = ['lessons', 'examples', 'helpers', 'settings', 'check', 'files'];
/** What a new effect begins with. */
const NEW_TEXT = `import { paintBy } from 'magic-fairy-tree';

export default {
  title: '@',
  defaults: { warm: [255, 90, 8] },
  colors(t, p) {
    return paintBy(p, height => p.warm.map(v => v * (0.1 + 0.5 * height)));
  },
};
`;
const TYPING_MS = 500, KEEPING_MS = 400;

/** What was worked on when the editor was closed, also when only another tree or language was chosen:
 * { work, tab, lesson, good, editing, language, seconds }; `good` is the last text that worked. `work` is { key, name, text, mine }. */
let left = null, received = null;
const deleted = new Set();       // the keys of those that are not to be gone on with
/** A link brought a program: it is there when the editor opens. */
export function receive(word) { received = word; }

export function open(box, { connection, view, page, t }) {
  const before = left;
  let work = left?.work ?? null, tab = left?.tab ?? 'lessons', lesson = left?.lesson ?? 0;
  let editor = null, source = null, layout = null, leds = [], closed = false;
  let live = null;                 // what is on the screen: { text, box, stream, made, tuned }
  let trying = null, turn = 0;     // the box of a newer version that has to show first what it can do
  let lastGood = before?.good ?? null;     // the last text of this work that worked
  let trouble = null;              // the mistake that is shown: { line, column, said, fix }
  let checked = null, checking = null;

  const icon = name => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), u = document.createElementNS(s.namespaceURI, 'use'); u.setAttribute('href', '#i-' + name); s.setAttribute('aria-hidden', 'true'); s.append(u); return s; };
  const iconButton = (name, label, onclick) => { const b = el('button', { type: 'button', className: 'round', title: label, onclick }, icon(name)); b.setAttribute('aria-label', label); return b; };
  const style = document.head.appendChild(el('link', { rel: 'stylesheet', href: new URL('./code/code.css', import.meta.url).href }));

  // ------------------------------------------------------------- keeping it
  let keeping = 0;
  function keep() {
    clearTimeout(keeping); keeping = 0; deleted.delete(work.key);
    const kept = keepWork(work); if (!kept) tell('code.not_kept'); else if (kept === 'beside') { inform('code.beside'); if (tab === 'files') drawTab(); }
  }
  const keepSoon = () => { clearTimeout(keeping); keeping = setTimeout(keep, KEEPING_MS); };
  const keepNow = () => { if (keeping) keep(); };
  addEventListener('pagehide', keepNow);

  // --------------------------------------------------------------- running it
  let soon = 0;
  /** The person changed the text. */
  function typed(text) {
    slowly = 0;
    work.text = text; called(source.titleIn(text, language())); keepSoon(); drawBar();
    checking?.close(); if (checked || checking) { checking = checked = null; if (tab === 'check') drawTab(); }
    clearTimeout(soon);
    if (work.mine) soon = setTimeout(run, TYPING_MS);
  }
  const dark = { id: 'code', defaults: {}, colors: (t, { string }) => Array.from({ length: leds[string - 1] ?? 0 }, () => [0, 0, 0]) };
  /** The title in the code is the name of the effect: here, in the list, and on the card it gets on a tree. */
  function called(title) { if (title && title !== work.name) { work.name = title; if (nameField !== document.activeElement) nameField.value = title; page.borrow(guest); } }
  /** The other way round: the name in the field goes into the code. A program that has no place for it only keeps the name. */
  function rename(name) {
    const change = source.titleInto(work.text, name, language()), isLive = live?.text === work.text;
    work.name = name;
    if (change) { editor.change(change, { silent: true }); work.text = editor.text(); if (isLive) live.text = lastGood = work.text; }
    keepSoon(); drawBar(); page.borrow(guest);
  }
  const guest = { name: () => work.name || t('code.unnamed'), link, tune() { tab = 'settings'; drawTab(); if (narrow()) side.scrollIntoView({ block: 'start' }); } };
  function stop() {
    turn++; clearTimeout(soon);
    trying?.close(); live?.box.close(); trying = live = null;
    checking?.close(); checking = checked = null;
    view.play(dark, {}, { at: 0, blend: 0.3 }); page.borrow(guest);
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
    const slow = setTimeout(() => { trouble = null; editor.mark(null); say(t('code.trying')); drawBar(); }, 700), over = () => clearTimeout(slow);
    try {
      made = await one.ready;
      // As it begins, now, and later: some mistakes wait.
      for (asked of [0, at, at + 60 * FPS]) await one.frames(asked, 3, {});
      if (page.state()?.flashing === false && await flashes(await record(one, {}, { seconds: 15 }), leds)) throw Object.assign(new Error(), { problem: { flashing: true } });
    } catch (e) {
      one.close(); over();
      if (mine !== turn || closed) return;
      trying = null;
      wentWell();
      return fail(e, text, asked);
    }
    over();
    if (mine !== turn || closed) return one.close();
    trying = null; wentWell();
    const old = live, stream = streamOf(one, {}, (problem, over) => { if (live?.box === one) fail({ problem }, text, Math.floor(view.seconds() * FPS), over); });
    live = { text, box: one, stream, made, tuned: {} }; lastGood = text;
    page.borrow(guest);
    view.play(stream.effect, {}, { at: at / FPS, blend: 0.3 });
    old?.box.close();
    // It runs, but every string would show something else.
    const chance = source.unsteady(text);
    trouble = chance ? { line: chance.line, column: 1, said: t(chance.clock ? 'code.wrong.clock' : 'code.wrong.random', chance) } : null;
    editor.mark(trouble); say(trouble?.said ?? ''); drawBar();
    if (tab === 'settings' || tab === 'check') drawTab();
  }
  /** Something is wrong with this text: which line, and what. */
  async function fail(e, text, at) {
    let problem = e.problem ?? { message: e.message };
    if (problem.reason === 'closed') return;
    if (problem.reason === 'endless') {
      // With every loop counted it came to an end: then it was only slow, and may try again.
      if (text === work.text) { trouble = null; editor.mark(null); say(explain(problem, t, has)); }
      const found = await findLoop(text, at);
      if (found?.ends && !closed && text === work.text && slowly < 2) { slowly++; return run(); }
      problem = found?.line ? found : problem;
    }
    if (closed || text !== work.text) return;
    // Browsers say this in many ways, and none says where.
    const foreign = !problem.line && !problem.reason && source.foreignImport(text);
    if (foreign) problem = { line: foreign, message: '', foreign: true };
    const said = problem.foreign ? t('code.wrong.no_such_file') : problem.flashing ? t('code.flashes') : problem.library ? t('code.wrong.no_sandbox') : explain(problem, t, has);
    trouble = { line: problem.line, column: problem.column, said, fix: missingHelper(problem) };
    editor.mark(trouble.line ? trouble : null);
    say(said); drawBar();
  }
  let slowly = 0;                  // how often this text was too slow for our patience
  /** The same once more, with every loop counted: the one that never ends says its line. `ends` if there is none. */
  async function findLoop(text, at) {
    const counting = openBox(source.countingLoops(text), layout, { leds, patience: { library: 60, code: 14, frames: 14 } });
    try { await counting.ready; await counting.frames(at, 3, {}); return { ends: true }; } catch (e) { return e.problem?.loop ? e.problem : null; } finally { counting.close(); }
  }

  // ------------------------------------------------------- another one to work on
  function begin(next) {
    keepNow(); goIn();
    work = { key: newKey(), mine: true, ...next };
    work.name = source.titleIn(work.text, language()) ?? work.name;
    trouble = lastGood = null; inform(null);
    editor.open(work.text); editor.mark(null);
    nameField.value = work.name;
    stop(); say('');
    if (work.mine) run({ again: true }); else keep();
    drawBar(); drawTab();
    if (narrow()) parts.scrollIntoView({ block: 'start' });
  }
  /** Whether the tabs stand below the code, not beside it. */
  const narrow = () => getComputedStyle(parts).gridTemplateColumns.split(' ').length < 2;
  /** A small one that works, all of it selected: whoever brings code only has to paste it. */
  function blank() { begin({ name: '', text: NEW_TEXT.replace('@', t('lab.unnamed').replace(/'/g, '’')) }); keep(); editor.all(); }
  async function example(name, called) { begin({ name: called, text: await fromServer(name) }); }
  /** One of our own effects, as a file that stands alone. */
  async function lookInside(id) {
    const [file, english] = await Promise.all([source.fileOf(id, fromServer), import('../../locales/en/effects.js')]), here = titleOf(id);
    const text = await source.standingAlone(id, file, { read: fromServer, helpers: NAMES, title: { en: english.default[id].title, ...(language() !== 'en' && { [language()]: here }) } });
    begin({ name: here, text });
  }
  function openFile() {
    const input = el('input', { type: 'file', accept: '.js,text/javascript' });
    input.onchange = async () => {
      const file = input.files[0];
      if (!file) return;
      if (file.size > LARGEST) { goIn(); return tell('code.file_large'); }
      begin({ name: file.name.replace(/\.js$/, ''), text: (await file.text()).replace(/^\uFEFF/, '').replaceAll('\r', ''), mine: false });
    };
    input.click();
  }
  function saveFile() {
    const url = URL.createObjectURL(new Blob([work.text], { type: 'text/javascript' }));
    el('a', { href: url, download: fileName(work.name) }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  const PUBLIC = 'https://henkosch.github.io/magic-fairy-tree/';
  async function link() {
    const word = await packCode(work.text).catch(() => null);
    if (!word) { tell('code.link_long'); return null; }
    return `${connection.can.clips ? PUBLIC : location.origin + location.pathname}#code=${word}${screenLink(page.shown3d())}`;
  }

  // --------------------------------------------------------------- what is said
  const note = el('p', { className: 'code-note' });
  note.setAttribute('role', 'status');
  const lineButton = button('', () => editor.show(trouble.line)), fixButton = button('', () => { const change = source.importing(work.text, [trouble.fix]); if (change) editor.change(change); });
  const stranger = el('div', { className: 'away', hidden: true }), news = el('div', { className: 'away', hidden: true }, el('p')), said = el('div', { className: 'code-said' }, note, lineButton, fixButton);
  function say(text) { note.textContent = text; }
  const tell = key => say(t(key));
  /** Something that has to be read: it stays until another effect is begun. */
  function inform(key) { news.hidden = !key; news.firstElementChild.textContent = key ? t(key) : ''; }

  // -------------------------------------------------------------- the main part
  const nameField = el('input', { type: 'text', maxLength: 60, enterKeyHint: 'done', title: t('code.name'), placeholder: t('code.name'), oninput: () => { if (editor) rename(nameField.value); } });
  nameField.setAttribute('aria-label', t('code.name'));
  const runButton = el('button', { type: 'button', className: 'plain main code-run', onclick: () => { work.mine = true; stranger.hidden = true; keep(); run({ again: true }); } }, icon('play'), el('span', {}, t('code.run')));
  const undo = iconButton('undo', t('lab.undo'), () => editor.undo()), redo = iconButton('redo', t('lab.redo'), () => editor.redo()), search = iconButton('find', t('code.find'), () => editor.find());
  const field = el('div', { className: 'code-field' }, el('p', { className: 'note' }, t('code.loading')));
  const bar = el('div', { className: 'code-bar' }, runButton, nameField, undo, redo, search);
  const head = el('div', { className: 'code-head' }, bar, said), main = el('div', { className: 'code-main' }, head, news, stranger, field);
  function drawBar() {
    const can = editor?.can() ?? {};
    undo.disabled = !can.undo; redo.disabled = !can.redo; search.disabled = runButton.disabled = !editor;
    lineButton.hidden = !trouble?.line; if (trouble?.line) lineButton.textContent = t('code.to_line', { line: trouble.line });
    fixButton.hidden = !trouble?.fix; if (trouble?.fix) fixButton.textContent = t('code.import_it', { name: trouble.fix });
    runButton.classList.toggle('named', !live);          // while a text asks for it by its name
    said.classList.toggle('wrong', !!trouble);
    stranger.hidden = !work || work.mine;
  }
  stranger.append(el('p', {}, t('code.stranger')));

  // -------------------------------------------- one level above it: one's own effects
  const home = el('div', { className: 'code-home', hidden: true });
  /** To the text; "back" leads to the list. */
  function goIn() { page.inside(goHome, t('lab.mine')); home.hidden = true; parts.hidden = false; }
  function goHome() {
    write(); keepNow();
    const mine = works(), open = w => { goIn(); if (!editor) work = w; else if (w.key !== work.key) { lastGood = null; resume(w); } };
    const begins = (key, act) => Object.assign(button(t(key), act), { disabled: !editor });
    /** Under a name of its own, which has to stand in the code as well. */
    const copy = ({ text, name, mine: own }) => {
      const other = freeName(name || t('code.unnamed'), mine.map(w => w.name)), change = source?.titleInto(text, other, language());
      keepWork({ key: newKey(), name: other, text: change ? source.patched(text, [change]) : text, mine: own }); goHome();
    };
    home.replaceChildren(el('h3', {}, t('lab.new')), el('div', { className: 'row' }, begins('lab.empty', blank), begins('code.tabs.lessons', () => { tab = 'lessons'; lesson = 0; example('effects/lessons/1.js', t('code.lesson_name', { n: 1 })); }), begins('code.tabs.examples', () => { tab = 'examples'; drawTab(); goIn(); }), begins('code.open_file', openFile)),
      el('h3', {}, t('lab.mine')), mine.length ? el('ul', { className: 'layers' }, ...mine.map(w => ownRow({ id: w.key, name: w.name || t('code.unnamed'), playing: w.key === work?.key,
        open: () => open(w), copy: () => copy(w), remove: () => { deleted.add(w.key); dropWork(w.key); goHome(); } }, t))) : el('p', { className: 'note' }, t('lab.none')), el('p', { className: 'note' }, t('code.others')));
    parts.hidden = true; home.hidden = false;
  }

  // ------------------------------------------------------------ beside it: the tabs
  const panel = el('div', { className: 'code-panel' }), tabs = el('div', { className: 'code-tabs' }, ...TABS.map(name => el('button', { type: 'button', value: name, textContent: t(`code.tabs.${name}`), onclick: () => { tab = name; drawTab(); } })));
  tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', t('code.tabs_label'));
  const side = el('div', { className: 'code-side' }, tabs, panel), parts = el('div', { className: 'code-parts' }, main, side);

  const DRAW = {
    lessons() {
      const n = lesson + 1, go = by => { lesson += by; drawTab(); panel.querySelector('h3').focus(); };
      const head = el('h3', { tabIndex: -1 }, `${n}. ${t(`code.lessons.${n}.title`)}`);
      return [...(n === 1 ? [el('p', { className: 'note' }, t('code.intro'))] : []), head, el('p', {}, t(`code.lessons.${n}.text`)),
        el('div', { className: 'row' }, button(t('code.try'), () => example(`effects/lessons/${n}.js`, t('code.lesson_name', { n })), 'plain main')),
        el('p', { className: 'code-task' }, el('b', {}, t('code.task')), ' ', t(`code.lessons.${n}.task`)),
        el('div', { className: 'row' }, Object.assign(button(t('code.before'), () => go(-1)), { disabled: n === 1 }), Object.assign(button(t('code.next'), () => go(1)), { disabled: n === LESSONS }), el('span', { className: 'note' }, t('code.of', { n, all: LESSONS })))];
    },
    examples() {
      const ours = el('div', { className: 'code-list' }, ...EXAMPLES.map(name => el('button', { type: 'button', className: 'item', onclick: () => example(`effects/examples/${name}.js`, t(`code.examples.${name}.title`)) }, el('b', {}, t(`code.examples.${name}.title`)), el('span', {}, t(`code.examples.${name}.text`)))));
      const inside = el('div', { className: 'blocks' }), more = el('details', { ontoggle: () => { if (more.open && !inside.children.length) inside.replaceChildren(...shows().filter(s => !s.name && !s.titles && !s.effect.defaults.recipe).map(s => el('button', { type: 'button', onclick: () => lookInside(s.id) }, thumb(s), el('b', {}, titleOf(s.id))))); } },
        el('summary', {}, t('code.inside')), el('p', { className: 'note' }, t('code.inside_note')), inside);
      return [ours, more];
    },
    helpers: () => [el('p', { className: 'note' }, t('code.helpers_note')), ...Object.entries(HELPERS).flatMap(([group, list]) => [el('h3', {}, t(`code.groups.${group}`)), el('div', { className: 'code-list' }, ...list.map(text => el('button', { type: 'button', className: 'item', onclick: () => insert(text) }, el('code', {}, text), el('span', {}, t(`code.helpers.${nameOf(text)}`)))))])],
    settings() {
      const own = live?.made.defaults ?? {}, set = values => tune(changed(values, own));
      const all = live ? [...shuffle({ own, t, set: seeds => { tune({ ...live.tuned, ...changed(seeds, own) }); drawTab(); } }), ...controls({ own, now: { ...own, ...live.tuned }, t, set })] : [];
      return [el('p', { className: 'note' }, t(!live ? 'code.run_first' : all.length ? 'code.settings_note' : 'code.no_settings')), ...all];
    },
    check() {
      const list = checked?.map(({ key, value, verdict }) => { const good = verdict === 'good'; return el('li', { className: good ? '' : 'weak' }, el('b', {}, t(`code.checks.${key}.name`)), el('span', {}, value === null ? t(`code.checks.${key}.${verdict}_short`) : t(`code.checks.${key}.value`, { n: value.toLocaleString(language()) })), el('p', {}, t(`code.checks.${key}.${verdict}`))); });
      const progress = el('progress', { max: 1, value: 0, hidden: !checking });
      progress.setAttribute('aria-label', t('code.checking'));
      return [el('p', { className: 'note' }, t(live ? 'code.check_note' : 'code.run_first')), el('div', { className: 'row' }, Object.assign(button(t('code.check'), () => measure(progress), 'plain main'), { disabled: !live || !!checking })), progress, ...(list ? [el('ul', { className: 'code-checks' }, ...list)] : [])];
    },
    files() {
      return [el('div', { className: 'row' }, button(t('code.save_file'), saveFile), button(t('code.open_file'), openFile), button(t('code.share'), async () => { const url = await link(); if (url) page.share(url, work.name); })),
        el('p', { className: 'note' }, t('code.kept_note')),
        el('h3', {}, t('code.to_tree')), el('p', {}, t('code.to_tree_text', { file: fileName(work.name) }), ' ', el('a', { href: `https://github.com/henkosch/magic-fairy-tree/blob/main/docs/effects${language() === 'hu' ? '.hu' : ''}.md`, target: '_blank', rel: 'noopener' }, t('code.to_tree_more')))];
    },
  };
  function drawTab() {
    for (const b of tabs.children) b.setAttribute('aria-pressed', b.value === tab);
    panel.replaceChildren(...DRAW[tab]());
  }
  /** Puts a helper where the cursor is, and its name into the import line. */
  function insert(text) {
    if (!editor) return;
    const { from, to } = editor.selection();
    if (to <= source.importsEnd(work.text)) return tell('code.place_first');
    const change = source.importing(work.text, [nameOf(text)]), into = { from, to, insert: text };
    const before = change && change.from <= from ? change.insert.length - (change.to - change.from) : 0;
    editor.change([into, ...(change && !(from > change.from && from < change.to) ? [change] : [])], { select: { from: from + before, to: from + before + text.length } });
    editor.focus();
  }

  // ------------------------------------------------------------- tuning it
  let writing = 0, write = () => {};
  /** At once on the screen, and a moment later in the text: what the sliders say is what the file says. */
  function tune(tuned) {
    live.tuned = tuned; live.stream.tune(tuned);
    clearTimeout(writing);
    const { made, text } = live;
    write = () => {
      clearTimeout(writing); write = () => {};
      if (live?.text !== text || work.text !== text) return;
      const changes = source.settingsInto(work.text, { ...made.defaults, ...tuned });
      if (!changes.length) return;
      editor.change(changes, { silent: true });
      work.text = live.text = lastGood = editor.text(); keep(); drawBar();
    };
    writing = setTimeout(() => write(), 300);
  }

  // ----------------------------------------------------------- measuring it
  async function measure(progress) {
    const { text, tuned, made } = live, one = checking = openBox(text, layout, { leds });
    checked = null; drawTab();
    const shown = () => panel.querySelector('progress');
    try { await one.ready; checked = await check(one, tuned, { night: made.mood === 'night', told: share => { const p = shown(); if (p) p.value = share; } }); }
    catch (e) { if (checking === one) fail(e, text, 0); }
    one.close();
    if (checking !== one || closed) return;
    checking = null;
    if (tab === 'check') drawTab();
  }

  // ------------------------------------------------------------------ the start
  /** On a phone the tree stands over the text that scrolls away under it, and so do the buttons. */
  const covered = () => { const { position, top } = getComputedStyle(head); return position === 'sticky' ? Math.max(0, parseFloat(top) || 0) + head.offsetHeight : 0; };
  const suggestions = () => NAMES.map(name => ({ label: name, info: t(`code.helpers.${name}`), write(from, to) {
    const change = source.importing(work.text, [name]);
    editor.change([{ from, to, insert: name }, ...(change && !(from >= change.from && from <= change.to) ? [change] : [])]);
    const end = from + name.length + (change && change.from <= from ? change.insert.length - (change.to - change.from) : 0);
    editor.change([], { select: { from: end, to: end } });
  } }));
  /** What was on the screen before goes on, even if the text has a mistake by now. */
  async function comeBack(from) {
    if (lastGood && lastGood !== work.text) { const mine = work; await run({ again: true, from, text: lastGood }); if (closed || work !== mine) return; }
    run({ from });
  }
  function resume(w, { from, inPlace } = {}) {
    work = w; trouble = null; inform(null);
    work.name = source.titleIn(work.text, language()) ?? work.name;
    if (!inPlace) editor.open(work.text); editor.mark(null); nameField.value = work.name;
    stop(); say('');
    if (!work.mine) { /* first it has to be read */ } else if (endedBadly(work.key)) tell('code.ended_badly'); else comeBack(from);
    drawBar(); drawTab();
  }
  async function start() {
    const word = received; received = null;
    const [editing, reading, own, text] = await Promise.all([import('./code/editor.js'), import('./code/source.js'), page.layout(), word ? unpackCode(word) : null]);
    if (closed) return;
    source = reading; layout = own; leds = layout.strings.map(s => s.points.length);
    const phrases = Object.fromEntries(['Find', 'Replace', 'next', 'previous', 'all', 'match case', 'regexp', 'by word', 'replace', 'replace all', 'close', 'current match', 'on line', 'replaced $ matches', 'replaced match on line $', 'Completions', 'Diagnostics', 'No diagnostics', 'Control character'].map(said => [said, t(`code.editor.${said.replace(/ \$|\$ /g, '').replace(/\W/g, '_').toLowerCase()}`)]));
    const host = el('div', { className: 'code-host' });
    field.replaceChildren(host);
    const was = before?.language === language() && before.editing?.doc.toString() === work?.text ? before.editing : undefined;
    editor = editing.createEditor(host, { text: '', was, label: t('code.field'), phrases, changed: typed, complete: suggestions, covered });
    if (text) begin({ name: t('code.from_link'), text, mine: false });
    else if (work) resume(work, { from: before?.seconds, inPlace: !!was });
    else if (works().length) { tab = 'files'; resume(works()[0]); }
    else await example('effects/lessons/1.js', t('code.lesson_name', { n: 1 }));
    if (word && text === null) inform('code.link_damaged');
    if (!home.hidden) goHome();
  }
  const keys = e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && editor) { e.preventDefault(); e.stopPropagation(); runButton.click(); } };
  box.addEventListener('keydown', keys, true);
  let mayFlash = page.state()?.flashing !== false;
  const unlisten = page.listen(state => { const now = state.flashing !== false; if (mayFlash && !now && live) run(); mayFlash = now; });
  box.replaceChildren(home, parts);
  if (deleted.has(work?.key)) { work = null; lesson = 0; }
  // From the menu to the list, if there is one. With another language or tree it goes on where it was.
  if (works().length && !received && !history.state?.inside) goHome(); else goIn();
  drawBar();
  start().catch(e => { console.error(e); field.replaceChildren(el('p', { className: 'note wrong' }, t('code.not_loaded'))); });

  return () => {
    write();
    closed = true; turn++; keepNow(); clearTimeout(soon); clearTimeout(writing);
    removeEventListener('pagehide', keepNow); unlisten();
    trying?.close(); live?.box.close(); checking?.close();
    wentWell();
    if (work) left = { work, tab, lesson, good: lastGood, editing: editor?.close() ?? before?.editing, language: language(), seconds: live ? view.seconds() : before?.seconds ?? 0 };
    page.borrow(null);
    style.remove();
  };
}
