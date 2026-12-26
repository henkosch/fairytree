/* The light shows of the home, each with the picture of the whole show, in which one can go to any place (seek-bar.js);
 * whether this device plays their music (receiver.js), and all devices that do, with the delay and the volume of each.
 * Those can be measured with the microphone of this device (measuring.js); nobody has to.
 */
import { USUAL_RATE } from '../../../shared/frame-rate.js';
import { PROJECT } from '../../ui/addresses.js';
import { addStyles, button, el, iconButton, nameInput, slider } from '../../ui/dom.js';
import { current } from '../../ui/i18n.js';
import { spoken } from '../../ui/names.js';
import { keyed, rebuild } from '../../ui/rebuild.js';
import { listeningOn } from '../music/listening.js';
import { whyNoMicrophone } from '../music/microphone.js';
import { measureThem } from './measuring.js';
import { receiverHere } from './receiver.js';
import { openSampler } from './sampler.js';
import { clockOf, openSeekBar } from './seek-bar.js';

export const title = 'light_shows.title';
export const oneTree = true;

const PHASES = { making: 'light_shows.making', loading: 'light_shows.getting_song', playing: 'light_shows.playing', paused: 'light_shows.paused' };
/** Somebody has chosen something else: nobody is told, for that is seen. */
const CHANGED = 'changed meanwhile';
const REFUSED = { measuring: 'light_shows.measuring_tree', 'no ffmpeg': 'light_shows.no_ffmpeg' };
const NO_MICROPHONE = {
  refused: 'music.refused', none: 'music.no_microphone', busy: 'music.microphone_busy', slow: 'music.microphone_slow',
};
/** In milliseconds. Below nothing: the loudspeaker is in time, but the lights are late. */
const DELAYS = { min: -500, max: 2000, step: 5 };
const VOLUMES = { min: 0, max: 100, step: 1 };
const DRAG_MS = 150;                     // while a slider is dragged it is sent so often
const SETTLES_MS = 600;
const MOVES_MS = 100;                    // so often the line on a playing show goes on
const SOON_MS = 700, AGAIN_MS = 3000;    // before it says that a picture takes a while, and before it asks once more
const LOADS_MS = 120000;                 // the server goes on with it, so asking again is no loss
const HEARS_MS = 1500;                   // until the news of a jump is here, too
const SAME_S = 0.05;                     // a show stands at whole pictures
const EACH_S = 4.5, BESIDES_S = 3;       // how long the beeping takes: for each device, and at both ends

export function open(box, { connection, page, t }) {
  const styles = addStyles(new URL('./light-shows.css', import.meta.url).href);
  const receiver = receiverHere();
  const { lightShows } = connection;
  const note = (key, values) => el('p', { className: 'note' }, t(key, values));
  let isOpen = true;
  let shows = null;                      // null until they are there
  let isMissing = false;
  let trouble = null;                    // [key, values] of what went wrong with the light show
  let measuring = null;                  // while it listens: { ending }
  let result = [];                       // [key, values] of what the measuring has found
  let drawn = '';

  async function look() {
    try {
      shows = await lightShows.list();
      isMissing = false;
    } catch (e) {
      isMissing = true;
    }
    draw();
    if (shows) loadPictures();
  }

  // --------------------------------------------------- the pictures of whole shows
  const bars = new Map();                // by the id of the show: { seconds, bar, hear }
  const addresses = new Map();           // of their pictures
  let loading = null;                    // ends the request for one
  function barOf({ id, name, seconds }) {
    if (bars.get(id)?.seconds !== seconds) {
      const { hear, ...moves } = movesThrough(id);
      const bar = openSeekBar({ name: t('light_shows.position', { name: spoken(name) }), seconds, ...moves });
      keyed(`seek-${id}`, bar.range);
      bars.set(id, { seconds, bar, hear });
      if (addresses.has(id)) bar.setPicture(addresses.get(id));
    }
    return bars.get(id).bar;
  }
  async function loadPicture(show) {
    const bar = barOf(show), { id } = show;
    loading = new AbortController();
    const { signal } = loading, tooLong = setTimeout(() => loading.abort(), LOADS_MS);
    const saying = setTimeout(() => !addresses.has(id) && bar.say(t('light_shows.drawing')), SOON_MS);
    try {
      const file = await lightShows.strip(id, signal);
      if (!isOpen) return;
      if (addresses.has(id)) URL.revokeObjectURL(addresses.get(id));
      addresses.set(id, URL.createObjectURL(file));
      bar.setPicture(addresses.get(id));
    } catch (e) {
      if (!isOpen) return;
      if (e.refused) return bar.say('');
      await new Promise(done => setTimeout(done, AGAIN_MS));
      if (isOpen) return loadPicture(show);
    } finally {
      clearTimeout(tooLong);
      clearTimeout(saying);
    }
  }
  let round = 0;
  /** One after the other: the server makes only one at a time anyway. */
  async function loadPictures() {
    const mine = ++round;
    for (const show of shows.filter(({ mistake }) => !mistake)) {
      if (isOpen && mine === round) await loadPicture(show);
    }
  }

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
  function move() {
    const now = onTree(), at_s = receiver.position_s();
    if (now && at_s !== null) bars.get(now.id)?.bar.show(at_s);
    if (before && before.id !== now?.id) bars.get(before.id)?.bar.show(0);
    // It was read anew, and may be another one than before.
    if (now?.phase === 'playing' && before?.id === now.id && before.phase !== 'playing' && before.phase !== 'paused') look();
    before = now && { id: now.id, phase: now.phase };
  }
  /** Whoever moves the line sees each place on the lights at once, and the show stands still there. One that was playing
   * plays on from where the line is let go, and so does one that is just being made ready: that has no pictures yet.
   * If somebody chooses something else meanwhile, that counts: until the line is moved the next time nothing is sent.
   * For a seek bar: { pass, go }, and `hear()` is to be called whenever there is news. */
  function movesThrough(id) {
    const itself = () => (onTree()?.id === id ? onTree() : null);
    /** While somebody moves the line:
     *   isPlaying, isComing   how the show was before; the second one: it has no pictures yet
     *   playsOn               whether it plays when the line is let go
     *   isSeen, isLost        whether the news had it on this tree, and then not any more */
    let moving = null;
    let moves = 0;
    const sampler = openSampler({
      async send(at_s) {
        if (moving?.isLost) throw Object.assign(new Error(CHANGED), { refused: true, reason: CHANGED });
        // It must not get there before the show was told to play.
        if (starting.id === id && !itself()?.gets_song) await starting.isDone;
        // One that is on its way when somebody chooses something else puts the show back on the tree once more: only the
        // news says that somebody did, and a moment later nothing more comes.
        await lightShows.still(id, at_s);
      },
      every_ms: () => 1000 / (page.state()?.fps ?? USUAL_RATE),
    });
    function beginMoving() {
      const show = itself(), isPlaying = show?.phase === 'playing', isComing = ['making', 'loading'].includes(show?.phase);
      return { isPlaying, isComing, playsOn: isPlaying || isComing || !!show?.gets_song, isSeen: show !== null, isLost: false };
    }
    function hear() {
      if (!moving) return;
      if (itself()) moving.isSeen = true;
      else moving.isLost ||= moving.isSeen;
    }
    function pass(at_s) {
      moves++;
      moving ??= beginMoving();
      if (!moving.isComing) sampler.offer(at_s);
    }
    /** Resolves when the show is there: the line would jump back otherwise. */
    async function go(at_s) {
      const number = ++moves, mine = moving ??= beginMoving(), { isPlaying, playsOn } = mine;
      if (!playsOn) sampler.offer(at_s);
      const why = await sampler.finish();
      trouble = null;
      if (why) say(why);
      if (mine.isLost && moving === mine) moving = null;
      if (number !== moves) return;      // the line is moved once more
      if (!why?.refused && !mine.isLost) {
        if (playsOn) await play({ id }, isPlaying ? lightShows.jump : lightShows.play);
        await hears(() => itself()?.phase === (playsOn ? 'playing' : 'paused') && Math.abs(itself().from_s - at_s) < SAME_S);
      }
      if (number !== moves) return;
      moving = null;
      draw(true);
    }
    return { pass, go, hear };
  }
  /** Waits for the news, but not for long: somebody else may have chosen something. */
  async function hears(isTrue) {
    const until = performance.now() + HEARS_MS;
    while (isOpen && !isTrue() && performance.now() < until) await new Promise(done => setTimeout(done, MOVES_MS));
  }
  /** Why it was refused. Without an answer the state says how it goes on; and somebody else may have chosen something. */
  function say({ refused, reason, answer }) {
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
    starting = { id, isDone: ask(id, bars.get(id).bar.at_s()).catch(say) };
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

  // ------------------------------------------------------------- all devices
  const waiting = new Map();             // id -> what is to be set, while a slider is dragged
  let timer = 0;
  let isDragging = false;                // nothing is drawn anew under somebody's finger
  let settling = 0;                      // nor before what was set has come back, or the slider would jump
  let isWaiting = false;                 // something is to be drawn afterwards
  function send() {
    timer = 0;
    const changes = [...waiting].map(([id, change]) => ({ id, ...change }));
    waiting.clear();
    const { id: own } = receiver.now;
    const others = changes.filter(({ id }) => id !== own);
    for (const { id, ...change } of changes) if (id === own) receiver.set(change);
    if (others.length) lightShows.set(others).catch(() => {});
  }
  function settle() {
    clearTimeout(settling);
    settling = setTimeout(() => {
      settling = 0;
      draw(isWaiting);
    }, SETTLES_MS);
  }
  function set(id, change) {
    waiting.set(id, { ...waiting.get(id), ...change });
    timer ||= setTimeout(send, DRAG_MS);
    settle();
  }
  function listenerRow({ id, name: its, delay_s, volume }) {
    const title_ = id === receiver.now.id ? t('light_shows.this_one', { name: its }) : its;
    const late = slider(
      t('light_shows.delay'), DELAYS, Math.round(1000 * delay_s), ms => t('light_shows.delay_ms', { ms }),
      ms => set(id, { delay_s: ms / 1000 }),
    );
    const loud = slider(
      t('light_shows.volume'), VOLUMES, Math.round(100 * volume), percent => t('light_shows.volume_percent', { percent }),
      percent => set(id, { volume: percent / 100 }),
    );
    for (const [what, control] of Object.entries({ late, loud })) keyed(`${what}-${id}`, control.querySelector('input'));
    const row = el('li', { className: 'item listener' }, el('b', {}, title_), late, loud);
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', title_);
    return row;
  }
  function devices({ home: { listeners } }) {
    if (!listeners.length) return [];
    return [
      el('h3', {}, t('light_shows.devices')),
      note('light_shows.devices_what'),
      el('ul', { className: 'rows light-shows listeners' }, ...listeners.map(listenerRow)),
      ...measuringPart(listeners),
    ];
  }

  // --------------------------------------------------------------- measuring
  async function measure(listeners) {
    const names = ids => listeners.filter(({ id }) => ids.includes(id)).map(one => one.name).join(', ');
    const ending = new AbortController();
    measuring = { ending, seconds: Math.round(BESIDES_S + EACH_S * listeners.length) };
    result = [];
    draw(true);
    try {
      for (let i = 0; i < 5 && isOpen; i++) await receiver.askTheTime();
      const { found, unheard } = await measureThem({
        own: receiver.now.id,
        microphone: listeningOn(page).now.microphone,
        letThemBeep: lightShows.measure,
        ahead_s: receiver.ahead_s,
        signal: ending.signal,
      });
      if (found.length) await lightShows.set(found);
      if (found.length) result.push(['light_shows.measured', { names: names(found.map(({ id }) => id)) }]);
      if (unheard.length) result.push(['light_shows.unheard', { names: names(unheard) }]);
    } catch (e) {
      result = [[NO_MICROPHONE[e.why] ?? 'light_shows.failed']];
    }
    measuring = null;
    draw(true);
  }
  function measuringPart(listeners) {
    const why = whyNoMicrophone();
    if (why) return [note(why === 'insecure' ? 'light_shows.insecure' : 'light_shows.old_browser')];
    if (measuring) return [el('p', { className: 'says', role: 'status' }, t('light_shows.measuring', { seconds: measuring.seconds }))];
    const start = keyed('measure', button(t('light_shows.measure'), () => measure(listeners)));
    start.disabled = listeners.length < 2 || !!receiver.now.home.show;
    return [
      el('div', { className: 'row' }, start),
      ...result.map(([key, values]) => el('p', { className: key === 'light_shows.measured' ? 'says' : 'line', role: 'status' }, t(key, values))),
      note('light_shows.measure_what'),
      listeners.length < 2 ? note('light_shows.measure_two') : null,
    ];
  }

  // ----------------------------------------------------------------- all of it
  /** Where a show is only moves its line, many times a second while somebody moves through it: nothing is made anew. */
  const withoutPlace = (word, value) => (word === 'from_s' || word === 'starts_s' ? null : value);
  function draw(isChanged = false) {
    if (!isOpen) return;
    if (isDragging || settling) {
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
      ...devices(now),
    ]);
  }
  function hearNews() {
    for (const { hear } of bars.values()) hear();
    draw();
  }
  function letGo() {
    if (!isDragging) return;
    isDragging = false;
    settle();
  }
  const press = ({ target }) => {
    isDragging = !!target.closest('input[type=range], .strip');
  };
  box.addEventListener('pointerdown', press);
  for (const what of ['pointerup', 'pointercancel']) addEventListener(what, letGo);

  draw();
  look();
  const moving = setInterval(move, MOVES_MS);
  const ends = [receiver.watch(connection), receiver.listen(hearNews), page.listen(hearNews), styles.remove];
  return () => {
    isOpen = false;
    clearTimeout(settling);
    clearInterval(moving);
    loading?.abort();
    for (const address of addresses.values()) URL.revokeObjectURL(address);
    measuring?.ending.abort();
    box.removeEventListener('pointerdown', press);
    for (const what of ['pointerup', 'pointercancel']) removeEventListener(what, letGo);
    ends.forEach(end => end());
  };
}
