/* The pictures of whole shows (strip.js) for the list, one after the other: for each the finished pictures are needed, and
 * the player makes those of one show at a time.
 */
import { sleep } from '../../shared/node/clock.js';
import livingRoom from '../../shared/trees/living_room.js';
import { need } from '../lib/http.js';
import { Interrupted, finishedStrip } from './finished.js';

const LOOK_MS = 100;

/** `folderOf` and `read` are those of folders.js, `version` and `draw` as in light-shows.js; `isInTheWay()` says whether
 * the pictures of a show are being made that somebody wants to see. */
export function openStrips({ folderOf, read, version, draw, isInTheWay }) {
  let isClosed = false;
  let last = Promise.resolve();          // one after the other
  /** For one that was not made yet its pictures are made now. A show that somebody wants to see goes before. */
  async function makeStrip({ id, tree }) {
    const { project } = await read(id), layout = tree.layout() ?? livingRoom;
    const isFree = () => !isClosed && !isInTheWay();
    while (!isClosed && !isFree()) await sleep(LOOK_MS);
    need(!isClosed, 409, 'changed meanwhile');
    try {
      return await finishedStrip(project, { folder: folderOf(id), treeId: tree.id, layout, version, draw, isFree });
    } catch (e) {
      if (e instanceof Interrupted) return makeStrip({ id, tree });
      throw e;
    }
  }
  return {
    /** The whole show `id` as one picture, for `tree`: the bytes of a PNG. */
    strip(what) {
      const mine = last.then(() => makeStrip(what));
      last = mine.catch(() => {});
      return mine;
    },
    close() {
      isClosed = true;
    },
  };
}
