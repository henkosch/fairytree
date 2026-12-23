/* What is being written in the editor: one work at a time, and it is kept in
 * this browser a moment after every change (works.js).
 *
 *   { key, name, text, trusted }    and for a step of the tutorial also
 *   lesson     its number
 *   original   its own code, and `own`, what stood there before that was put back
 *   fresh      the lines that are new in it
 *   known      the words that the steps before have explained
 *
 * It tells what happens to it: 'named' when it has another name, and 'kept' with
 * what keepWork() says: true, 'beside' or false.
 */
import { announcer } from '../../data/announcer.js';
import { touch } from '../../own/drafts.js';
import { current as language } from '../../ui/i18n.js';
import { keepWork, newKey } from '../../own/works.js';

const KEEPING_MS = 400;

/** `source` is the module that reads a program's text (source.js), which is loaded with the editor. */
export function openWriting(source) {
  let work = null;
  let waiting = 0;
  const listeners = announcer();

  function keep() {
    clearTimeout(waiting);
    waiting = 0;
    const kept = keepWork(work);
    if (!work.lesson) touch(work.key);
    listeners.tell('kept', kept);
  }
  function keepSoon() {
    clearTimeout(waiting);
    waiting = setTimeout(keep, KEEPING_MS);
  }
  function keepNow() {
    if (waiting) keep();
  }
  /** Goes on with a work that there is already. The title in the code is its name: here, in the list, and on the
   * card it gets on a tree. */
  function open(next) {
    keepNow();
    work = next;
    work.name = source.titleIn(work.text, language()) ?? work.name;
  }
  return {
    get now() {
      return work;
    },
    listen: listeners.listen,
    open,
    /** A new one. What is not said to be `trusted` waits until its reader starts it. */
    begin: next => open({ key: newKey(), trusted: false, ...next }),
    /** Whether a step of the tutorial has its own code still, or again. */
    isOriginal: () => work.text === work.original,
    /** The person changed the text. */
    type(text) {
      work.text = text;
      const title = source.titleIn(text, language());
      if (title && title !== work.name) {
        work.name = title;
        listeners.tell('named');
      }
      keepSoon();
    },
    /** The page itself changed the text. */
    rewrite(text) {
      work.text = text;
      keepSoon();
    },
    /** The name in the field; whoever calls this writes it into the code, too. */
    rename(name) {
      work.name = name;
      keepSoon();
      listeners.tell('named');
    },
    /** Its reader has started it: from now on it may run by itself. */
    trust() {
      work.trusted = true;
      keep();
    },
    keep,
    keepNow,
  };
}
