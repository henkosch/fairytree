/* Plays the show on one string. The supervisor (supervisor/supervisor.js) starts one of
 * these per string and tells it everything over their channel; when that closes,
 * the player gives the lights back and ends, so none is left running on its own.
 *
 * What it is told, each of these when it changes:
 *   config   the string's entry in strings.json; with `release` the lights before it
 *            are not wanted any more, and are given back
 *   layout   where the LEDs are, or null for the ready-made tree
 *   show     what to play (Show in mixer.js). The same start with other parameters,
 *            or another id, goes on where it is.
 *   light    { level, over_s }: the overall brightness 0..1, and how soon
 *   fps      no more frames a second than that, even if the lights take more
 *   session  what the lights gave the supervisor and only one can hold, such as a login
 *   start    the lights are not as they were told to be (a power cut, Wi-Fi): get them ready again, or
 *            switch them off again if there is nothing to be seen
 *   hold     send nothing for now, the lights are not ours
 *   blink    blink for a few seconds, to show which string this is
 *   live     { start, end, fade_s }: pictures from a browser cover the show from then to then (editor-pictures.js)
 *   pictures { from, leds, rgb }: some of them
 *   received { rgb, eased }: a picture to be shown at once, from another light program; or the end of
 *            them, { rest_s, fade_s } (external-pictures.js)
 *   sound    what a microphone has heard, for an effect that moves to sound: the next pieces of it
 *            (effects/engine/hearing/sound.js), or null when nobody listens any more
 *
 * What it tells: `ready` once, when it can be told all this; every second how it is
 * getting on ({ fps, late, points, starting: its lights are not ready yet, on, off: whether they
 * were switched on, or off, as they should be, begun: how often they were told to show our pictures from then on,
 * held: nothing is sent to them }); and about an effect somebody wrote
 *   mistake  { id, version, problem }: it made a mistake
 *   stuck    { id, version }: its process hung or ended
 */
import { openHeard } from '../../effects/engine/hearing/heard.js';
import { createDimmer } from '../../shared/dimmer.js';
import { USUAL_RATE } from '../../shared/frame-rate.js';
import { applyGivenNow } from '../../shared/given.js';
import { now, sleep, until } from '../../shared/node/clock.js';
import { onEdit } from '../../shared/node/hot-reload.js';
import { goFirst } from '../../shared/node/priority.js';
import { withTimeouts } from '../drivers/_timeouts.js';
import { OURS, findDrivers } from '../drivers/index.js';
import { isMeasuring, pointsOf, useLayout } from '../drawing/built-in-effects.js';
import { frameTiming } from './frame-timing.js';
import { openEditorPictures } from './editor-pictures.js';
import { openMixer } from './mixer.js';
import { openExternalPictures } from './external-pictures.js';

const COMPLAIN_S = 60;                   // not more often about the same mistake
const BLINK_S = 4;
const BLINKS_PER_S = 2;
const BLINK_BRIGHTNESS = 160;
const REMIND_S = 0.5;                    // how often lights that are off hear that they are ours
const IDLE_MS = 50;
const AGAIN_MS = 100;                    // so often a received picture is sent again until the next one comes
/** What the lights show when nothing comes from us: after a power cut, while our computer is frozen, when the program has
 * stopped. Often that is the brightest white, and in the middle of the night a dim tree would become a floodlight. So
 * they get this faint candlelight, once, before their first picture. Never again: a Govee string that gets a colour
 * between pictures blinks. And not while the tree is to be dark: one that was just switched off may light up from it. */
const FAINT = [8, 3, 1];
const UNEVEN_S = 0.005;                  // they come a little early and late: so much the lights bear

const string = parseInt(process.argv[2], 10);
if (!process.send || !string) {
  console.error('The players run under the server: node server.js');
  process.exit(2);
}

goFirst();
let news = {};
let stopping = false;
const live = openEditorPictures(), received = openExternalPictures(), heard = openHeard();
process.on('message', ({ live: next, pictures, received: one, sound, ...message }) => {
  if (next) live.set(next, now());
  if (pictures) live.add(pictures, now());
  if (one?.rgb) received.add(one, now(), even?.fps);
  else if (one) received.end(one, now());
  if (sound) heard.add(sound);
  else if (sound === null) heard.end(now());
  Object.assign(news, message);
});
function stop() {
  stopping = true;
}
for (const event of ['disconnect', 'SIGINT', 'SIGTERM']) process.on(event, stop);
/** To the supervisor. If it is gone by now, that is heard soon enough. */
function tell(message) {
  if (process.connected) process.send(message, () => {});
}

const drivers = withTimeouts(await findDrivers(console.log, [OURS, process.argv[3]]));
let light = null;                        // the driver's string
let isStarting = true;                   // its first lights are not ready yet
let begun = 0;                           // how often the lights were told to show our pictures from then on
let isOn = null;                         // whether the lights are switched on; null for new ones, nobody has told them yet
let raw = false;                         // it gets its frames as they are, for measuring the LEDs themselves
let held = false;
let blinkUntil = 0;
let most = USUAL_RATE;                   // frames a second somebody wants
let even = null;
let lateBefore = 0;                      // frames left out at an earlier pace
let painted = 0;                         // frames so far
const dimmer = createDimmer();
let isFaint = false;                     // the lights have got that colour

// ------------------------------------------------------------ the show
const nameOf = show => (show.id === null ? 'lights off' : show.id);
/** Somebody who writes an effect wants to know: the page shows it. */
function tellMistake(error, { code }) {
  if (!code) return;
  const { message, file, line } = { message: error.message, ...error.problem };
  tell({ mistake: { id: code.id, version: code.version, problem: { message: message.split('\n')[0], file, line } } });
}
let complained = -Infinity;
const mixer = openMixer({
  string, clock: now, heard, isCovered: () => live.covers(now()) || received.covers(now()),
  events: {
    began(show, anew) {
      even?.begin(nameOf(show));
      if (anew) console.log('reloaded', nameOf(show));
      else console.log(show.id === null ? 'lights off' : 'playing ' + show.id);
    },
    refused(error, show) {
      console.log('cannot play', nameOf(show) + ':', error.message);
      tellMistake(error, show);
    },
    mistake(error, show) {
      if (now() - complained <= COMPLAIN_S) return;
      complained = now();
      console.log('error in', nameOf(show) + ':', error.message);
      tellMistake(error, show);
    },
    ended(error, show) {
      console.log(nameOf(show), 'has stopped:', error.message);
      // If the process did not even start, the effect cannot help it.
      if (error.problem.reason !== 'untried') tell({ stuck: { id: show.code.id, version: show.code.version } });
    },
  },
});

// ------------------------------------------------------------ what it is told
async function openLight(told) {
  const { config, release } = told;
  const driver = drivers.find(d => d.id === config.driver);
  const next = config.isAside ? null : await driver?.open(config);
  if (release && !held) await giveBack();
  light?.close();
  isOn = null;
  isFaint = false;
  // The supervisor says why: it is not known here, or the string is not to be played for now (supervisor/overlaps.js).
  light = next ?? null;
  if (!light) return;
  raw = !!config.raw;
  applyGivenNow(told, { session: its => light.adopt?.(its) });
  keepPace();
  countAnew();
}
const countAnew = () => even.begin(nameOf(mixer.onNow() ?? { id: null }));
/** Frames a second: as many as wanted, if the lights take them. A pattern that measures the tree is made for
 * all of them. */
function fpsNow() {
  const isPattern = raw || isMeasuring(mixer.onNow()?.id);
  return isPattern ? light.fps : Math.min(light.fps, most);
}
/** Follows it. Some lights only say with their login how many they take. */
function keepPace() {
  const fps = fpsNow();
  if (even?.fps === fps) return;
  lateBefore += even?.late() ?? 0;
  even = frameTiming(fps, line => console.log(line));
  countAnew();
  mixer.setPace(fps);
}
function adopt(session) {
  if (!light) return;
  light.adopt?.(session);
  keepPace();
}
function standOn(layout) {
  try {
    useLayout(layout);
  } catch (e) {
    console.log('this layout cannot be used:', e.message);
    useLayout(null);
  }
}
/** Tells them once more to be as they should be: on and ready for pictures, or off. */
async function tellAgain() {
  if (isOn) await light.start();
  else if (isOn === false) await light.switchOff();
  mixer.catchUp();
}
async function hold(on) {
  const isBack = held && !on;
  if (isBack) await tellAgain();
  held = on;
  even?.pause();                         // null as long as no lights could be opened
  // Somebody else may be waiting for these lights.
  if (held) report();
  if (isBack && isOn) noteBegun();
}
async function hear() {
  const told = news;
  const { config, layout, show, light: brightness, fps, start, hold: isToHold = null, edited = false, blink } = told;
  const isLayoutNew = Object.hasOwn(told, 'layout');         // null is the ready-made tree
  news = {};
  if (brightness) dimmer.set(brightness.level, brightness.over_s, now());
  if (fps) most = fps;
  if (isLayoutNew) standOn(layout);
  if (config) await openLight(told);
  else applyGivenNow(told, { session: adopt });
  const anew = edited || isLayoutNew;
  const next = show ?? (anew && mixer.newest());
  // It may take a moment to get ready. What is on goes on meanwhile.
  if (next) mixer.show(next, { anew });
  if (isToHold !== null) await hold(isToHold);
  if (start) await tellAgain();
  if (blink) blinkUntil = now() + BLINK_S;
}

// ------------------------------------------------- the lights without our pictures
/** Whether something else than the show is seen: pictures of a page or a program, or the blinking. */
const isCovered = () => live.on || received.on || now() <= blinkUntil;
/** Whether nothing is to be seen on them, and will be. */
const isDark = () => mixer.isDark() && !isCovered();
/** Whether the tree is dark, or will be as soon as the first show it was told is ready. */
const isToBeDark = () => (mixer.onNow() ?? mixer.newest())?.id === null && !isCovered();
/** Off means off: with black pictures the lights would shine by themselves as soon as nobody sends any. True if they
 * are switched off, false if they cannot be. */
async function switchOff() {
  if (!light.switchOff) return false;
  if (isOn !== false) {
    const isDone = light.switchOff();
    // Told before it is done: until then lights that are dark would look like ones that have lost the picture.
    noteSwitched(false);
    even.pause();
    await isDone;
  }
  return true;
}
async function makeFaint() {
  if (isFaint) return;
  isFaint = true;
  await light.setOwnColour?.(FAINT);
}
async function switchOn() {
  if (isOn) return;
  await makeFaint();
  await light.start();
  mixer.catchUp();
  noteSwitched(true);
}
/** The supervisor asks them soon whether they show our pictures: what tells them to may get lost on the way. */
function noteBegun() {
  begun++;
  report();
}
/** The supervisor hears of it at once: what the lights answer means something else from now on. */
function noteSwitched(on) {
  if (on) begun++;
  isOn = on;
  isStarting = false;
  report();
}
/** Lets the lights go: at the end, and when they are taken off the tree. They are off if they were off. */
async function giveBack() {
  if (!light) return;
  // Also in the middle of the fade into the dark: whoever has switched them off wants them off.
  // What is there for a moment is over then, and what it covers counts.
  const show = mixer.onNow(), isDarkSoon = (show?.covers ?? show)?.id === null && !isCovered();
  if ((isOn === false || isDarkSoon) && await switchOff()) return;
  await light.stop();
}

// ------------------------------------------------------------ the frames
/** As many LEDs as the string has: the rest of the picture is left out, missing LEDs stay dark. */
function frameOf(pixels, show) {
  const frame = new Uint8Array(light.leds * 3);
  for (let i = 0; i < Math.min(light.leds, pixels.length); i++) {
    for (let c = 0; c < 3; c++) frame[3 * i + c] = Math.min(255, Math.max(0, Math.round(pixels[i][c])));
  }
  // Whoever measures the LEDs or the tree needs them as bright as they are told.
  if (raw) return frame;
  const dimmed = isMeasuring(show.id) ? frame : dimmer.dim(frame, now());
  return light.correct ? light.correct(dimmed, dimmed !== frame) : dimmed;
}
/** All LEDs on and off again. Null if it is over. */
function blinkingFrame() {
  const left_s = blinkUntil - now();
  if (left_s <= 0) return null;
  const on = Math.floor(left_s * 2 * BLINKS_PER_S) % 2 === 0;
  return new Uint8Array(light.leds * 3).fill(on ? BLINK_BRIGHTNESS : 0);
}
function nextFrame(show) {
  const due = mixer.dueAt();
  const pixels = live.covers(due) || received.covers(due) ? [] : mixer.picture();
  return frameOf(received.over(live.over(pixels, due, even.fps), due), show);
}

let paintedAt = 0;
/** Sends a frame; so many before it were left out because they would have been late. */
function paint(frame, leftOut) {
  paintedAt = now();
  light.paint(frame);
  painted++;
  even.frame(paintedAt, leftOut);
}
/** Makes the next frame and sends it when it is due. */
async function play(show, dark) {
  // To a microphone it is made as late as can be: what is heard until then is in it.
  if (heard.shareAt(now()) > 0) await until(mixer.dueAt());
  const frame = blinkingFrame() ?? nextFrame(show);
  // In the dark there is no hurry, only a reminder that the lights are ours.
  if (dark) await sleep(1000 / even.fps);
  else await until(mixer.dueAt());
  const leftOut = mixer.advance();
  if (dark && now() - paintedAt <= REMIND_S) return;
  paint(frame, dark ? 0 : leftOut);
}
let freeAt = 0;
/** Pictures of another program cover the show: each is sent as soon as it comes and the lights can take it. */
async function playReceived(show) {
  const lasts = 1 / even.fps;
  await received.next(AGAIN_MS);
  await until(Math.max(freeAt, paintedAt + lasts - UNEVEN_S));
  const t = now();
  // On average no more than they can take. But one that was late does not make all that follow late.
  freeAt = Math.max(freeAt, t - UNEVEN_S) + lasts;
  if (received.covers(t)) paint(frameOf(received.over([], t), show), 0);
  mixer.catchUp();
}

// ------------------------------------------------------------ and on it goes
let reported = { painted: 0, at: now() };
/** Once a second to the supervisor; it also shows that this player is alive. */
function report() {
  const t = now();
  const playing = isOn && mixer.newest() && !held;
  const fps = playing ? Math.round((painted - reported.painted) / (t - reported.at)) : 0;
  const late = lateBefore + (even?.late() ?? 0), points = light ? pointsOf(string) : 0;
  tell({ fps, late, points, starting: isStarting, on: isOn === true, off: isOn === false, begun, held });
  reported = { painted, at: t };
}
function noteEdit() {
  news.edited = true;
}
onEdit(noteEdit, (...what) => console.log(...what));
setInterval(report, 1000);
tell({ ready: true });

while (!stopping) {
  if (Object.keys(news).length) await hear();
  const canPlay = light && !held;
  if (canPlay) {
    mixer.putOnWhatIsReady();
    keepPace();
    if (!isToBeDark()) await makeFaint();
  }
  const show = mixer.onNow(), dark = canPlay && show && isDark();
  if (!canPlay || !show || (dark && await switchOff())) {
    await sleep(IDLE_MS);
    continue;
  }
  await switchOn();
  await (received.covers(now()) && !blinkingFrame() ? playReceived : play)(show, dark);
}
if (!(news.hold ?? held)) await giveBack();
light?.close();
process.exit(0);
