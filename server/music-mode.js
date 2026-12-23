/* The tree follows music by itself, with no page open: a microphone device in the home
 * says what it hears (sound-port.js), and the pictures are drawn here. It is a mode of the
 * tree, off until somebody switches it on, and it survives a restart.
 *
 * While it is on, the tree shows its usual effect until there is music, and again some
 * time after there was any. The music has to give way to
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

const BEGINS_S = 1;              // there is music if it was heard so lately
const QUIET_S = 12;              // so long the tree waits for the next song, before its show comes back. The ear takes
                                 // some seconds more until it is sure that there is no music (moments.js)
const SILENT_S = 3;              // without a word from the device it is gone
const FADE_S = 1.5;              // back to the show: slow enough for a home in which nothing may flash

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
 * clock            so tests can bring their own
 */
export function openMusicMode({
  kept, soundPort, show, layout, supervisor, mayFlash, fps, isMeasuring, whoElse, clock = now,
}) {
  const settings = tidy(kept.read());
  let stopListening = null;
  /** The device that speaks, or null: { address, isOurs, ear, heard, since }, `since` being when it began. */
  let device = null;
  let playing = openPlaying(findMusicEffect(settings.effect));
  let way = null;                // the pictures cover the show (quick-way.js)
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
      device = { address, isOurs, ear: openValues({ isOurs }), since: time };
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
  function draw(time) {
    const { ear, since } = device, why = reason();
    if (why) return giveWay(why);
    const quiet_s = ear.hasHeard ? ear.quiet_s : Infinity;
    if (quiet_s > QUIET_S) return giveWay('no music');
    if (!way && quiet_s > BEGINS_S) return undefined;
    const tree = layout() ?? livingRoom, second = time - since;
    if (!way) log('the tree follows music');
    way ??= openQuickWay({ layout: tree, supervisor, mayFlash, clock });
    const pictures = onTree(tree, () => playing.pictures(second, ear.now(time)));
    // It is made so soft that this never happens. If it does, the show comes back for a moment.
    if (!way.show(pictures.map(bytesOf))) giveWay('flashing');
    return undefined;
  }
  /** Back to the show, if its pictures were to be seen. */
  function giveWay(why, fade_s = FADE_S) {
    if (!way) return;
    // Those of a page or of another program go the same way: theirs take the place of ours, and nothing is to end.
    const isTakenOver = ['page', 'program'].includes(whoElse());
    if (!isTakenOver) supervisor()?.endReceived({ rest_s: way.rest_s(), fade_s });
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
  function set(changes) {
    const before = { ...settings };
    for (const key of Object.keys(settings)) if (changes[key] !== undefined) settings[key] = changes[key];
    if (changes.on !== undefined) ended = null;
    if (Object.keys(settings).every(key => settings[key] === before[key])) return;
    kept.write({ ...settings });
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
    /** { on, effect, sensitivity }, any of them. */
    set,
    /** `tell()` is called after every change of the settings. */
    onChange: tell => listeners.push(tell),
    /** Somebody chose something else for the tree. */
    makeWay() {
      if (!settings.on) return;
      set({ on: false });
      ended = 'chosen';
    },
    /** Nothing may flash from now on. */
    calm() {
      if (way?.isFlashing()) giveWay('flashing');
    },
    /** The LEDs are other ones now, or somewhere else. */
    startOver: () => giveWay('another tree'),
    isShown: () => !!way,
    /** For the page. */
    state: () => ({
      ...settings,
      trouble: soundPort.trouble(),
      from: device?.address ?? null,
      hears: !!device?.ear.hasHeard && device.ear.quiet_s < BEGINS_S,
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
