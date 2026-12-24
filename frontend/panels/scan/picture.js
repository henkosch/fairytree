/* What the scan shows on the 3D tree, over whatever the page plays: the map with
 * how often each LED was seen, or the place that is marked by hand.
 */
import { t } from '../../ui/i18n.js';

/** How often each LED was seen, never, once or more, as colours: faint, for they all burn at once. */
const TINTS = [
  [95, 0, 8],
  [80, 36, 0],
  [8, 70, 18],
];
/** `seen` has a number for every LED, `sizes` how many LEDs each string has. */
function seenColours(seen, sizes) {
  const pictures = [];
  let first = 0;
  for (const size of sizes) {
    pictures.push(seen.slice(first, first + size).map(times => TINTS[Math.min(2, times)]));
    first += size;
  }
  const colors = (time, { string }) => pictures[string - 1];
  return { id: 'scan-seen', defaults: {}, leds: sizes, colors };
}

/** `changed()` is called when it is gone, or another one is there. */
export function openScanPicture({ view, page, askMap, changed }) {
  let name = 'scan.map_picture';
  let shownMap = null; // the id of the last map it was of
  let isOver = false;
  const guest = {
    name: () => t(name),
    left() {
      page.picture.putOwnUp();
      changed();
    },
  };
  const isShown = () => page.screen.isLentTo(guest);
  function paint(effect, key) {
    name = key;
    page.screen.borrow(guest);
    view.play(effect, {}, { at: view.seconds(), blend: 0.3 });
  }
  return {
    isShown,
    /** Back to the page's own tree and what plays on it. */
    takeAway() {
      if (isShown()) page.screen.giveBack();
      else guest.left();
    },
    /** Shows the map with that id. A new one shows by itself, once; `again` shows it in any case. */
    async showMap(id, again) {
      if (id === shownMap && !again) return;
      shownMap = id;
      let map;
      try {
        map = await askMap();
      } catch (e) {
        shownMap = null;
        changed();
        return;
      }
      if (isOver || shownMap !== id) return;
      const { layout, seen } = map;
      const sizes = layout.strings.map(({ points }) => points.length);
      view.setLayout(layout);
      paint(seenColours(seen, sizes), 'scan.map_picture');
      changed();
    },
    /** Shows a place that is marked by hand; `layout` null: on the tree that is there. */
    showMark(layout, effect) {
      if (layout) view.setLayout(layout);
      paint(effect, 'scan.hand_picture');
    },
    close() {
      isOver = true;
      if (isShown()) page.screen.giveBack();
    },
  };
}
