/* Pictures from another light program on this tree, xLights or LedFx for example.
 * They cover the show for as long as they come; below it everything goes on, so
 * afterwards the tree shows what it would have shown anyway.
 *
 * They may go with music. So they are passed on at once, unlike those of a page
 * (editor-pictures.js), which come ahead of time.
 *
 * It is off until somebody switches it on. One program at a time: the first one
 * that sends, until nothing has come from it for some seconds. It has to give way to
 *   lights that are off    whoever switched them off: off means off
 *   a chosen show          until the program stops for a moment, or somebody lets it play again
 *   code on trial, patterns that measure the tree, and what lies over the show for a moment (playback/moment.js), for
 *                          as long as they are on
 *   the rule that nothing may flash    as with a chosen show
 */
import { now } from '../../shared/node/clock.js';
import { log } from '../../shared/node/log.js';
import { placesOf } from '../../effects/engine/draw.js';
import livingRoom from '../../shared/trees/living_room.js';
import { flashWatcher, pictureOf } from '../../effects/engine/flashing.js';
import { USUAL_PORT, listenAt } from './ddp.js';
import { stringsIn } from './editor-pictures.js';

const FPS = 30;                  // the flashing rule counts so many pictures a second
const MOST_FPS = 60;             // more are not passed on. The players take the newest whenever their lights can
const EARLY_S = 0.005;           // pictures do not come evenly: so much too early is on time
const SILENT_S = 3;              // without a picture it is over. xLights sends one that stays the same every 2 s
const LISTEN_MS = 500;
const FADE_S = 1.5;              // back to the show: slow enough for a home in which nothing may flash
/** When nothing may flash and the picture has just got dark, it stands still before it fades (see editor-pictures.js). */
const CALM_S = 0.8, SOON_S = 0;

export const isPort = value => Number.isInteger(value) && value >= 1024 && value <= 65535;
/** Each tree has a port of its own: 4048 for the first, 4049 for the one with the id 2 and so on. */
export const portFor = treeId => USUAL_PORT + Number(treeId) - 1;

/**
 * kept             { read(), write(settings) }: { on, port }, as somebody set them. An error if that is not possible
 * usualPort        until somebody says otherwise
 * show, layout()   of this tree, as for editor-pictures.js
 * isPlayed()       whether the lights are played from here
 * showPictures(), endPictures()   put pictures on the lights, and take them away (docs/architecture/player-api.md)
 * mayFlash()       whether anything may flash
 * isMeasuring(id)  whether a show is a pattern for measuring
 * isTrying()       whether a page tries code on the tree
 * isLightShow()    whether a light show plays on it
 * isCovered()      whether something lies over the show for a moment
 * listen, clock    so tests can bring their own
 */
export function openExternalPictures({ kept, usualPort, show, layout, mayFlash, isMeasuring, isTrying, ...own }) {
  const { isPlayed, showPictures, endPictures } = own;
  const { listen = listenAt, clock = now, isCovered = () => false, isLightShow = () => false } = own;
  let { on: isOn = false, port = usualPort } = kept.read();
  let socket = null, trouble = null;
  /** The program that sends, or null:
   *   address, port   where it is
   *   leds, buffer    of each string, and the colours as they have come so far
   *   first, last     the bytes it has sent something for
   *   picture         the last whole one
   *   heard, passed   when that came, and when one was last passed on to the players
   *   waiting         a timer: the last one came too soon
   *   refused         'chosen' or 'flashing': it has to stop for a moment first
   *   watch, begun, number, dimmed, flashed    looks for flashes: numbers of pictures, as playback/flash-checks.js
   *                                            counts them */
  let sender = null;
  let isCovering = false;        // the tree shows its pictures
  let faded = 0;                 // when nothing is left of those before
  let timer = null;

  /** Why its pictures are not to be seen now, null if they are. */
  function reason() {
    const { id } = show.get();
    if (id === null) return 'lights';
    if (isMeasuring(id)) return 'measuring';
    if (isCovered()) return 'moment';
    if (isLightShow()) return 'light show';
    return isTrying() ? 'code' : sender.refused;
  }

  // ---------------------------------------------------------------- what comes
  function begin({ address, port: from }) {
    const tree = layout() ?? livingRoom, leds = tree.strings.map(string => string.points.length), time = clock();
    timer ??= setInterval(listenForSilence, LISTEN_MS);
    return {
      address, port: from, leds,
      buffer: Buffer.alloc(3 * leds.reduce((sum, count) => sum + count, 0)),
      first: Infinity, last: 0, picture: null,
      heard: time, passed: -Infinity, waiting: null, refused: null,
      watch: flashWatcher(placesOf(tree)), begun: time, number: -1, dimmed: -Infinity, flashed: -Infinity,
    };
  }
  /** xLights sends "now, all together" from another port than the colours. */
  const isSender = ({ data }, { address, port: from }) => (
    address === sender.address && (from === sender.port || !data.length)
  );
  function hear(packet, from) {
    if (!sender && packet.data.length) sender = begin(from);
    if (!sender || !isSender(packet, from)) return;
    const { offset, data, push } = packet, { buffer } = sender;
    if (data.length) {
      sender.first = Math.min(sender.first, offset);
      sender.last = Math.max(sender.last, offset + data.length);
      // More LEDs than ours are left out.
      if (offset < buffer.length) data.copy(buffer, offset);
    }
    if (push) pushed();
  }
  /** What has come is a whole picture. */
  function pushed() {
    const time = clock(), wait_s = sender.passed + 1 / MOST_FPS - EARLY_S - time;
    sender.heard = time;
    sender.picture = Buffer.from(sender.buffer);
    clearTimeout(sender.waiting);
    if (wait_s <= 0) pass();
    else sender.waiting = setTimeout(pass, 1000 * wait_s);
  }
  /** Shows the last picture, if it may be seen. */
  function pass() {
    const time = clock(), { picture, leds } = sender;
    sender.passed = time;
    lookAt(pictureOf(picture, leds), time);
    if (sender.flashed === sender.number && !mayFlash()) sender.refused = 'flashing';
    if (reason()) return giveWay();
    if (time < faded) return;
    if (!isCovering) log('pictures from another program');
    isCovering = true;
    showPictures({ parts: stringsIn(picture, 0, leds).map(rgb => ({ rgb: rgb.toString('base64') })) });
  }
  /** Notes whether it flashes. */
  function lookAt(picture, time) {
    const number = (time - sender.begun) * FPS, { flashes, score } = sender.watch(picture, number);
    sender.number = number;
    if (flashes) sender.dimmed = number;
    if (score >= 1) sender.flashed = number;
  }

  // ---------------------------------------------------------------- how it ends
  /** Back to the show, if its pictures were to be seen. */
  function giveWay(fade_s = FADE_S) {
    if (!isCovering) return;
    isCovering = false;
    const isDim = !mayFlash() && sender.dimmed > sender.number - FPS, rest_s = isDim ? CALM_S : SOON_S;
    faded = clock() + rest_s + fade_s;
    log('no more pictures from another program:', reason() ?? 'over');
    endPictures({ rest_s, fade_s });
  }
  function forget() {
    if (!sender) return;
    giveWay();
    clearTimeout(sender.waiting);
    clearInterval(timer);
    sender = timer = null;
  }
  function listenForSilence() {
    if (clock() - sender.heard > SILENT_S) forget();
    // Somebody has begun to try code, and the next picture may take a while.
    else if (reason()) giveWay();
  }
  function refuse(why) {
    if (!sender) return;
    sender.refused = why;
    giveWay();
  }
  // The timetable switches the lights off, or the scan puts up its pattern.
  show.onChange(() => {
    if (sender && reason()) giveWay(isCovered() ? FADE_S : show.get().fade_s);
  });

  /** Opens the port, or closes it, as it is set. */
  function follow() {
    socket?.close();
    forget();
    trouble = null;
    socket = isOn && isPlayed() ? listen(port, { hear, trouble: what => {
      trouble = what;
    } }) : null;
  }
  /** What the program says about its LEDs: the number of its first one, and how many there are up to its last. */
  const sent = () => (sender.last ? { first: Math.floor(sender.first / 3), leds: Math.ceil(sender.last / 3) } : null);

  return {
    follow,
    /** Somebody chose something else for the tree. */
    makeWay: () => refuse('chosen'),
    /** Nothing may flash from now on. */
    calm() {
      if (sender && sender.flashed > sender.number - FPS) refuse('flashing');
    },
    /** The LEDs are other ones now, or somewhere else. The next picture begins anew. */
    startOver: forget,
    isShown: () => isCovering,
    /** `resume`: whoever has to wait because of a chosen show may play again. An error if it cannot be kept. */
    set({ on = isOn, port: wanted = port, resume = false }) {
      const isOther = on !== isOn || wanted !== port;
      if (isOther) kept.write({ on, port: wanted });
      if (resume && sender) sender.refused = null;
      if (!isOther) return;
      isOn = on;
      port = wanted;
      log('pictures from other programs', isOn ? 'on' : 'off');
      follow();
    },
    /** For the page. */
    state: () => ({
      on: isOn, port, trouble,
      leds: (layout() ?? livingRoom).strings.reduce((sum, string) => sum + string.points.length, 0),
      from: sender?.address ?? null,
      sent: sender && sent(),
      shown: isCovering,
      why: sender && reason(),
    }),
    close() {
      forget();
      socket?.close();
      socket = null;
    },
  };
}
