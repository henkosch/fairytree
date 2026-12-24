/* What stands beside the tree: the cards of the effects, or one panel. It belongs
 * to the lit one of the places, and shows its own page, or one tool of it.
 */
import { byId } from '../ui/dom.js';
import { need, t } from '../ui/i18n.js';
import { pictureHeight, scroller } from '../ui/layout.js';
import * as panels from '../panels/index.js';
import { isInside, toolOf } from './navigation.js';

const CARDS = 'effects'; // the place that is no panel, but in index.html
/** What is open: a tool, or else the place itself. */
const pageOf = ({ place, open }) => toolOf(open) ?? place;
/** Loads a panel; there is nothing to load for the cards. */
const load = id => (id === CARDS ? null : panels.load(id, need));

/** `cards()` are the cards. `openPanel(module, box, how)` opens a panel; it returns what closes it. `leaving()` is
 * called when what is there is about to go, and `arriving(module)` when it has gone; `module` is null for the cards. */
export function openSidePanel({ realTree, cards, openPanel, leaving, arriving }) {
  let tool = null; // the panel that is open: { id, module, close }; null for the cards
  let headed = { title: '', above: '' }; // the line on top of it: its name, and what is above it
  const scrolled = {}; // how far each page was scrolled

  /** The line at the top is the same everywhere: where the link leads, then where one is. */
  function heading(above = headed.above, title = headed.title) {
    byId('toolBack').hidden = !above;
    byId('toolBack').lastElementChild.textContent = above;
    byId('toolTitle').textContent = title;
  }
  function close() {
    const was = tool;
    tool = null;
    was?.close?.();
    byId('toolBox').replaceChildren();
  }
  /** `root` is the page of its place; null for the cards. */
  function openTool(id, module, root, how) {
    headed = { title: t(module.title), above: root === module ? '' : t(root?.title ?? 'ui.effects') };
    heading();
    byId('toolTree').hidden = !module.oneTree || module.saysWhich || !realTree.state?.trees;
    const box = document.createElement('div');
    byId('toolBox').replaceChildren(box);
    tool = { id, module, close: openPanel(module, box, how) };
  }
  const focusTitle = () => byId('toolTitle').focus({ preventScroll: true });
  /** What had the focus is gone. */
  function focusPlaces() {
    const bar = byId('places');
    if (!bar.contains(document.activeElement)) bar.firstElementChild?.focus({ preventScroll: true });
  }
  const row = id => byId('toolBox').querySelector(`[data-show="${CSS.escape(id)}"]`);

  return {
    /** The panel that is open: { id, module }, or null for the cards. */
    get tool() {
      return tool;
    },
    heading,
    focusTitle,
    close,
    /** Whether the connection can do what is asked for: { place } and { open } as far as it can. */
    allowed({ place, open }) {
      const { can } = realTree.connection;
      const hasOne = (list, id) => list.some(one => one.id === id);
      if (!hasOne(panels.places(can), place)) return { place: CARDS, open: null };
      const id = pageOf({ place, open });
      return { place, open: id === place || hasOne(panels.tools(can), id) ? open : null };
    },
    /** Puts the page of `now` there, in place of that of `before` (navigation.js). */
    async show(now, before, { wish, again = false }) {
      const id = pageOf(now);
      const was = pageOf(before);
      const [root, module] = await Promise.all([load(now.place), load(id)]);
      scrolled[was] = scroller().scrollTop;
      leaving();
      close();
      byId('chooser').hidden = id !== CARDS;
      byId('tool').hidden = id === CARDS;
      arriving(module);
      if (module) {
        const inside = isInside(now.open);
        openTool(id, module, root, { again: again || inside, inside, wish });
        if (!now.sheet) focusTitle();
      } else if (was !== id) focusPlaces();
      const { body } = document;
      const wasPassed = body.classList.contains('passed');
      body.classList.toggle('writing', !!module?.wide);
      // Whoever has a real tree looks at that.
      body.classList.toggle('keeps-picture', !!module?.keepsPicture && !realTree.connection.can.tree);
      // Once the picture is gone it stays so from place to place.
      const from = wasPassed ? pictureHeight() : 0;
      scroller().scrollTop = Math.max(again || !module ? (scrolled[id] ?? 0) : 0, from);
    },
    /** Whether every layer has its own colours and its own speed there, so there is nothing more to tune. */
    showsLayers: () => tool?.id === 'lab' && !!byId('toolBox').querySelector('.layers'),

    /** Where a show stands there: its card, or its row in the list of one's own. */
    spotOf: id => (tool ? row(id) : cards().find(id)),
    /** Puts an element under the card or the row of a show. */
    openSpot(id, element) {
      if (!tool) return cards().open(id, element);
      row(id).after(element);
      const pencil = row(id).querySelector('.round').getBoundingClientRect();
      const { left } = element.getBoundingClientRect();
      element.style.setProperty('--at', `${Math.round(pencil.left + pencil.width / 2 - left)}px`);
    },
    closeSpot: () => cards().open(null),
  };
}
