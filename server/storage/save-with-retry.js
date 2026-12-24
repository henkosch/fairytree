/* For what is saved when nobody waits for an answer any more: the last value of a
 * slider, what the tree shows, what the timetable notes. If the disk is full or
 * another program holds the file, it is tried again now and then until it works,
 * and meanwhile the page can say so. The log has one line about it at the
 * beginning and one at the end.
 */
import { log } from '../../shared/node/log.js';

/** The pauses before the next try. Mostly a virus scanner has the file for a moment, and then it works soon. But a file
 * that is held stops the program for up to a second (atomic-files.js), so not too often. */
const AGAIN_MS = [2e3, 10e3, 60e3];

/** `save()` saves what holds now, or is an error. */
export function openSaveWithRetry(save) {
  let again = null;                      // while something is not saved: the next try
  let tries = 0;                         // in vain, one after the other
  let isClosed = false;
  function isKept() {
    clearTimeout(again);
    again = null;
    tries = 0;
  }
  /** It did not work: from now on it is tried again. */
  function failed(error) {
    if (!again) log(error.message);
    clearTimeout(again);
    // Somebody may still ask for something when all is over, or when other files were restored.
    if (!isClosed) again = setTimeout(tryIt, AGAIN_MS[Math.min(tries++, AGAIN_MS.length - 1)]);
  }
  /** Tries it now. */
  function tryIt() {
    const wasMissing = !!again;
    try {
      save();
      if (wasMissing) log('what could not be saved is saved now');
      isKept();
    } catch (e) {
      failed(e);
    }
  }
  return {
    tryIt, failed,
    /** It was saved in another way, or there is nothing to be saved any more. */
    isKept,
    /** Whether something is not saved just now. */
    isMissing: () => !!again,
    /** Tries it a last time, if something is missing. */
    close() {
      isClosed = true;
      if (again) tryIt();
      isKept();
    },
  };
}
