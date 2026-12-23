/* The tree follows music by itself, with no page open: a microphone device in the home
 * says what it hears (sound-port.js), and the pictures are drawn here. It is a mode of the
 * tree, off until somebody switches it on, and it survives a restart.
 *
 * While it is on, the tree shows its usual effect until there is music, and again a few
 * seconds after it has ended. Music is what has a rhythm: speech only makes the tree dark
 * and restless. The music has to give way to
 *   lights that are off, and patterns that measure the tree, for as long as they last
 *   a page that sends pictures, and another light program, for as long as they come
 *   whoever chooses an effect: that switches the mode off
 */
import { now } from '../common/clock.js';
import { log } from '../common/log.js';
import livingRoom from '../web/trees/living_room.js';
import { onTree } from '../web/effects/draw.js';
import { MUSIC_EFFECTS, findMusicEffect } from '../web/music/index.js';
import { bytesOf, openPlaying } from '../web/music/playing.js';
import { openValues } from '../web/music/values.js';
import { openQuickWay } from './quick-way.js';
import { tryToKeep } from './store.js';

const HEARS_S = 1.5;             // something is heard if it was there so lately. A page asks every three seconds
const LOOKS_S = 0.5;             // so often the ear is asked for a rhythm, while there is none yet
const LOOKS_AGAIN_S = 2;         // and so often while the tree follows it: that takes some milliseconds each time
const STILL_S = 5.5;             // so long a song may be silent, before the show comes back
const WITHOUT_RHYTHM_S = 15;     // and so long it may go on without a beat: a quiet verse, or somebody talks
const SILENT_S = 3;              // without a word from the device it is gone
const FADE_S = 1.5;              // back to the show: slow enough for a home in which nothing may flash
const APART_S = 0.3;             // the show is whole again for so long, before the music covers it once more
const AFTER_OTHERS_S = 2.6;      // so long the pictures of a page or a program take to go: they rest 0.8 s at most and fade
                                 // for 1.5 (quick-way.js, received.js)
const AFTER_FLASH_S = 5;         // and for so long if the pictures would have flashed

export const isMusicEffect = id => MUSIC_EFFECTS.some(effect => effect.id === id);
export const isSensitivity = value => Number.isFinite(value) && value >= -1 && value <= 1;

/** The settings as they were kept; the file may have been changed by hand. */
const tidy = ({ on, effect, sensitivity }) => ({
  on: on === true,
  effect: findMusicEffect(effect).id,
  sensitivity: isSensitivity(sensitivity) ? sensitivity : 0,
});

/**
 * kept             { read(), write(settings) }: { on, effect, sensitivity }, as somebody set them
 * soundPort        sound-port.js, the home's
 * show, layout()   of this tree, as for live.js
 * supervisor()     plays on the lights (keeper.js), null while nothing is played
 * mayFlash(), fps()       the home's answers
 * isMeasuring(id)  whether a show is a pattern for measuring
 * whoElse()        who sends pictures to this tree now: 'page' for quick ones, 'code', 'program', or null
 * clock, openWay   so tests can bring their own
 */
export function openMusicMode({
  kept, soundPort, show, layout, supervisor, mayFlash, fps, isMeasuring, whoElse, clock = now, openWay = openQuickWay,
}) {
  let settings = tidy(kept.read());
  let stopListening = null;
  /** The device that speaks, or null: { address, isOurs, ear, and when it was heard, since when it is there, when it was
   * looked for a rhythm, whether there was one, and when it was sure (rhythmAt) }. */
  let device = null;
  let playing = openPlaying(findMusicEffect(settings.effect));
  let way = null;                // the pictures cover the show (quick-way.js)
  let notBefore = 0;             // until then nothing covers it: something else still fades away
  let timer = null, nextAt = 0;
  let ended = null;              // 'chosen': somebody chose an effect, and that switched it off
  const listeners = [];

  /** Why the music is not to be seen now, null if it may be. */
  function reason() {
    const { id } = show.get();
    if (id === null) return 'lights';
    return isMeasuring(id) ? 'measuring' : whoElse();
  }

  // ---------------------------------------------------------------- the pictures
  function hear({ bands, isOurs }, address) {
    const time = clock();
    if (device?.address !== address || device.isOurs !== isOurs) {
      device = { address, isOurs, ear: openValues({ isOurs }), since: time, looked: 0, wasRhythmic: false, rhythmAt: -Infinity };
      device.ear.setSensitivity(settings.sensitivity);
    }
    device.heard = time;
    // A beat is seen at once, and not when the next picture is due.
    if (device.ear.hear(bands, time)) nextAt = time;
    if (!timer || nextAt === time) look();
  }
  /** Again and again, as long as the device speaks. */
  function look() {
    clearTimeout(timer);
    timer = null;
    const time = clock();
    if (!device) return;
    if (time - device.heard > SILENT_S) {
      giveWay('the device is silent');
      device = null;
      return;
    }
    if (time >= nextAt) {
      draw(time);
      nextAt = Math.max(nextAt, time - 1 / fps()) + 1 / fps();
    }
    timer = setTimeout(look, Math.max(1, 1000 * (nextAt - clock())));
  }
  /** Why there is no music, null if there is. To begin it takes a rhythm just now, to go on one some time ago. */
  function whyOver(time) {
    const { ear } = device;
    if (time - device.looked >= (way ? LOOKS_AGAIN_S : LOOKS_S)) {
      device.looked = time;
      const isRhythmic = ear.isRhythmic();
      // Once is chance: even words come evenly now and then.
      if (isRhythmic && device.wasRhythmic) device.rhythmAt = time;
      device.wasRhythmic = isRhythmic;
    }
    if (ear.still_s > (way ? STILL_S : HEARS_S)) return 'no music';
    return time - device.rhythmAt > (way ? WITHOUT_RHYTHM_S : LOOKS_S) ? 'no rhythm' : null;
  }
  function draw(time) {
    const { ear, since } = device, why = reason();
    if (why) {
      giveWay(why);
      // Whatever it is, the show will come back with a fade: there must be no hard cut into that.
      notBefore = Math.max(notBefore, time + AFTER_OTHERS_S);
      return;
    }
    const over = whyOver(time);
    if (way && over) giveWay(over);
    if (!way && (over || time < notBefore)) return;
    const tree = layout() ?? livingRoom, second = time - since;
    if (!way) log('the tree follows music');
    way ??= openWay({ layout: tree, supervisor, mayFlash, clock });
    const pictures = onTree(tree, () => playing.pictures(second, ear.now(time)));
    // It is made so soft that this never happens. If it does, the show comes back for a moment.
    if (!way.show(pictures.map(bytesOf))) giveWay('flashing', FADE_S, AFTER_FLASH_S);
  }
  /** Back to the show, if its pictures were to be seen; it stays for `apart_s` at least. */
  function giveWay(why, fade_s = FADE_S, apart_s = APART_S) {
    if (!way) return;
    const rest_s = way.rest_s();
    // Those of a page or of another program go the same way: theirs take the place of ours, and nothing is to end.
    const isTakenOver = ['page', 'program'].includes(whoElse());
    if (!isTakenOver) supervisor()?.endReceived({ rest_s, fade_s });
    notBefore = clock() + rest_s + fade_s + apart_s;
    way = null;
    log('the tree does not follow music any more:', why);
  }
  function forget(why) {
    clearTimeout(timer);
    timer = null;
    giveWay(why);
    device = null;
  }
  // The timetable switches the lights off, or the scan puts up its pattern.
  show.onChange(() => {
    if (way && reason()) giveWay(reason(), show.get().fade_s);
  });

  // ---------------------------------------------------------------- the settings
  /** Listens, or not any more, as it is set. */
  function follow() {
    const isWanted = settings.on && !!supervisor();
    if (isWanted === !!stopListening) return;
    if (isWanted) stopListening = soundPort.listen(hear);
    else {
      stopListening();
      stopListening = null;
      forget('switched off');
    }
  }
  function set(changes, keep = kept.write) {
    const before = settings, given = Object.keys(before).filter(key => changes[key] !== undefined);
    const isOther = given.some(key => changes[key] !== before[key]);
    const next = { ...before, ...Object.fromEntries(given.map(key => [key, changes[key]])) };
    if (isOther) keep(next);
    if (changes.on !== undefined) ended = null;
    if (!isOther) return;
    settings = next;
    if (device) {
      playing.choose(findMusicEffect(settings.effect), clock() - device.since);
      device.ear.setSensitivity(settings.sensitivity);
    } else playing = openPlaying(findMusicEffect(settings.effect));
    if (settings.on !== before.on) log('music from a microphone device', settings.on ? 'on' : 'off');
    follow();
    for (const tell of listeners) tell();
  }

  return {
    follow,
    /** { on, effect, sensitivity }, any of them. An error if it cannot be kept. */
    set: changes => set(changes),
    /** `tell()` is called after every change of the settings. */
    onChange: tell => listeners.push(tell),
    /** Somebody chose something else for the tree. */
    makeWay() {
      if (!settings.on) return;
      // They chose an effect, and get it, also if this cannot be kept.
      set({ on: false }, next => tryToKeep(() => kept.write(next)));
      ended = 'chosen';
    },
    /** Nothing may flash from now on. */
    calm() {
      if (way?.isFlashing()) giveWay('flashing', FADE_S, AFTER_FLASH_S);
    },
    /** The LEDs are other ones now, or somewhere else. */
    startOver: () => giveWay('another tree'),
    isShown: () => !!way,
    /** For the page. */
    state: () => ({
      ...settings,
      trouble: soundPort.trouble(),
      from: device?.address ?? null,
      hears: !!device && device.ear.still_s < HEARS_S,
      shown: !!way,
      why: settings.on && device ? reason() : null,
      ended,
    }),
    close() {
      stopListening?.();
      stopListening = null;
      forget('the end');
    },
  };
}
