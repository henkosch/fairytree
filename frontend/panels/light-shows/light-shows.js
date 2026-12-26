/* The light shows of the home, each with the picture of the whole show, in which one can go to any place (seek-bar.js);
 * whether this device plays their music (receiver.js), and all devices that do (devices.js).
 *
 *   whole-pictures.js   gets the pictures of the whole shows
 *   moving.js           what happens while somebody moves through one
 */
import { USUAL_RATE } from '../../../shared/frame-rate.js';
import { PROJECT } from '../../ui/addresses.js';
import { addStyles, button, el, iconButton, nameInput } from '../../ui/dom.js';
import { current } from '../../ui/i18n.js';
import { spoken } from '../../ui/names.js';
import { keyed, rebuild } from '../../ui/rebuild.js';
import { openDevices } from './devices.js';
import { CHANGED, openMoving } from './moving.js';
import { receiverHere } from './receiver.js';
import { clockOf, openSeekBar } from './seek-bar.js';
import { openWholePictures } from './whole-pictures.js';

export const title = 'light_shows.title';
export const oneTree = true;

const PHASES = { making: 'light_shows.making', loading: 'light_shows.getting_song', playing: 'light_shows.playing', paused: 'light_shows.paused' };
const REFUSED = { measuring: 'light_shows.measuring_tree', 'no ffmpeg': 'light_shows.no_ffmpeg' };
const SETTLES_MS = 600;
const MOVES_MS = 100;                    // so often the line on a playing show goes on

export function open(box, { connection, page, t }) {
  const styles = addStyles(new URL('./light-shows.css', import.meta.url).href);
  const receiver = receiverHere();
  const { lightShows } = connection;
  const note = (key, values) => el('p', { className: 'note' }, t(key, values));
  let isOpen = true;
  let shows = null;                      // null until they are there
  let isMissing = false;
  let trouble = null;                    // [key, values] of what went wrong with the light show
  let drawn = '';

  async function look() {
    try {
      shows = await lightShows.list();
      isMissing = false;
    } catch (e) {
      isMissing = true;
    }
    draw();
    if (shows) pictures.load(shows);
  }

  const bars = new Map();                // by the id of the show: { seconds, bar }
  function barOf({ id, name, seconds }) {
    if (bars.get(id)?.seconds !== seconds) {
      const bar = openSeekBar({ name: t('light_shows.position', { name: spoken(name) }), seconds, ...movesThrough(id) });
      keyed(`seek-${id}`, bar.range);
      bars.set(id, { seconds, bar });
      const picture = pictures.addressOf(id);
      if (picture) bar.setPicture(picture);
    }
    return bars.get(id).bar;
  }
  const pictures = openWholePictures({ strip: lightShows.strip, barOf, drawing: t('light_shows.drawing') });

  // ------------------------------------------------------------------- the shows
  /** The one on this tree: what the server says at once, or else what it said last of the tree. */
  function onTree() {
    const { home: { show }, isTold } = receiver.now, state = page.state();
    if (!isTold) return state?.light_show ?? null;
    // With a single tree nobody says which.
    return show && (!state?.tree || show.trees.includes(state.tree)) ? show : null;
  }
  let before = null;                     // { id, phase } of the one that was on
  /** The line goes along, back to the beginning when a show is over. */
  function moveLines() {
    const now = onTree(), at_s = receiver.position_s();
    if (now && at_s !== null) bars.get(now.id)?.bar.show(at_s);
    if (before && before.id !== now?.id) bars.get(before.id)?.bar.show(0);
    // It was read anew, and may be another one than before.
    if (now?.phase === 'playing' && before?.id === now.id && before.phase !== 'playing' && before.phase !== 'paused') look();
    before = now && { id: now.id, phase: now.phase };
  }
  /** For a seek bar: what happens while somebody moves the line in it. */
  function movesThrough(id) {
    const itself = () => (onTree()?.id === id ? onTree() : null);
    return openMoving({
      itself,
      async still(at_s, how) {
        // It must not get there before the show was told to play.
        if (starting.id === id && !itself()?.gets_song) await starting.isDone;
        await lightShows.still(id, at_s, how);
      },
      playOn: isPlaying => play({ id }, (show, at_s) => lightShows.jump(show, at_s, { isPlaying })),
      every_ms: () => 1000 / (page.state()?.fps ?? USUAL_RATE),
      ended(why) {
        trouble = null;
        if (why) sayWhyNot(why);
      },
      draw: () => draw(true),
    });
  }
  /** Why it was refused. Without an answer the state says how it goes on; and somebody else may have chosen something. */
  function sayWhyNot({ refused, reason, answer }) {
    if (!refused || reason === CHANGED) return;
    if (reason === 'flashing') trouble = ['light_shows.flashes', { at: clockOf(answer.at_s) }];
    else trouble = [REFUSED[reason] ?? 'light_shows.failed'];
    if (reason === 'mistake') look();
    draw(true);
  }
  async function pause() {
    await lightShows.pause().catch(() => {});
    draw(true);
  }
  /** The one that was told to play last: a picture of it must not get there before that. */
  let starting = { id: null, isDone: null };
  async function play({ id }, ask = lightShows.play) {
    trouble = null;
    draw(true);
    starting = { id, isDone: ask(id, bars.get(id).bar.at_s()).catch(sayWhyNot) };
    await starting.isDone;
    draw(true);
  }
  async function stop() {
    await lightShows.stop().catch(() => {});
    draw(true);
  }
  function mainButton({ id, name }, phase) {
    const title_ = { name: spoken(name) }, isPlaying = phase === 'playing';
    const isBusy = phase === 'making' || phase === 'loading';
    const control = isPlaying
      ? iconButton('pause', t('light_shows.pause_it', title_), pause)
      : iconButton('play', t('light_shows.play_it', title_), () => !isBusy && play({ id }));
    // A disabled one would lose the focus of whoever has just pressed it.
    if (isBusy) control.setAttribute('aria-disabled', true);
    return keyed(`play-${id}`, control);
  }
  /** Whoever has pressed Play on a show that stands wants to know why it still does. */
  const wordOf = ({ phase, gets_song }) => (gets_song ? 'loading' : phase);
  function showRow(show) {
    const { id, name, music, mistake } = show, now = onTree(), isOn = now?.id === id;
    if (mistake) {
      return el(
        'li', { className: 'item light-show' },
        el('b', {}, spoken(name)), el('p', { className: 'wrong' }, t('light_shows.mistake', mistake)),
      );
    }
    const { strip, time } = barOf(show);
    const row = el(
      'li', { className: 'item light-show' },
      el('b', {}, spoken(name)), time,
      el('div', { className: 'track' }, mainButton(show, isOn ? wordOf(now) : null), strip),
      music ? null : el('span', { className: 'silent' }, t('light_shows.no_music')),
      isOn ? el('span', { role: 'status' }, t(PHASES[wordOf(now)])) : null,
      isOn ? keyed(`stop-${id}`, button(t('light_shows.stop'), stop, 'plain')) : null,
    );
    row.dataset.plays = isOn;
    return row;
  }
  function list() {
    const guide = `${PROJECT}/blob/main/docs/light-shows${current() === 'hu' ? '.hu' : ''}.md`;
    const how = el('p', {}, el('a', { href: guide, target: '_blank', rel: 'noopener' }, t('light_shows.how')));
    if (!shows) return [note(isMissing ? 'light_shows.not_loaded' : 'light_shows.loading')];
    if (!shows.length) return [note('light_shows.none'), how];
    const hasNobody = shows.some(({ music }) => music) && !receiver.now.home.listeners.length;
    return [
      el('ul', { className: 'rows light-shows' }, ...shows.map(showRow)),
      trouble ? el('p', { className: 'line', role: 'status' }, t(...trouble)) : null,
      hasNobody ? note('light_shows.nobody') : null,
      how,
    ];
  }

  // -------------------------------------------------------------- this device
  // Made once, so what is typed in it does not get lost.
  const nameField = keyed('name', nameInput(receiver.now.name));
  nameField.addEventListener('change', () => receiver.call(nameField.value.trim() || receiver.now.name));
  const name = el('label', { className: 'field' }, el('span', {}, t('light_shows.name')), nameField);
  function here({ isOn, isHeldBack, trouble: why }) {
    const change = () => (isOn ? receiver.stop() : receiver.start(connection));
    const text = t(isOn ? 'light_shows.switch_off' : 'light_shows.switch_on');
    const control = button(text, change, isOn ? 'plain' : 'plain main');
    const says = why || 'light_shows.waits';
    return [
      el('h3', {}, t('light_shows.here')),
      note('light_shows.here_what'),
      el('div', { className: 'row' }, keyed('here', control)),
      isOn && !isHeldBack ? el('p', { className: why ? 'line' : 'says', role: 'status' }, t(says)) : null,
      isOn && isHeldBack ? el('p', { className: 'line' }, t('light_shows.held_back'), ' ', button(t('light_shows.wake'), receiver.wake)) : null,
      isOn ? name : null,
    ];
  }

  // ----------------------------------------------------------------- all of it
  let dragging = null;                   // the pointer that moves something: nothing is drawn anew under somebody's finger
  let settling = 0;                      // nor before what was set has come back, or the slider would jump
  let isWaiting = false;                 // something is to be drawn afterwards
  function settle() {
    clearTimeout(settling);
    settling = setTimeout(() => {
      settling = 0;
      draw(isWaiting);
    }, SETTLES_MS);
  }
  const devices = openDevices({ connection, page, t, settle, draw: () => draw(true) });
  /** Where a show is only moves its line, many times a second while somebody moves through it: nothing is made anew. */
  const withoutPlace = (word, value) => (word === 'from_s' || word === 'starts_s' ? null : value);
  function draw(isChanged = false) {
    if (!isOpen) return;
    if (dragging !== null || settling) {
      isWaiting ||= isChanged;
      return;
    }
    isWaiting = false;
    const { now } = receiver;
    const key = JSON.stringify([now, onTree(), shows, isMissing], withoutPlace);
    if (!isChanged && key === drawn) return;
    drawn = key;
    rebuild(box, () => [
      el('p', { className: 'lead' }, t('light_shows.what')),
      ...list(),
      ...here(now),
      ...devices.parts(),
    ]);
  }
  /** Another finger may touch something else meanwhile. */
  function letGo({ pointerId }) {
    if (pointerId !== dragging) return;
    dragging = null;
    settle();
  }
  function press({ pointerId, target }) {
    if (target.closest('input[type=range], .strip')) dragging ??= pointerId;
  }
  box.addEventListener('pointerdown', press);
  for (const what of ['pointerup', 'pointercancel']) addEventListener(what, letGo);

  draw();
  look();
  const following = setInterval(moveLines, MOVES_MS);
  const ends = [receiver.watch(connection), receiver.listen(() => draw()), page.listen(() => draw()), styles.remove];
  return () => {
    isOpen = false;
    clearTimeout(settling);
    clearInterval(following);
    pictures.close();
    devices.close();
    box.removeEventListener('pointerdown', press);
    for (const what of ['pointerup', 'pointercancel']) removeEventListener(what, letGo);
    ends.forEach(end => end());
  };
}
