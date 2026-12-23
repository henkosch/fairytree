/* The buttons back and forward know nothing of the page (playing.js): here they
 * get what they need of it, and hear what is on the screen.
 */
import { t } from '../i18n.js';
import { openPlaying } from '../playing.js';

/** `send(act)` does something with the real tree's connection, `choose(id)` is what a tap on a card does,
 * `redraw()` draws the page anew. */
export function openBackAndForward(parts) {
  const { view, realTree, picture, current, borrowing, trouble, links, cards } = parts;
  const { chooser, places, editing, filming, send, choose, redraw } = parts;
  const playing = openPlaying(
    {
      view,
      choose,
      say: trouble.say,
      here: () => current.show,
      attempt: current.goBackTo,
      choosing: current.choosing,
      // Trees that play together have nothing on their own to go on to.
      state: () => realTree.state,
      inStep: () => current.isInStep() && !realTree.all,
      layout: picture.layout,
      guest: () => borrowing.guest,
      aside: () => borrowing.aside,
      borrow: borrowing.borrow,
      leaveGuest: borrowing.leave,
      ended: borrowing.end,
      wake() {
        filming.abort();
        view.pause(false);
      },
      cards: cards.shown,
      next: () => send(to => to.next()),
      stopTurns: () => send(to => to.rotate(false, realTree.state.group)),
      openGroup(id) {
        chooser.openGroup(id);
        places.goTo('effects');
        redraw();
      },
      linkTo: links.carrying,
      edit: key => (key ? editing.own({ kind: 'code', key }) : editing.program()),
    },
    t,
  );

  picture.watch(() => {
    if (borrowing.guest?.passing) playing.again();
  });
  return {
    /** The news of the current show: what is on the screen is a step that one can go back to. */
    hear(what) {
      const isTold = ['plays', 'tuned', 'saved'].includes(what) && !borrowing.guest;
      if (isTold || what === 'borrowed') playing.note();
      if (what === 'returned' || what === 'ended') playing.returned();
      if (what === 'restricted' && borrowing.guest?.passing) playing.again(0);
    },
    note: playing.note,
    draw: playing.draw,
  };
}
