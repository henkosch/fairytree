/* Who has the screen. Usually that is the current show (current-show.js). A tool
 * that draws something of its own borrows the screen: the effect editor its
 * program, the scan its map, the setup the wires. The real tree hears nothing of
 * it from the page, and the current show comes back when the tool is closed.
 *
 * Whoever has borrowed it is a guest:
 *
 *   name()     what the page says is playing
 *   link()     resolves to an address for "Share", or to null; left out: there is nothing to share
 *   tune()     answers "Colours and tempo"; left out: there is nothing to tune
 *   switched() the switch "On the real tree" was used, and the guest follows it itself; left
 *              out: there is no such switch while it is here
 *   left()     something else has the screen now
 *   watchSound(see)   what the microphone hears that it follows (panels/music/session.js); left out: it follows none
 *   step()     what one can go back to: { work, name, text }, or null (playing.js)
 *   again()    goes on on the screen
 *   passing    a program that plays by itself, without a tool that is open: then
 *   close()    ends it, for nobody else would
 *
 * If something is chosen while a tool has the screen, the tool makes room, but it
 * is still open: it stands aside, and can be gone back to.
 */

/** `news` hears 'borrowed', 'returned' and, when a program that played by itself is over, 'ended'.
 * `current` is the current show, which gets the screen back. */
export function openBorrowing({ news, current }) {
  let guest = null;
  let aside = null;
  /** The guest makes room for something that is chosen. */
  function leave() {
    const was = guest;
    if (was?.passing) was.close();
    else aside = was ?? aside;
    guest = null;
    was?.left?.();
  }
  return {
    get guest() {
      return guest;
    },
    get aside() {
      return aside;
    },
    leave,
    /** The program that played by itself is over. */
    end() {
      leave();
      current().uncover();
      news.tell('ended');
    },
    /** `next` has the screen from now on, and draws on it itself; null gives it back. */
    borrow(next) {
      // The tool that is closed had made room for something else before.
      if (!next && (!guest || guest.passing)) {
        aside = null;
        return;
      }
      const was = guest;
      guest = next;
      if (!next?.passing) aside = null;
      else if (was && !was.passing) aside = was;
      if (was !== next && was?.passing) was.close();
      if (was && !next) current().goOn();
      if (was !== next) was?.left?.();
      news.tell(next ? 'borrowed' : 'returned');
    },
  };
}
