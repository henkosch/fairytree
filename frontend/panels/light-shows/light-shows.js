/* The light shows of the home, whether this device plays their music (receiver.js), and all devices that do, with the
 * delay and the volume of each. Those can be measured with the microphone of this device (measuring.js); nobody has to.
 */
import { PROJECT } from '../../ui/addresses.js';
import { addStyles, button, el, nameInput, slider } from '../../ui/dom.js';
import { current } from '../../ui/i18n.js';
import { spoken } from '../../ui/names.js';
import { keyed, rebuild } from '../../ui/rebuild.js';
import { listeningOn } from '../music/listening.js';
import { whyNoMicrophone } from '../music/microphone.js';
import { measureThem } from './measuring.js';
import { receiverHere } from './receiver.js';

export const title = 'light_shows.title';
export const oneTree = true;

const PHASES = { making: 'light_shows.making', loading: 'light_shows.getting_song', playing: 'light_shows.playing' };
const REFUSED = { measuring: 'light_shows.measuring_tree', 'no ffmpeg': 'light_shows.no_ffmpeg' };
const NO_MICROPHONE = {
  refused: 'music.refused', none: 'music.no_microphone', busy: 'music.microphone_busy', slow: 'music.microphone_slow',
};
/** In milliseconds. Below nothing: the loudspeaker is in time, but the lights are late. */
const DELAYS = { min: -500, max: 2000, step: 5 };
const VOLUMES = { min: 0, max: 100, step: 1 };
const DRAG_MS = 150;                     // while a slider is dragged it is sent so often
const SETTLES_MS = 600;
const EACH_S = 4.5, BESIDES_S = 3;       // how long the beeping takes: for each device, and at both ends

const clockOf = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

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
  }

  // ------------------------------------------------------------------- the shows
  const onTree = () => page.state()?.light_show ?? null;
  async function play({ id }) {
    trouble = null;
    draw(true);
    try {
      await lightShows.play(id);
    } catch (e) {
      // Without an answer the state says how it goes on; and somebody else may have chosen something.
      if (!e.refused || e.reason === 'changed meanwhile') return;
      if (e.reason === 'flashing') trouble = ['light_shows.flashes', { at: clockOf(e.answer.at_s) }];
      else trouble = [REFUSED[e.reason] ?? 'light_shows.failed'];
      if (e.reason === 'mistake') look();
    } finally {
      draw(true);
    }
  }
  async function stop() {
    await lightShows.stop().catch(() => {});
    draw(true);
  }
  function showRow({ id, name, seconds, music, mistake }) {
    const now = onTree(), isOn = now?.id === id, title_ = spoken(name);
    const about = mistake ? '' : [clockOf(seconds), music ? '' : t('light_shows.no_music')].filter(Boolean).join(' · ');
    const playIt = button(t('light_shows.play'), () => play({ id }), 'plain main');
    playIt.setAttribute('aria-label', t('light_shows.play_it', { name: title_ }));
    const act = isOn ? button(t('light_shows.stop'), stop) : playIt;
    const row = el(
      'li', { className: 'item light-show' },
      el('b', {}, title_), el('span', {}, about),
      mistake ? el('p', { className: 'wrong' }, t('light_shows.mistake', mistake)) : null,
      isOn ? el('span', { role: 'status' }, t(PHASES[now.phase])) : null,
      mistake ? null : el('div', { className: 'row' }, keyed(`play-${id}`, act)),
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
  function draw(isChanged = false) {
    if (!isOpen) return;
    if (isDragging || settling) {
      isWaiting ||= isChanged;
      return;
    }
    isWaiting = false;
    const { now } = receiver;
    const key = JSON.stringify([now, onTree(), shows, isMissing]);
    if (!isChanged && key === drawn) return;
    drawn = key;
    rebuild(box, () => [
      el('p', { className: 'lead' }, t('light_shows.what')),
      ...list(),
      ...here(now),
      ...devices(now),
    ]);
  }
  function letGo() {
    if (!isDragging) return;
    isDragging = false;
    settle();
  }
  const press = ({ target }) => {
    isDragging = target.matches('input[type=range]');
  };
  box.addEventListener('pointerdown', press);
  for (const what of ['pointerup', 'pointercancel']) addEventListener(what, letGo);

  draw();
  look();
  const ends = [receiver.watch(connection), receiver.listen(() => draw()), page.listen(() => draw()), styles.remove];
  return () => {
    isOpen = false;
    clearTimeout(settling);
    measuring?.ending.abort();
    box.removeEventListener('pointerdown', press);
    for (const what of ['pointerup', 'pointercancel']) removeEventListener(what, letGo);
    ends.forEach(end => end());
  };
}
