/* The tutorial: which step one is at, whether its task is solved, and what one
 * can do with the code of a step. How it looks is in tabs/lessons.js.
 */
import { stringsOf } from '../../../effects/engine/draw.js';
import { current as language, t } from '../../ui/i18n.js';
import { ownEffects } from '../../own/effects.js';
import { freeName } from '../../ui/names.js';
import { FPS } from '../../sandbox/box.js';
import { fromServer } from '../../sandbox/program-file.js';
import { LESSONS } from './lists.js';
import { SOLUTIONS, TASKS } from './tasks.js';
import { lessonKey, ownWorks, progress, remember, works } from '../../own/works.js';
import { afterReturn } from './fitting.js';
import { wordsOf } from './meaning.js';
import { newLines } from './new-lines.js';
import { titled } from './source.js';

const fileOf = n => `effects/lessons/${n}.js`;
export const isDone = n => progress().done.includes(n);
/** What one has to have looked at in the last step. */
const LOOKED_AT = ['check', 'example'];

/** `readFile(name)` gives a file of ours with its comments in the language of the page, and `redraw()` draws the
 * page of the tutorial anew. Of the `editor` it needs begin(), resume(), replaceAll() and isOpen() (editor.js). */
export function openTutorial({ writing, runner, said, readFile, editor, redraw }) {
  let help = null; // { key, values } of the sentence that helps with the task
  let showsSolution = false;

  /** The words that the steps before have explained. */
  async function wordsBefore(n) {
    const files = await Promise.all(Array.from({ length: n - 1 }, (_, k) => fromServer(fileOf(k + 1))));
    return files.flatMap(text => wordsOf(text));
  }
  /** The lines that are new in a step. The first one is about its one line that says a colour. */
  function newIn(text, before) {
    return before ? newLines(before, text) : [text.split('\n').findIndex(line => line.includes('return')) + 1];
  }
  /** A step and its code belong together: whoever goes to a step gets its code, as they left it there, and it plays. */
  async function show(n) {
    writing.keepNow();
    const [original, before, known] = await Promise.all([
      readFile(fileOf(n)),
      n > 1 ? readFile(fileOf(n - 1)) : null,
      wordsBefore(n),
    ]);
    if (!editor.isOpen()) return;
    const { text = original, seen, own } = works().find(work => work.key === lessonKey(n)) ?? {};
    help = null;
    showsSolution = false;
    remember({ step: n });
    const name = t('code.lesson_name', { n });
    const fresh = newIn(text, before);
    editor.begin(
      { key: lessonKey(n), trusted: true, name, text, seen, own, lesson: n, original, fresh, known },
      'lessons',
    );
  }
  function solved(n) {
    if (!isDone(n)) remember({ done: [...progress().done, n] });
    help = null;
    redraw();
  }

  /** Some pictures of a program, at the moments that the task is about; null if somebody has gone on meanwhile. */
  async function picturesOf(box, times, isCurrent) {
    await box.ready;
    const pictures = [];
    for (const at of times) {
      if (!isCurrent()) return null;
      pictures.push((await box.frames(Math.round(at * FPS), 1, {})).frames);
    }
    return pictures;
  }
  /** What `task` says about the pictures: true if it is solved, a sentence that helps, or false. */
  async function judge(task, text, made, isCurrent) {
    const { tree } = runner;
    const now = tree.boxFor(text);
    const first = tree.boxFor(writing.now.original);
    try {
      const [pictures, original] = await Promise.all([now, first].map(box => picturesOf(box, task.times, isCurrent)));
      if (!pictures || !original || !isCurrent()) return null;
      const { defaults: was } = await first.ready;
      const places = stringsOf(tree.layout).flat();
      return text !== writing.now.original && task.look({ pictures, original, places, defaults: made.defaults, was });
    } catch (e) {
      return null; // what is wrong with the code is said already
    } finally {
      now.close();
      first.close();
    }
  }
  /** Looks at what the tree shows now: is the task solved? In a box of its own, so what plays goes on. */
  async function check() {
    const { lesson: n } = writing.now;
    const { text, made } = runner.live;
    const { turn } = runner;
    if (!TASKS[n]) return;
    const isCurrent = () => turn === runner.turn && editor.isOpen();
    const answer = await judge(TASKS[n], text, made, isCurrent);
    if (answer === null || !isCurrent()) return;
    if (answer === true) return solved(n);
    // Whoever solved it only plays with it now.
    const before = help;
    help = isDone(n) ? null : sentenceFor(text, answer);
    if (help || before) redraw();
  }
  function sentenceFor(text, answer) {
    return afterReturn(text) ? { key: 'after_return' } : answer || null;
  }

  return {
    get help() {
      return help;
    },
    get showsSolution() {
      return showsSolution;
    },
    show,
    check,
    /** The text was changed: what was said about the one before is not true any more. `wasOriginal`: it was the
     * step's own. */
    typed(wasOriginal) {
      const isOver = help !== null;
      help = null;
      if (writing.now.lesson && (isOver || wasOriginal !== writing.isOriginal())) redraw();
    },
    /** For the last step, which is about looking around: somebody has looked at 'check' or 'example'. */
    saw(what) {
      const { seen, step } = progress();
      const isThere = writing.now?.lesson === LESSONS || step === LESSONS;
      if (!seen.includes(what) && isThere) remember({ seen: [...seen, what] });
      if (LOOKED_AT.every(one => progress().seen.includes(one)) && !isDone(LESSONS)) solved(LESSONS);
    },
    toggleSolution() {
      showsSolution = !showsSolution;
      redraw();
    },
    /** The step's own code again. It is a change like any other, and "undo" takes it back; the version that stood
     * there is kept as well. */
    toOriginal() {
      const { now } = writing;
      now.own = now.text;
      editor.replaceAll(now.original);
    },
    toOwnVersion: () => editor.replaceAll(writing.now.own),
    /** Writes one way to solve it into the code; into the step's own code if this one is no longer like that. */
    putSolution() {
      const { now } = writing;
      const changes = SOLUTIONS[now.lesson];
      const fits = changes.every(([before]) => now.text.split(before).length === 2);
      if (!writing.isOriginal()) now.own = now.text;
      editor.replaceAll(
        changes.reduce((text, [before, after]) => text.replace(before, () => after), fits ? now.text : now.original),
      );
    },
    /** The code of a step as an effect of one's own, under a name that is free. If it was made one before, that one
     * is opened. */
    keepAsOwn() {
      const { text, name: called } = writing.now;
      const withTitle = name => titled(text, name, language());
      const before = ownWorks().find(work => work.text === withTitle(called));
      const name =
        before?.name ??
        freeName(
          called,
          ownEffects().map(one => one.name),
        );
      if (before) editor.resume(before);
      else {
        editor.begin({ name, trusted: true, text: withTitle(name) });
        writing.keep();
      }
      if (said.noted !== 'code.not_kept') said.putNote(before ? 'code.kept_before' : 'code.kept_as', { name });
    },
  };
}
