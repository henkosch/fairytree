/* The picture of each whole show, for the bar in which one moves through it (seek-bar.js): the server draws them, one after
 * the other, and that may take a while for a new one.
 */
const SOON_MS = 700, AGAIN_MS = 3000;    // before it says that a picture takes a while, and before it asks once more
const LOADS_MS = 120000;                 // the server goes on with it, so asking again is no loss

/** `strip(id, signal)` asks for one (light-show-requests.js), `barOf(show)` is the bar it belongs to, and `drawing` what
 * stands there while it takes a while. */
export function openWholePictures({ strip, barOf, drawing }) {
  const addresses = new Map();           // of the pictures, by the id of the show
  let isOpen = true;
  let loading = null;                    // ends the request for one
  let round = 0;

  async function loadOne(show) {
    const bar = barOf(show), { id } = show;
    loading = new AbortController();
    const { signal } = loading, tooLong = setTimeout(() => loading.abort(), LOADS_MS);
    const saying = setTimeout(() => !addresses.has(id) && bar.say(drawing), SOON_MS);
    try {
      const file = await strip(id, signal);
      if (!isOpen) return;
      if (addresses.has(id)) URL.revokeObjectURL(addresses.get(id));
      addresses.set(id, URL.createObjectURL(file));
      bar.setPicture(addresses.get(id));
    } catch (e) {
      if (!isOpen) return;
      if (e.refused) return bar.say('');
      await new Promise(done => setTimeout(done, AGAIN_MS));
      if (isOpen) return loadOne(show);
    } finally {
      clearTimeout(tooLong);
      clearTimeout(saying);
    }
  }
  return {
    /** The one that is there already, for a new bar; null if there is none. */
    addressOf: id => addresses.get(id) ?? null,
    /** One after the other: the server makes only one at a time anyway. */
    async load(shows) {
      const mine = ++round;
      for (const show of shows.filter(({ mistake }) => !mistake)) {
        if (isOpen && mine === round) await loadOne(show);
      }
    },
    close() {
      isOpen = false;
      loading?.abort();
      for (const address of addresses.values()) URL.revokeObjectURL(address);
    },
  };
}
