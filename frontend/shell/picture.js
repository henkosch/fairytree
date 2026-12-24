/* Which tree the 3D picture shows: the page's own, or another one to look at
 * (tree-choice.js), and how it looks. The real tree hears nothing of that: while the
 * picture is not its own, what is chosen stays on the screen.
 */
import livingRoom from '../../shared/trees/living_room.js';
import { USUAL_WIDTH, widened } from '../../shared/trees/look.js';
import { asOwn, tidyOwn } from '../../shared/trees/ready.js';
import { pictureOf, treeChoiceLink, tidyTreeChoice } from '../../shared/tree-choice.js';
import { announcer } from '../data/announcer.js';
import { memory } from '../data/storage.js';

const USUAL_LOOK = { height: 1.5, width: USUAL_WIDTH, table: false };
/** The layout came together with the next state, so that is the one that says when there will be another. */
const AS_THE_NEXT_STATE_SAYS = 'as the next state says';
/** Which layout a state is about; null if it does not say, as in the online demo. */
const drawnIn = state => state?.drawn ?? null;

/** `treeChoice` is what it begins with. `isBusy()` says whether a tool shows something of its own on the page's
 * own tree. */
export function openPicture(treeChoice, { view, realTree, isBusy }) {
  // The layout of the page's own tree, as this connection last said, and its `drawn` in the state then: null if it has
  // to be asked for as soon as a state says one.
  let own = { of: null, layout: null, drawn: null };
  let trial = null; // a look that is being tried on it
  let ownShown = ''; // what of the own tree is in the picture
  const watchers = announcer();

  const isOwn = () => treeChoice.tree === null;
  const ownLooks = look => pictureOf({ ...treeChoice, tree: null }, look).looks;
  /** The page's own tree as it looks now: { layout, looks }. */
  function ownNow() {
    const { look } = realTree.state ?? {};
    const looks = ownLooks(trial ?? look);
    if (!own.layout) return { layout: livingRoom, looks };
    // The server has made it as wide as its owner said; another width is only being tried.
    const wider = trial?.width && (USUAL_WIDTH * trial.width) / (look?.width ?? USUAL_WIDTH);
    return { layout: wider ? widened(own.layout, wider) : own.layout, looks };
  }
  function putUp(atOnce = false) {
    const { layout, looks } = isOwn() ? ownNow() : pictureOf(treeChoice);
    ownShown = isOwn() ? JSON.stringify([layout, looks]) : '';
    view.setLayout(layout, { ...looks, atOnce });
  }
  /** Asks for the own tree's layout. Resolves to whether it still matters: another connection may have
   * taken over. */
  async function askLayout() {
    const { connection: of, state } = realTree;
    let layout;
    let drawn = drawnIn(state);
    try {
      layout = await of.layout();
    } catch (e) {
      // The one that is there stays, and the next news asks again.
      layout = own.of === of ? own.layout : null;
      drawn = null;
    }
    if (of !== realTree.connection) return false;
    own = { of, layout, drawn };
    return true;
  }
  async function putOwnUp() {
    if ((await askLayout()) && isOwn()) putUp();
  }
  /** The layout of the page's own tree. */
  async function ownLayout() {
    if (own.of !== realTree.connection) await askLayout();
    return own.layout ?? livingRoom;
  }
  /** The own tree may be another one than in the picture: set up, measured, or given another look, here or
   * on another phone. */
  async function refresh() {
    const { state } = realTree;
    if (state && own.drawn === AS_THE_NEXT_STATE_SAYS) own.drawn = drawnIn(state);
    if (state && drawnIn(state) !== own.drawn && !(await askLayout())) return;
    // A tool shows something of its own; the tree comes when that is done.
    if (!isOwn() || trial || own.of !== realTree.connection || isBusy()) return;
    const { layout, looks } = ownNow();
    if (JSON.stringify([layout, looks]) === ownShown) return;
    putUp();
    watchers.tell();
  }

  view.setLayout(pictureOf(treeChoice).layout ?? livingRoom, pictureOf(treeChoice).looks);
  return {
    get choice() {
      return treeChoice;
    },
    /** The same tree under a name: a first sample gets it once there is a language (samples.js). */
    rename(one) {
      treeChoice = one;
    },
    /** Whether it is the tree that the page is about, and not another one that somebody chose to look at. */
    isOwn,
    /** Shows another tree, or another kind of fir. `keep`: for the next visit, too. Its watchers hear of it
     * from announce(). */
    show(changes, keep = true) {
      // Then a slider is moved, and the tree has to follow at once.
      const isSameSample = (changes.id ?? treeChoice.id) === treeChoice.id;
      const slides = treeChoice.tree === 'own' && !!changes.own && isSameSample;
      treeChoice = tidyTreeChoice({ ...treeChoice, ...changes });
      if (keep) memory.set({ screen: treeChoice });
      if (!isOwn() || own.of === realTree.connection) putUp(slides);
      else putOwnUp();
    },
    /** The page is about another real tree now. */
    goOver({ connection, layout }) {
      own = { of: connection, layout, drawn: AS_THE_NEXT_STATE_SAYS };
      trial = null;
    },
    /** Whoever chooses a real tree wants to see that one. It is put up with its first news. */
    comeHome() {
      if (isOwn()) return;
      treeChoice = tidyTreeChoice({ ...treeChoice, tree: null });
      memory.set({ screen: treeChoice });
    },
    putOwnUp,
    refresh,
    announce: watchers.tell,
    /** watch(tell): tell() when it shows another tree. Returns a function that ends it. */
    watch: watchers.listen,

    ownLayout,
    /** The layout everything is drawn on. */
    layout: async () => pictureOf(treeChoice).layout ?? ownLayout(),
    /** How the real tree looks, every value of it; until somebody has said something, as this browser showed it. */
    lookNow() {
      const look = realTree.state?.look;
      const { kind: fir, baubles } = ownLooks(look);
      return { ...USUAL_LOOK, fir, baubles, ...look };
    },
    /** Shows the real tree with another look before it is kept; null: as it is. */
    tryLook(look) {
      trial = look;
      if (!isOwn()) return;
      if (look) putUp(true);
      else refresh();
    },
    /** What a sample of the tree in the picture begins with. Of a real one it has how it looks and how
     * it is wound as somebody said, but not what was measured. */
    async sampleNow() {
      const { looks } = isOwn() ? ownNow() : pictureOf(treeChoice);
      const dress = { fir: looks.kind, baubles: looks.baubles, table: looks.base > 0 };
      if (!isOwn()) {
        const settings = treeChoice.tree === 'own' ? treeChoice.own : asOwn(treeChoice.tree);
        return { ...dress, own: settings, name: treeChoice.id ? '' : treeChoice.name };
      }
      const { strings, wound } = await ownLayout();
      const size = { height: looks.high, width: realTree.state?.look?.width };
      return { ...dress, own: tidyOwn({ ...wound, strings: strings.length, leds: strings[0].points.length, ...size }) };
    },
    /** Which tree it is, for a link. Of a real one only the kind of fir goes along. */
    link() {
      if (!isOwn() || !realTree.state?.look) return treeChoiceLink(treeChoice);
      const { kind, baubles } = ownNow().looks;
      return treeChoiceLink({ tree: null, fir: kind === 'nordmann' ? null : kind, baubles });
    },
  };
}
