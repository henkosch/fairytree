/* The devices that play the music of the light shows, each with its delay and its volume. They can be set by hand, or
 * measured with the microphone of this device (measuring.js); nobody has to.
 */
import { openSampler } from '../../data/sampler.js';
import { button, el, slider } from '../../ui/dom.js';
import { keyed } from '../../ui/rebuild.js';
import { listeningOn } from '../music/listening.js';
import { whyNoMicrophone } from '../music/microphone.js';
import { measureThem } from './measuring.js';
import { receiverHere } from './receiver.js';

const NO_MICROPHONE = {
  refused: 'music.refused', none: 'music.no_microphone', busy: 'music.microphone_busy', slow: 'music.microphone_slow',
};
/** In milliseconds. Below nothing: the loudspeaker is in time, but the lights are late. */
const DELAYS = { min: -500, max: 2000, step: 5 };
const VOLUMES = { min: 0, max: 100, step: 1 };
const DRAG_MS = 150;                     // while a slider is dragged it is sent so often
const QUESTIONS = 5;                     // what time it is there: the quickest answer counts
const EACH_S = 4.5, BESIDES_S = 3;       // how long the beeping takes: for each device, and at both ends

/** `connection`, `page` and `t` are those of the panel. `settle()` is called whenever somebody sets something, and
 * draw() when something else is to be seen. Returns { parts(), close() }: what is to be seen now. */
export function openDevices({ connection: { lightShows }, page, t, settle, draw }) {
  const receiver = receiverHere();
  const note = key => el('p', { className: 'note' }, t(key));

  // ------------------------------------------------------------- setting them
  let waiting = new Map();               // id -> what is to be set and was not sent yet, while a slider is dragged
  const sampler = openSampler({
    every_ms: () => DRAG_MS,
    async send(changes) {
      waiting = new Map();
      const { id: own } = receiver.now;
      if (changes.has(own)) receiver.set(changes.get(own));
      const others = [...changes].filter(([id]) => id !== own).map(([id, change]) => ({ id, ...change }));
      if (others.length) await lightShows.set(others).catch(() => {});
    },
  });
  function set(id, change) {
    waiting = new Map(waiting).set(id, { ...waiting.get(id), ...change });
    sampler.offer(waiting);
    settle();
  }
  function listenerRow({ id, name, delay_s, volume }) {
    const title = id === receiver.now.id ? t('light_shows.this_one', { name }) : name;
    const late = slider(
      t('light_shows.delay'), DELAYS, Math.round(1000 * delay_s), ms => t('light_shows.delay_ms', { ms }),
      ms => set(id, { delay_s: ms / 1000 }),
    );
    const loud = slider(
      t('light_shows.volume'), VOLUMES, Math.round(100 * volume), percent => t('light_shows.volume_percent', { percent }),
      percent => set(id, { volume: percent / 100 }),
    );
    for (const [what, control] of Object.entries({ late, loud })) keyed(`${what}-${id}`, control.querySelector('input'));
    const row = el('li', { className: 'item listener' }, el('b', {}, title), late, loud);
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', title);
    return row;
  }

  // ----------------------------------------------------------- measuring them
  let measuring = null;                  // while it listens: { ending, seconds }
  let result = [];                       // [key, values] of what the measuring has found
  async function measure(listeners) {
    const names = ids => listeners.filter(({ id }) => ids.includes(id)).map(one => one.name).join(', ');
    const ending = new AbortController();
    measuring = { ending, seconds: Math.round(BESIDES_S + EACH_S * listeners.length) };
    result = [];
    draw();
    try {
      const { found, unheard } = await measureThem({
        own: receiver.now.id,
        microphone: listeningOn(page).now.microphone,
        letThemBeep,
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
    draw();
  }
  /** This device only listens, so it may not be one of those that hear all the time what time it is on the server. */
  async function letThemBeep() {
    for (let i = 0; i < QUESTIONS; i++) await receiver.askTheTime();
    return lightShows.measure();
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

  return {
    parts() {
      const { listeners } = receiver.now.home;
      if (!listeners.length) return [];
      return [
        el('h3', {}, t('light_shows.devices')),
        note('light_shows.devices_what'),
        el('ul', { className: 'rows light-shows listeners' }, ...listeners.map(listenerRow)),
        ...measuringPart(listeners),
      ];
    },
    close() {
      measuring?.ending.abort();
    },
  };
}
