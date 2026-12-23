/* A separate microphone device listens, and the server draws (server/music-mode.js):
 * the tree follows the music with no page open. Here it is switched on, and one sees
 * whether anything comes.
 */
import { PROJECT } from '../../ui/addresses.js';
import { el, toggle } from '../../ui/dom.js';
import { current } from '../../ui/i18n.js';
import { refill } from '../../ui/refill.js';
import { openDeviceMeters } from './device-meters.js';
import { followedOf } from './device-sound.js';
import { effectChoice, microphoneChoice, sensitivitySlider } from './controls.js';

const SOON_MS = 300; // the slider is dragged: only where it comes to rest is sent

const TROUBLE = { 'port taken': 'music.device_port', flood: 'music.device_flood' };
/** Why the tree does not show it, although the device is there. */
const WHY = {
  lights: 'music.device_lights',
  measuring: 'music.device_measuring',
  page: 'music.device_page',
  code: 'music.device_code',
  program: 'music.device_program',
};

/** Whether the one that was chosen says nothing just now. */
const isMissing = ({ device, devices }) => device !== null && !devices.some(({ id, speaks }) => id === device && speaks);
/** What is to be said about it, the most important thing: the key of a text. */
function sayingOf(state) {
  const { on, trouble, from, hears, shown, why, ended } = state;
  if (trouble) return TROUBLE[trouble] ?? 'music.device_failed';
  if (!on) return ended === 'chosen' ? 'music.device_chosen' : 'music.device_off';
  if (isMissing(state)) return 'music.device_missing';
  if (!from) return 'music.device_nothing';
  if (why) return WHY[why];
  if (!shown) return 'music.device_soon';
  return hears ? 'music.device_shown' : 'music.device_quiet';
}

/** Draws itself into the box; returns what ends it. */
export function openDevice(box, { connection, page, t }) {
  const guide = `${PROJECT}/blob/main/docs/music${current() === 'hu' ? '.hu' : ''}.md`;
  let drawn = '';
  let isUnsaved = false;
  let saving = 0;
  let dragged = null; // the sensitivity that is not sent yet
  const musicDevice = () => page.state()?.music_device;

  async function set(changes) {
    isUnsaved = false;
    try {
      await connection.saveMusic(changes);
    } catch (e) {
      isUnsaved = true;
    }
    draw();
  }
  function setSensitivity(sensitivity) {
    dragged = sensitivity;
    clearTimeout(saving);
    saving = setTimeout(async () => {
      await set({ sensitivity });
      if (dragged === sensitivity) dragged = null;
    }, SOON_MS);
  }
  /** What a device is called: a Voice PE as in Home Assistant, as far as it says its name. */
  function nameOf({ name, ours, address }) {
    if (name) return t('music.device_voice', { name });
    return t(ours ? 'music.device_voice_at' : 'music.device_wled_at', { address });
  }
  /** One that was heard once, by what is left of it: its name or its address. */
  function nameOfId(id, devices) {
    const known = devices.find(one => one.id === id);
    if (known) return nameOf(known);
    return id.includes('.') ? id : t('music.device_voice', { name: id });
  }
  /** The devices that were heard lately, as soon as there is one, and the chosen one in any case. */
  function whichOne({ device, devices }) {
    if (!devices.length && device === null) return [];
    const others = device === null || devices.some(({ id }) => id === device) ? [] : [{ id: device, speaks: false }];
    const choices = [...devices, ...others].map(({ id, speaks }) => {
      const name = nameOfId(id, devices);
      return { id, text: speaks ? name : t('music.device_silent', { device: name }) };
    });
    const any = { id: '', text: t('music.device_any') };
    return [
      microphoneChoice(t('music.device_which'), [any, ...choices], device ?? '', id => set({ device: id || null })),
      el('p', { className: 'note' }, t('music.device_which_note')),
    ];
  }
  // Made once: they move many times a second.
  const meters = openDeviceMeters({
    connection,
    t,
    nameOf,
    isFollowed: device => followedOf([device], musicDevice()) !== undefined,
    sensitivity: () => dragged ?? musicDevice()?.sensitivity ?? 0,
  });
  function draw() {
    const state = musicDevice();
    if (!state) return;
    const { on, from, effect, sensitivity, device, devices } = state;
    const saying = sayingOf(state);
    // The state comes every few seconds: nobody is disturbed while dragging the slider.
    const key = JSON.stringify([on, from, effect, saying, device, devices, isUnsaved]);
    if (key === drawn) return;
    drawn = key;
    // One that is gone may have had the same address.
    const speaking = devices.find(({ address, speaks }) => speaks && address === from) ?? { address: from };
    const about = isMissing(state) ? nameOfId(device, devices) : nameOf(speaking);
    const says = el('p', { className: 'music-note', role: 'status' }, t(saying, { device: about }));
    const link = el('a', { href: guide, target: '_blank', rel: 'noopener' }, t('music.device_guide'));
    refill(box, () => [
      el('p', { className: 'lead' }, t('music.device_what')),
      toggle(t('music.device_follow'), on, next => set({ on: next })),
      isUnsaved ? el('p', { className: 'line' }, t('ui.not_saved')) : null,
      says,
      meters.element,
      el('p', { className: 'note' }, t('music.meter_note')),
      ...whichOne(state),
      el('p', {}, link),
      ...effectChoice(t, effect, id => set({ effect: id })),
      ...sensitivitySlider(t, sensitivity, setSensitivity),
      el('p', { className: 'note music-private' }, t('music.device_private')),
    ]);
  }
  draw();
  const unlisten = page.listen(draw);
  return () => {
    meters.close();
    clearTimeout(saving);
    unlisten();
  };
}
