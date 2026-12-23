/* A separate microphone device listens, and the server draws (server/music-mode.js):
 * the tree follows the music with no page open. Here it is switched on, and one sees
 * whether anything comes.
 */
import { PROJECT } from '../../ui/addresses.js';
import { el, toggle } from '../../ui/dom.js';
import { current } from '../../ui/i18n.js';
import { refill } from '../../ui/refill.js';
import { effectChoice, sensitivitySlider } from './controls.js';

const SOON_MS = 300; // the slider is dragged: only where it comes to rest is sent

const TROUBLE = { 'port taken': 'music.device_port', flood: 'music.device_flood' };
/** Why the tree does not show it, although music is heard. */
const WHY = {
  lights: 'music.device_lights',
  measuring: 'music.device_measuring',
  page: 'music.device_page',
  code: 'music.device_code',
  program: 'music.device_program',
};

/** What is to be said about it, the most important thing: the key of a text. */
function sayingOf({ on, trouble, from, hears, shown, why, ended }) {
  if (!on) return ended === 'chosen' ? 'music.device_chosen' : 'music.device_off';
  if (trouble) return TROUBLE[trouble] ?? 'music.device_failed';
  if (!from) return 'music.device_nothing';
  if (why) return WHY[why];
  // Shown and silent: the song is over, or takes a breath.
  if (shown) return hears ? 'music.device_shown' : 'music.device_ending';
  return hears ? 'music.device_soon' : 'music.device_quiet';
}

/** Draws itself into the box; returns what ends it. */
export function openDevice(box, { connection, page, t }) {
  const guide = `${PROJECT}/blob/main/docs/music${current() === 'hu' ? '.hu' : ''}.md`;
  let drawn = '';
  let isUnsaved = false;
  let saving = 0;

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
    clearTimeout(saving);
    saving = setTimeout(() => set({ sensitivity }), SOON_MS);
  }
  function draw() {
    const device = page.state()?.music_device;
    if (!device) return;
    const { on, from, effect, sensitivity } = device;
    const saying = sayingOf(device);
    // The state comes every few seconds: nobody is disturbed while dragging the slider.
    const key = JSON.stringify([on, from, effect, saying, isUnsaved]);
    if (key === drawn) return;
    drawn = key;
    const says = el('p', { className: 'music-note', role: 'status' }, t(saying, { from }));
    const link = el('a', { href: guide, target: '_blank', rel: 'noopener' }, t('music.device_guide'));
    refill(box, () => [
      el('p', { className: 'lead' }, t('music.device_what')),
      toggle(t('music.device_follow'), on, next => set({ on: next })),
      isUnsaved ? el('p', { className: 'line' }, t('ui.not_saved')) : null,
      says,
      el('p', {}, link),
      ...effectChoice(t, effect, id => set({ effect: id })),
      ...sensitivitySlider(t, sensitivity, setSensitivity),
      el('p', { className: 'note music-private' }, t('music.device_private')),
    ]);
  }
  draw();
  const unlisten = page.listen(draw);
  return () => {
    clearTimeout(saving);
    unlisten();
  };
}
