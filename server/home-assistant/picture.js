/* The picture of what a tree shows, for Home Assistant: the still of the effect's clip, the same as on the cards of the
 * page. It is a picture of the effect, not of this tree. What has no clip gets one of a tree with plain warm lights,
 * and lights that are off a dark one (tools/tree-stills.js draws these two).
 */
import fs from 'node:fs';
import path from 'node:path';

const CLIPS = path.join(import.meta.dirname, '..', '..', 'frontend', 'clips');
const STILLS = path.join(import.meta.dirname, 'pictures');
const still = name => ({ key: name, file: path.join(STILLS, `${name}.jpg`) });
const DARK = still('dark'), LIT = still('lit');

/** Whether the show itself is seen, and not what covers it: of that nobody has a picture. */
const isShow = by => ['timetable', 'group', 'hand', 'moment'].includes(by);
const isThere = file => fs.statSync(file, { throwIfNoEntry: false })?.size > 0;

/** `home`: trees/home.js, for what somebody made; its `own` may be another one later. `ownClips`: the folder with their
 * clips. */
export function openPictures({ home, ownClips }) {
  /** { key, file } for the state of a tree in the words of state.js. The key is another one whenever the picture is. */
  function of({ show, by }) {
    if (!isShow(by)) return LIT;
    if (show === null) return DARK;
    const { own } = home, isOwn = own.has(show), made = isOwn ? own.clips()[show] : null;
    const file = path.join(isOwn ? ownClips : CLIPS, `${show}.jpg`);
    return isThere(file) ? { key: `${show} ${made ?? ''}`, file } : LIT;
  }
  return {
    of,
    /** Its bytes. A clip may just be on its way out: then it is the plain one, and never nothing. */
    read({ file }) {
      try {
        return fs.readFileSync(file);
      } catch (e) {
        return fs.readFileSync(LIT.file);
      }
    },
  };
}
