/* From "Start" to "Stop": gets the microphone, lets the band play (band.js) on the
 * screen and on the real tree (tree-side.js), and puts everything back at the end,
 * whoever ends it.
 *
 *   phase    'off', 'asking' (the browser asks the person for the microphone) or 'on'
 *   note     the key of a text that says why it went off, or why the real tree stays out of it; '' for none
 */
import { findMusicEffect } from '../../../music/index.js';
import { USUAL_RATE } from '../../../shared/frame-rate.js';
import { openShared } from '../../data/shared-stream.js';
import { memory } from '../../data/storage.js';
import { openBand } from './band.js';
import { openMicrophone } from './microphone.js';
import { canReach, openTreeSide } from './tree-side.js';

/** Why there is no microphone (microphone.js). */
const NO_MICROPHONE = {
  refused: 'music.refused',
  none: 'music.no_microphone',
  busy: 'music.microphone_busy',
  slow: 'music.microphone_slow',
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
  quiet: 'music.ended_quiet',
  gone: 'music.ended_gone',
};

const METER_MS = 50; // so often a meter gets what the microphone has given

/** `changed()` is called when anything of what is written above has changed. */
export function openSession({ connection, page, view, name, changed }) {
  const kept = memory.get('music');
  let effect = findMusicEffect(kept.effect);
  let sensitivity = kept.sensitivity ?? 0;
  let microphone = kept.microphone ?? null; // { id, label }, null for the usual one of this device
  let isMissing = false; // the chosen one is gone, and the usual one listens
  let phase = 'off';
  let note = '';
  let playing = null; // while it is on or asked for: { ending, band, tree }; `ending.abort()` lets go of the microphone
  let awake = null; // keeps the screen of a phone from going dark

  const keep = () => memory.set({ music: { effect: effect.id, sensitivity, microphone } });
  const follow = () => playing?.tree?.follow();
  /** see(sound) many times a second as long as the microphone listens. Returns what ends that. */
  const watchSound = openShared(tellAll => {
    const looking = setInterval(() => {
      const sound = phase === 'on' && playing.band.takeSound();
      if (sound) tellAll(sound);
    }, METER_MS);
    return () => clearInterval(looking);
  });
  const guest = { name, switched: follow, left: () => finish('chosen'), watchSound };

  // ---------------------------------------------------------------- the end
  function finish(why) {
    if (!playing) return;
    const { ending, tree } = playing;
    playing = null;
    ending.abort();
    tree?.close();
    awake?.release().catch(() => {});
    awake = null;
    phase = 'off';
    note = why ? (ENDED[why] ?? 'music.ended_somehow') : '';
    page.screen.codeOnTree(() => null);
    if (page.screen.isLentTo(guest)) page.screen.giveBack();
    changed();
  }

  // -------------------------------------------------------------- the beginning
  async function start() {
    const mine = (playing = { ending: new AbortController(), band: null, tree: null });
    /** Ends it, unless that has happened and something else is on by now. */
    const over = why => mine === playing && finish(why);
    phase = 'asking';
    note = '';
    isMissing = false;
    changed();
    function begin(rate) {
      mine.band = openBand({
        rate,
        effect,
        sensitivity,
        mayFlash: () => page.state()?.flashing !== false,
        treeFps: () => page.state()?.fps ?? USUAL_RATE,
        quiet: () => over('quiet'),
      });
      return mine.band.hear;
    }
    try {
      ({ isMissing } = await openMicrophone({
        wanted: microphone,
        start: begin,
        lost: () => over('lost'),
        signal: mine.ending.signal,
      }));
    } catch (e) {
      if (mine !== playing) return;
      playing = null;
      phase = 'off';
      note = NO_MICROPHONE[e.why];
      changed();
      return;
    }
    if (mine === playing) play(mine, over);
  }
  /** The microphone is there: now it is seen. */
  function play(mine, ended) {
    phase = 'on';
    page.screen.borrow(guest);
    page.screen.codeOnTree(() => (playing?.tree?.isOn ? 'this' : null));
    view.play(mine.band.onScreen);
    stayAwake();
    mine.tree = openTreeSide({ connection, page, band: mine.band, say, ended });
    follow();
    changed();
  }
  /** Why the real tree does not show it, or ''. */
  function say(why) {
    note = why;
    page.redraw();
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
  let hadTree = canReach(connection);
  let wasLit = page.state()?.show.id !== null;
  const unlisten = page.listen(state => {
    const isLit = state.show.id !== null;
    if (wasLit && !isLit && !canReach(connection)) finish('lights');
    wasLit = isLit;
    // The state comes every few seconds, and only this of it is seen in the panel.
    if (canReach(connection) !== hadTree) changed();
    hadTree = canReach(connection);
  });

  return {
    get now() {
      return { phase, note, effect, sensitivity, microphone, isMissing, canReach: canReach(connection) };
    },
    /** How loud it is, 0 to 1, and how many beats there were; null if nothing is heard. */
    heard: () => (phase === 'on' ? playing.band.heard() : null),
    watchSound,
    start,
    stop: () => finish(''),
    choose(id) {
      effect = findMusicEffect(id);
      keep();
      playing?.band?.choose(effect);
      page.redraw();
      changed();
    },
    setSensitivity(value) {
      sensitivity = value;
      keep();
      playing?.band?.setSensitivity(value);
    },
    /** Another microphone of this device, { id, label }, or null for the usual one. */
    listenWith(one) {
      microphone = one;
      isMissing = false;
      keep();
      if (!playing) return changed();
      finish('');
      return start();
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
