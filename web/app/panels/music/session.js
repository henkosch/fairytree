/* From "Start" to "Stop": gets the microphone, lets the band play (band.js) on the
 * screen and on the real tree, and puts everything back at the end, whoever ends it.
 *
 *   phase    'off', 'asking' (the browser asks the person for the microphone) or 'on'
 *   note     the key of a text that says why it went off, or why the real tree stays out of it; '' for none
 *
 * Whether the real tree shows it goes by the page's own switch (page.screen.isOnTree).
 */
import livingRoom from '../../../trees/living_room.js';
import { findMusicEffect } from '../../../music/index.js';
import { USUAL_RATE } from '../../../shared/frame-rate.js';
import { memory } from '../../data/storage.js';
import { ledsOf, openBand } from './band.js';
import { openMicrophone } from './microphone.js';
import { openQuickFeed } from './quick-feed.js';

/** Why there is no microphone (microphone.js). */
const NO_MICROPHONE = {
  refused: 'music.refused',
  none: 'music.no_microphone',
  busy: 'music.microphone_busy',
  failed: 'music.microphone_failed',
};
/** Why it is over, as the server says it (server/live.js), or the page itself. */
const ENDED = {
  chosen: 'music.ended_chosen',
  lights: 'music.ended_lights',
  silent: 'music.ended_silent',
  setup: 'music.ended_setup',
  measuring: 'music.ended_measuring',
  flashing: 'music.ended_flashing',
  long: 'music.ended_long',
  lost: 'music.ended_lost',
};
/** Why the real tree does not take part from the start. */
const NOT_ON_TREE = { busy: 'music.tree_busy', measuring: 'music.tree_measuring' };

/** `changed()` is called when anything of what is written above has changed. */
export function openSession({ connection, page, view, name, changed }) {
  const kept = memory.get('music');
  let effect = findMusicEffect(kept.effect);
  let sensitivity = kept.sensitivity ?? 0;
  let phase = 'off';
  let note = '';
  let playing = null; // while it is on or asked for: { band, microphone, feed, isAsking: whether the real tree is asked for }
  let awake = null; // keeps the screen of a phone from going dark

  /** Without lights there is no real tree, and that may change while the page is open. */
  function canReach() {
    return connection.can.tree && !!connection.live;
  }
  const guest = { name, switched: follow, left: () => finish('chosen') };

  // ---------------------------------------------------------------- the end
  function finish(why) {
    if (!playing) return;
    const { microphone, feed } = playing;
    playing = null;
    microphone?.close();
    feed?.stop();
    awake?.release().catch(() => {});
    awake = null;
    phase = 'off';
    note = why ? (ENDED[why] ?? 'music.ended_gone') : '';
    page.screen.codeOnTree(() => null);
    if (page.screen.isLentTo(guest)) page.screen.giveBack();
    changed();
  }

  // ------------------------------------------------------------ the real tree
  /** Goes by the switch: the real tree shows it, or is left alone. */
  function follow() {
    if (!playing?.band) return;
    if (!canReach() || !page.screen.isOnTree()) takeOffTree();
    else if (!playing.feed && !playing.isAsking) layOnTree();
  }
  async function layOnTree() {
    const mine = playing;
    mine.isAsking = true;
    note = '';
    let layout;
    let feed;
    try {
      layout = (await connection.layout()) ?? livingRoom;
      feed = await openQuickFeed({ requests: connection.live, ended: why => mine === playing && finish(why) });
    } catch (e) {
      mine.isAsking = false;
      if (mine === playing) say(NOT_ON_TREE[e.word] ?? 'music.tree_gone');
      return;
    }
    mine.isAsking = false;
    if (mine !== playing || !page.screen.isOnTree()) feed.stop();
    else if (feed.leds.join() !== ledsOf(layout).join()) {
      feed.stop();
      say('music.tree_gone');
    } else {
      mine.feed = feed;
      mine.band.playOn({ layout, send: feed.send });
      say('');
    }
  }
  function takeOffTree() {
    playing.feed?.stop();
    playing.feed = null;
    playing.band.playOn(null);
    say('');
  }
  /** Why the real tree does not show it, or ''. */
  function say(why) {
    note = why;
    page.redraw();
    changed();
  }

  // -------------------------------------------------------------- the beginning
  async function start() {
    const mine = (playing = { band: null, microphone: null, feed: null, isAsking: false });
    phase = 'asking';
    note = '';
    changed();
    /** It is there: whoever hears it from now on. */
    function begin(rate) {
      mine.band = openBand({
        rate,
        effect,
        sensitivity,
        mayFlash: () => page.state()?.flashing !== false,
        treeFps: () => page.state()?.fps ?? USUAL_RATE,
      });
      return mine.band.hear;
    }
    let microphone;
    try {
      microphone = await openMicrophone({ start: begin, lost: () => mine === playing && finish('lost') });
    } catch (e) {
      if (mine !== playing) return;
      playing = null;
      phase = 'off';
      note = NO_MICROPHONE[e.why];
      changed();
      return;
    }
    if (mine !== playing) return microphone.close();
    mine.microphone = microphone;
    phase = 'on';
    page.screen.borrow(guest);
    page.screen.codeOnTree(() => (playing?.feed ? 'this' : null));
    view.play(mine.band.onScreen);
    stayAwake();
    follow();
    changed();
  }
  /** A phone that goes dark hears nothing any more. */
  async function stayAwake() {
    try {
      const lock = await navigator.wakeLock.request('screen');
      if (playing) awake = lock;
      else lock.release();
    } catch (e) {
      /* then the person has to keep it on */
    }
  }
  const comeBack = () => {
    if (playing && !document.hidden) stayAwake();
  };
  document.addEventListener('visibilitychange', comeBack);
  // The page is closed or loaded again: the real tree is free at once, and not only when nothing has come for a while.
  const leave = () => finish('');
  addEventListener('pagehide', leave);

  // Another tree in the picture: what plays there does not reach the real one, as everywhere on the page.
  const unwatch = page.picture.watch(follow);
  // Without a real tree nobody else says that the lights were switched off.
  let hadTree = canReach();
  let wasLit = page.state()?.show.id !== null;
  const unlisten = page.listen(state => {
    const isLit = state.show.id !== null;
    if (wasLit && !isLit && !canReach()) finish('lights');
    wasLit = isLit;
    // The state comes every few seconds, and only this of it is seen in the panel.
    if (canReach() !== hadTree) changed();
    hadTree = canReach();
  });

  return {
    get now() {
      return { phase, note, effect, sensitivity, canReach: canReach() };
    },
    /** How loud it is, 0 to 1, and how many beats there were; null if nothing is heard. */
    heard: () => (phase === 'on' ? playing.band.heard() : null),
    start,
    stop: () => finish(''),
    choose(id) {
      effect = findMusicEffect(id);
      memory.set({ music: { effect: id, sensitivity } });
      playing?.band?.choose(effect);
      page.redraw();
      changed();
    },
    setSensitivity(value) {
      sensitivity = value;
      memory.set({ music: { effect: effect.id, sensitivity } });
      playing?.band?.setSensitivity(value);
    },
    close() {
      document.removeEventListener('visibilitychange', comeBack);
      removeEventListener('pagehide', leave);
      unwatch();
      unlisten();
      finish('');
      // It may stand aside for something that was chosen.
      page.screen.giveBack();
    },
  };
}
