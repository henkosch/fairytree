/* The buttons back and forward know nothing of the page (playback-buttons.js): here they
 * get what they need of it, and hear what is on the screen.
 */
import { openPlaybackButtons } from './playback-buttons.js';

/** `send(act)` does something with the real tree's connection, `choose(id)` is what a tap on a card does,
 * `redraw()` draws the page anew. */
export function openBackAndForward(parts) {
  const { view, realTree, picture, current, screenOwner, errorLine, links, cards } = parts;
  const { cardPage, navigationBar, editing, filming, send, choose, redraw } = parts;
  const playing = openPlaybackButtons({
    view,
    choose,
    say: errorLine.say,
    here: () => current.show,
    attempt: current.goBackTo,
    choosing: current.choosing,
    // Trees that play together have nothing on their own to go on to.
    state: () => realTree.state,
    inStep: () => current.isInStep() && !realTree.all,
    hasLightShows: () => !!realTree.connection?.can.lightShows,
    still: (id, at_s) => realTree.send(({ lightShows }) => lightShows.still(id, at_s)),
    layout: picture.layout,
    guest: () => screenOwner.guest,
    aside: () => screenOwner.aside,
    borrow: screenOwner.borrow,
    leaveGuest: screenOwner.leave,
    ended: screenOwner.end,
    wake() {
      filming.abort();
      view.pause(false);
    },
    cards: cards.shown,
    next: () => send(to => to.next()),
    stopTurns: () => send(to => to.rotate(false, realTree.state.group)),
    openGroup(id) {
      cardPage.openGroup(id);
      navigationBar.toCards();
      redraw();
    },
    linkTo: links.carrying,
    edit: key => (key ? editing.own({ kind: 'code', key }) : editing.program()),
  });

  picture.watch(() => {
    if (screenOwner.guest?.passing) playing.again();
  });
  return {
    /** The news of the current show: what is on the screen is a step that one can go back to. */
    hear(what, { why } = {}) {
      const isTold = ['plays', 'tuned', 'saved'].includes(what) && !screenOwner.guest;
      if (isTold || what === 'borrowed') playing.note({ isFollowing: ['followed', 'renewed'].includes(why) });
      if (what === 'returned' || what === 'ended') playing.returned();
      if (what === 'restricted' && screenOwner.guest?.passing) playing.again(0);
    },
    note: playing.note,
    /** The page is drawn anew whenever the tree has said something. */
    draw() {
      playing.follow();
      playing.draw();
    },
  };
}
