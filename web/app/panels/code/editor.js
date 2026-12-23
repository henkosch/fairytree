/* The effect editor once everything is loaded: the text, what runs it, the
 * tutorial and the pages beside it get to know each other here.
 */
import { current as language, t } from '../../ui/i18n.js';
import { fromServer } from '../../sandbox/library.js';
import { guestFor } from './guest.js';
import { openOutside } from './outside.js';
import { phrasesIn } from './phrases.js';
import { openRunner } from './runner.js';
import { checkPage } from './tabs/check.js';
import { examplesPage } from './tabs/examples.js';
import { filesPage } from './tabs/files.js';
import { helpersPage } from './tabs/helpers.js';
import { lessonsPage } from './tabs/lessons.js';
import { settingsPage } from './tabs/settings.js';
import { openTuner } from './tuner.js';
import { openTutorial } from './tutorial.js';
import { openWays } from './ways.js';
import { openWordHelp } from './word-help.js';
import { endedBadly, isHomeless } from '../../own/works.js';
import { openWriting } from './writing.js';

/** `frame` has the parts that are there already: { bar, said, tabs, real, help, host, isNarrow(), covered(), show()
 * }. `loaded` is what had to be fetched: { createEditor, source, meaning, sentences, layout }. `editing` is a
 * state of the editor to go on with (editor.js), or undefined. */
export function openDesk({ view, page }, frame, { createEditor, source, meaning, sentences, layout }, editing) {
  const { bar, said, tabs, real } = frame;
  const modules = { source, meaning };
  let trouble = null; // what is marked in the text (problems.js)

  const writing = openWriting(source);
  const outside = openOutside({ writing, said, page });
  const guest = guestFor({ writing, runner: () => runner, link: outside.link, tune: showSettings });
  const runner = openRunner({ view, page, writing, real, guest, modules, tell: heard, report });
  const tuner = openTuner({ writing, runner, source, rewrite });
  const readFile = async name => meaning.translated(await fromServer(name), sentences);
  const desk = { begin, resume, replaceAll, isOpen: () => runner.tree !== null };
  const tutorial = openTutorial({
    writing,
    runner,
    modules,
    said,
    readFile,
    desk,
    redraw: () => tabs.redraw('lessons'),
  });
  const ways = openWays({ source, said, readFile, begin, ownFiles: () => page.state().effects });
  const wordHelp = openWordHelp({ line: frame.help, modules, isLesson: () => !!writing.now?.lesson });
  const checking = checkPage({ runner, redraw: () => tabs.redraw('check'), seen: () => tutorial.saw('check') });
  const { cursor, card, complete, filling } = wordHelp;
  const { covered } = frame;
  const editor = createEditor(frame.host, {
    text: '',
    was: editing,
    label: t('code.field'),
    phrases: phrasesIn(t),
    colourLabel: t('code.colour'),
    changed: typed,
    cursor,
    card,
    complete,
    filling,
    covered,
  });
  runner.moveTo(layout);
  tabs.fill({
    lessons: lessonsPage({ writing, tutorial, modules }),
    examples: examplesPage({ ways, seen: () => tutorial.saw('example') }),
    helpers: helpersPage({ insert }),
    settings: settingsPage({ runner, tune: tuner.tune, redraw: () => tabs.redraw('settings') }),
    check: checking,
    files: filesPage({ writing, save: outside.save, open: ways.openFile, share: outside.share }),
  });

  // --------------------------------------------------------------- what is said
  function drawBar() {
    bar.draw({ can: editor.can(), isLive: !!runner.live });
    said.draw({ trouble, hasBadEnd: runner.hasBadEnd, isStranger: !writing.now.trusted });
  }
  /** The runner has something to say (runner.js). */
  function report(found, text) {
    trouble = found;
    editor.mark(found?.line ? found : null);
    said.say(text);
    drawBar();
  }
  function heard(what) {
    if (what === 'stopped') return checking.reset();
    tabs.redraw('settings', 'check');
    if (writing.now.lesson) tutorial.check();
  }
  writing.listen((what, kept) => {
    // The page says the name, too, unless something else has the screen just now.
    if (what === 'named') {
      bar.showName(writing.now.name);
      if (page.screen.isLentTo(guest)) page.screen.borrow(guest);
    }
    if (what === 'kept') sayKept(kept);
  });
  function sayKept(kept) {
    if (!kept) said.inform('code.not_kept');
    else if (said.informed === 'code.not_kept') said.inform(null);
    if (kept !== 'beside') return;
    said.inform('code.beside');
    tabs.redraw('files');
  }

  // ------------------------------------------------------------- changing the text
  /** The person changed it. */
  function typed(text) {
    const wasOriginal = writing.isOriginal();
    writing.type(text);
    drawBar();
    real.touch();
    tutorial.typed(wasOriginal);
    checking.reset();
    runner.typed();
  }
  /** The page changes it, and what plays goes on: it means the same. */
  function rewrite(changes) {
    const isPlaying = runner.live?.text === writing.now.text;
    editor.change(changes, { silent: true });
    writing.rewrite(editor.text());
    if (isPlaying) runner.isNow(writing.now.text);
    drawBar();
  }
  /** The whole text, as if somebody had typed it: "undo" brings back what was there. */
  function replaceAll(text) {
    editor.change([{ from: 0, to: writing.now.text.length, insert: text }]);
  }
  /** The name in the field goes into the code, too. A program that has no place for it only keeps the name. */
  function rename(name) {
    const change = source.titleInto(writing.now.text, name, language());
    if (change) rewrite([change]);
    writing.rename(name);
  }
  /** Puts a helper where the cursor is, with its arguments as fields to fill, and its name into the import line. */
  function insert(name) {
    if (editor.selection().to <= source.importsEnd(writing.now.text)) return said.tell('code.place_first');
    editor.put(name);
  }
  function importIt() {
    const change = source.importing(writing.now.text, [trouble.fix]);
    if (change) editor.change(change);
  }

  // -------------------------------------------------------- another one to work on
  /** Shows another work. `isThere`: its text is in the editor already, with everything that can be undone. */
  function lay({ isThere = false, fresh = [], good, isBad } = {}) {
    const { text, name } = writing.now;
    if (!isThere) {
      editor.open(text);
      editor.fresh(fresh);
    }
    bar.showName(name, true);
    runner.reset({ good, endedBadly: isBad });
    wordHelp.nothing();
    report(null, '');
  }
  /** Begins with a new one: { name, text, trusted }. `tab`: the page beside it is another one, too. */
  function begin(work, tab = tabs.open) {
    if (!desk.isOpen()) return;
    writing.begin(work);
    said.inform(null);
    lay({ fresh: work.fresh });
    if (work.trusted) runner.run({ again: true });
    else {
      writing.keep();
      real.waits();
    }
    drawBar();
    tabs.show(tab);
    if (frame.isNarrow()) frame.show();
  }
  /** Begins with a small one that works, all of it selected: whoever brings code only has to paste it. */
  function blank() {
    ways.blank();
    writing.keep();
    editor.all();
  }
  /** Goes on with one that there is. `good` is its last text that worked, and `from` the second it was at. */
  function resume(work, { good, from, isThere, tab = tabs.open } = {}) {
    writing.open(work);
    said.inform(isHomeless(work.key) ? 'code.not_kept' : null);
    const isBad = work.trusted && endedBadly(work.key);
    lay({ isThere, fresh: writing.isOriginal() ? work.fresh : [], good, isBad });
    if (work.trusted && !isBad) runner.comeBack(from);
    else real.waits();
    if (isBad) said.tell('code.ended_badly');
    drawBar();
    tabs.show(tab);
  }

  // -------------------------------------------------------------- the other buttons
  function showSettings() {
    tabs.show('settings');
    if (frame.isNarrow()) tabs.element.scrollIntoView({ block: 'start' });
  }
  /** Its reader has asked for it. */
  function start() {
    said.say('');
    writing.trust();
    runner.fromStart();
    drawBar();
    said.focus();
  }

  return {
    writing,
    runner,
    tutorial,
    ways,
    editor,
    begin,
    blank,
    resume,
    rename,
    importIt,
    start,
    save: outside.save,
    showTrouble: () => editor.show(trouble.line),
    /** Another tree in the picture. Nothing of the text is touched. */
    moveTo(next) {
      tuner.writeNow();
      runner.moveTo(next);
    },
    /** Ends it, and gives what another one can go on with. */
    close(seconds) {
      tuner.writeNow();
      writing.keepNow();
      const { live, lastGood: good } = runner;
      const left = { work: writing.now, good, seconds: live ? view.seconds() : seconds };
      runner.close();
      checking.close();
      return { ...left, editing: editor.close() };
    },
  };
}
