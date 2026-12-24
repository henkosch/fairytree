/* What a tree hears, for the effects that move to sound: in this order
 *
 *   the microphone device somebody chose for it (sound-port.js), while that speaks
 *   a page that listens with the microphone of its phone or computer, while it sends
 *   whichever device speaks, if none was chosen
 *
 * and if there is none of them, nothing: then every string and every page has the same
 * made-up rhythm by itself (effects/engine/hearing/rhythm.js). From here only values go on,
 * the pieces of effects/engine/hearing/sound.js: how loud it is, and the beats. The lights
 * and the pages draw.
 *
 * Nobody listens while the effect that is on does not move to sound.
 */
import { now } from '../shared/node/clock.js';
import { log } from '../shared/node/log.js';
import { openLateness } from '../shared/lateness.js';
import { SILENT_S } from '../effects/engine/hearing/heard.js';
import { openLine } from '../effects/engine/hearing/line.js';
import { PITCHES, SILENCE } from '../effects/engine/hearing/sound.js';
import { openValues } from '../effects/engine/hearing/values.js';
import { isDevice } from './sound-port.js';

const HEARS_S = 1.5;             // something is heard if it was there so lately. A page asks every three seconds

export const isSensitivity = value => Number.isFinite(value) && value >= -1 && value <= 1;
const MOST_PIECES = 64;          // in one request: more than half a second of sound
const isShare = value => Number.isFinite(value) && value >= 0 && value <= 1;
const isBeat = beat => (
  beat === null || (Number.isInteger(beat?.number) && Number.isFinite(beat.at) && isShare(beat.strength) && isShare(beat.high))
);
const isPiece = piece => (
  ['level', 'bass', 'middle', 'treble', 'swell'].every(name => isShare(piece?.[name]))
  && Number.isFinite(piece.at) && Number.isFinite(piece.flow) && isBeat(piece.beat)
  && Array.isArray(piece.pitches) && piece.pitches.length === PITCHES && piece.pitches.every(isShare)
);
/** Whether these are pieces of sound (effects/engine/hearing/sound.js) as a page sends them. */
export const arePieces = pieces => (
  Array.isArray(pieces) && pieces.length > 0 && pieces.length <= MOST_PIECES && pieces.every(isPiece)
);
/** The settings as they were kept; the file may have been changed by hand. */
const tidy = ({ device, sensitivity }) => ({
  device: isDevice(device) ? device : null,
  sensitivity: isSensitivity(sensitivity) ? sensitivity : 0,
});

/**
 * kept             { read(), write(settings) }: { device, sensitivity }: the device it follows (sound-port.js), null for
 *                  whichever there is, and how sensitive the ear for it is
 * soundPort        sound-port.js, the home's
 * movesToSound()   whether the effect that is on does
 * isPlayed()       whether the lights are played from here
 * tell(pieces)     what is heard, piece by piece; null: nobody listens any more
 * clock            so tests can bring their own
 */
export function openTreeSound({ kept, soundPort, movesToSound, isPlayed, tell, clock = now }) {
  let settings = tidy(kept.read());
  let stopListening = null;
  let device = null;             // the one that spoke last: { id, address, isOurs, ear, at }, `at` when that was
  let page = null;               // the same of the page that listens: { listener, lateness, at, told }, `told` up to which
                                 // moment of its own it has said what it hears
  let followed = null;           // 'device' or 'page', whoever was followed last
  const line = openLine();

  const speaks = one => !!one && clock() - one.at <= SILENT_S;
  /** Who is followed now, null if nobody speaks. */
  function whom() {
    if (speaks(device) && (settings.device !== null || !speaks(page))) return 'device';
    return speaks(page) ? 'page' : null;
  }
  /** Hands on what somebody has heard, if it is the one who is followed. */
  function pass(who, listener, pieces, late_s) {
    const isFollowed = stopListening !== null && whom() === who;
    if (isFollowed && followed !== who) log('the tree moves to what a', who === 'page' ? 'phone or computer hears' : 'microphone device hears');
    if (!isFollowed) return false;
    followed = who;
    if (pieces.length) tell(pieces.map(piece => line(listener, piece, late_s)));
    return true;
  }

  function hearDevice({ bands, isOurs }, { id, address }) {
    const at = clock();
    if (device?.id !== id || device.isOurs !== isOurs) {
      device = { id, isOurs, ear: openValues({ isOurs }) };
      device.ear.setSensitivity(settings.sensitivity);
    }
    Object.assign(device, { address, at });
    device.ear.hear(bands, at);
    const { piece } = device.ear;
    // The first packet only says when it came: how long its sound lasts one knows with the second.
    if (piece !== SILENCE) pass('device', device.ear, [piece], at - piece.at);
  }
  /** Nobody is followed any more: the lights need not wait until they notice that nothing comes. */
  function letGo() {
    if (followed) tell(null);
    followed = null;
  }

  return {
    /** Listens, or not any more: the effect is another one, or the lights are played from now on. */
    follow() {
      const isWanted = isPlayed() && movesToSound();
      if (isWanted === !!stopListening) return;
      if (isWanted) stopListening = soundPort.listen(hearDevice, () => settings.device);
      else {
        stopListening();
        stopListening = device = null;
        letGo();
      }
    },
    /** { device, sensitivity }, any of them. An error if it cannot be kept. */
    set(changes) {
      const next = { ...settings, ...changes };
      kept.write(next);
      if (next.device !== settings.device) device = null;
      settings = next;
      device?.ear.setSensitivity(settings.sensitivity);
    },
    /** A page tells what it hears: `pieces` with the times of its own clock, and `made_s` when it sent them. One page at a
     * time: `listener` is its name. Returns who is followed: 'page' that is this one, 'other page', 'device', or null if the
     * effect does not move to sound. */
    hearPage({ listener, made_s, pieces }) {
      const at = clock();
      if (speaks(page) && page.listener !== listener) return 'other page';
      if (page?.listener !== listener) page = { listener, lateness: openLateness(), told: -Infinity };
      page.at = at;
      const late_s = page.lateness(made_s, at);
      // One request may overtake another on its way.
      const next = pieces.filter(piece => piece.at > page.told);
      page.told = next.at(-1)?.at ?? page.told;
      if (pass('page', listener, next, late_s)) return 'page';
      return stopListening && whom();
    },
    /** That page does not listen any more. */
    endPage(listener) {
      if (page?.listener !== listener) return;
      page = null;
      if (followed === 'page') letGo();
    },
    /** For the page: `by` says who is followed. */
    state: () => ({
      ...settings,
      by: stopListening && whom(),
      from: speaks(device) ? device.address : null,
      hears: speaks(device) && device.ear.still_s < HEARS_S,
      devices: soundPort.devices(),
      trouble: soundPort.trouble(),
    }),
    close() {
      stopListening?.();
      stopListening = device = null;
      letGo();
    },
  };
}
