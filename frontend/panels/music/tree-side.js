/* The real tree's side of the music: asks the server for the tree, hands it to the
 * band (band.js), and takes it away again, as the page's own switch says
 * (page.screen.isOnTree).
 */
import livingRoom from '../../../shared/trees/living_room.js';
import { ledsOf } from './band.js';
import { openQuickFeed } from './quick-feed.js';

/** Why the real tree does not take part from the start. */
const NOT_ON_TREE = { busy: 'music.tree_busy', measuring: 'music.tree_measuring' };

/** For one band, from its beginning to its end. `say(key)` is told why the real tree does not show it, or '' if all is
 * well; `ended(why)` that the server has ended it. */
export function openTreeSide({ connection, page, band, say, ended }) {
  let feed = null;
  let isAsking = false;
  let isOver = false;

  /** Without lights there is no real tree, and that may change while the page is open. */
  const isWanted = () => !isOver && canReach(connection) && page.screen.isOnTree();
  async function ask() {
    const layout = (await connection.layout()) ?? livingRoom;
    const next = await openQuickFeed({ requests: connection.live, ended });
    const isThatTree = next.leds.join() === ledsOf(layout).join();
    if (!isWanted() || !isThatTree) next.stop();
    if (!isThatTree) throw new Error('the tree is another one by now');
    if (!isWanted()) return;
    feed = next;
    band.playOn({ layout, send: feed.send });
  }
  async function layOn() {
    isAsking = true;
    let trouble = '';
    try {
      await ask();
    } catch (e) {
      trouble = NOT_ON_TREE[e.word] ?? 'music.tree_gone';
    }
    isAsking = false;
    if (!isOver) say(trouble);
  }
  function takeOff() {
    feed?.stop();
    feed = null;
    band.playOn(null);
  }
  return {
    /** Whether the real tree shows it. */
    get isOn() {
      return feed !== null;
    },
    /** Goes by the switch: the real tree shows it, or is left alone. */
    follow() {
      if (!isWanted()) {
        takeOff();
        say('');
      } else if (!feed && !isAsking) layOn();
    },
    close() {
      isOver = true;
      takeOff();
    },
  };
}
export const canReach = connection => connection.can.tree && !!connection.live;
