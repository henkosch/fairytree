/* The microphone of this page, from "Listen" to "Stop". While it listens, the effects that
 * move to sound follow it on the screen and, if the real tree shows the same, there, too. It
 * goes on when the panel is closed: a button on the picture shows that it listens
 * (shell/microphone-sign.js).
 *
 *   phase    'off', 'asking' (the browser asks the person for the microphone) or 'on'
 *   note     the key of a text that says why it is off, or why the real tree does not follow it; '' for none
 */
import { openHearing } from '../../../effects/engine/hearing/hearing.js';
import { measureOfPage } from '../../../effects/engine/hearing/strengths.js';
import { openLateness } from '../../../shared/lateness.js';
import { announcer } from '../../data/announcer.js';
import { memory } from '../../data/storage.js';
import { openMeterFeed } from './meter-feed.js';
import { openMicrophone } from './microphone.js';
import { openSoundFeed } from './sound-feed.js';

/** Why there is no microphone (microphone.js). */
const NO_MICROPHONE = {
  refused: 'music.refused',
  none: 'music.no_microphone',
  busy: 'music.microphone_busy',
  slow: 'music.microphone_slow',
  failed: 'music.microphone_failed',
};
/** Why the real tree does not follow it (server/tree-sound.js). */
const NOT_ON_TREE = { 'other page': 'music.tree_busy', device: 'music.tree_device', gone: 'music.tree_gone' };

const seconds = () => performance.now() / 1000;

function openListening(page) {
  const kept = memory.get('music');
  let sensitivity = kept.sensitivity ?? 0;
  let microphone = kept.microphone ?? null; // { id, label }, null for the usual one of this device
  let isMissing = false; // the chosen one is gone, and the usual one listens
  let phase = 'off';
  let note = '';
  let ending = null; // while it is on or asked for: `ending.abort()` lets go of the microphone
  let hearing = null;
  let measure = null;
  let feed = null; // to the real tree
  let awake = null; // keeps the screen of a phone from going dark
  const listeners = announcer();

  const keep = () => memory.set({ music: { sensitivity, microphone } });
  function say(next) {
    if (note === next) return;
    note = next;
    listeners.tell();
  }

  // ------------------------------------------------------------- what it hears
  /** For the meters: what the microphone has given since it was asked last, null for nothing. */
  function takeSound() {
    const bands_db = hearing?.takeStrongest();
    return bands_db ? measure.soundOf(bands_db, sensitivity) : null;
  }
  const watchSound = openMeterFeed(takeSound);

  function begin(rate) {
    hearing = openHearing({ rate });
    hearing.setSensitivity(sensitivity);
    measure = measureOfPage(hearing.bandCount);
    // The sound has a clock of its own.
    const lateness = openLateness();
    let heardAt = 0;
    return samples => {
      hearing.hear(samples);
      const { piece } = hearing;
      if (piece.at <= heardAt) return;
      heardAt = piece.at;
      const pieces = page.sound.hear([piece], lateness(piece.at, seconds()));
      if (page.sound.isForTree()) tellTree(pieces);
      else leaveTree();
    };
  }
  function tellTree(pieces) {
    feed ??= openSoundFeed({ send: page.sound.send, tell: by => say(NOT_ON_TREE[by] ?? '') });
    feed.add(pieces);
  }
  function leaveTree() {
    if (!feed) return;
    feed.stop();
    feed = null;
    say('');
  }

  // ------------------------------------------------------------- from start to stop
  function stop(why = '') {
    if (!ending) return;
    ending.abort();
    ending = hearing = null;
    leaveTree();
    awake?.release().catch(() => {});
    awake = null;
    phase = 'off';
    note = why;
    page.sound.listenWith(null);
    listeners.tell();
  }
  async function start() {
    const mine = (ending = new AbortController());
    phase = 'asking';
    note = '';
    isMissing = false;
    listeners.tell();
    try {
      const opened = await openMicrophone({
        wanted: microphone,
        start(rate) {
          page.sound.listenWith({ watchSound });
          return begin(rate);
        },
        lost: () => mine === ending && stop('music.ended_lost'),
        signal: mine.signal,
      });
      ({ isMissing } = opened);
    } catch (e) {
      if (mine === ending) stop(NO_MICROPHONE[e.why]);
      return;
    }
    if (mine !== ending) return;
    phase = 'on';
    stayAwake();
    listeners.tell();
  }
  /** A phone that goes dark hears nothing any more. */
  async function stayAwake() {
    try {
      const lock = await navigator.wakeLock.request('screen');
      if (phase === 'on') awake = lock;
      else lock.release();
    } catch (e) {
      /* then the person has to keep it on */
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (phase === 'on' && !document.hidden) stayAwake();
  });
  addEventListener('pagehide', () => stop());

  return {
    get now() {
      return { phase, note, sensitivity, microphone, isMissing };
    },
    /** listen(tell): tell() when anything of that has changed. Returns what ends it. */
    listen: listeners.listen,
    /** How loud it is, 0 to 1, how many beats there were, and for how many seconds there has been no music; null if nothing
     * is heard. */
    heard() {
      if (phase !== 'on') return null;
      const { counted: beats, quiet_s } = hearing;
      return { swell: hearing.now().swell, beats, quiet_s };
    },
    watchSound,
    start,
    stop: () => stop(),
    setSensitivity(value) {
      sensitivity = value;
      keep();
      hearing?.setSensitivity(value);
    },
    /** Another microphone of this device, { id, label }, or null for the usual one. */
    listenWith(one) {
      microphone = one;
      isMissing = false;
      keep();
      if (phase === 'off') return listeners.tell();
      stop();
      return start();
    },
  };
}
let only = null;
/** There is one for the whole page. */
export const listeningOn = page => (only ??= openListening(page));
