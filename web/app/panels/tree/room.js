/* How light the room in the picture is, on this screen only; the lights stay as they are. */
import { el, slider } from '../../ui/dom.js';
import { t } from '../../ui/i18n.js';
import { memory } from '../../data/storage.js';

/** [setting of view.lightRoom, key of its name, least, most]; 1 is as designed. */
const SLIDERS = [
  ['walls', 'tree.walls', 0, 3],
  ['room', 'tree.around', 0, 20],
  ['fir', 'tree.solid', 0.05, 1],
];
const percent = share => t('lights.percent', { n: Math.round(100 * share) });

/** `hasFir`: whether there is anything but lights in the picture. */
export function roomFields({ view, hasFir }) {
  const light = { walls: 1, room: 1, fir: 1, ...memory.get('look') };
  function set(key, share) {
    light[key] = share;
    memory.set({ look: { ...light } });
    view.lightRoom(light);
  }
  const shown = SLIDERS.filter(([key]) => key !== 'fir' || hasFir);
  return el(
    'section',
    {},
    el('h3', {}, t('tree.room')),
    ...shown.map(([key, name, min, max]) =>
      slider(t(name), { min, max, step: 0.05 }, light[key], percent, share => set(key, share)),
    ),
  );
}
