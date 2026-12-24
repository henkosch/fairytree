/* Following music was a mode of the tree once, over the show and with effects of its own. Now
 * they are effects like all others. An installation from before is carried over when its home
 * is opened, before anybody reads these files: if the mode was on, its effect is the show from
 * then on, as if somebody had chosen it, and the choice of the microphone is kept.
 */
import { log } from '../../shared/node/log.js';
import { readKept } from '../playback/brightness-flashing-frame-rate.js';
import { SOMEBODY } from '../playback/scheduler.js';
import { tryToKeep } from '../storage/store.js';

/** What the effects are called now, as far as that is another name. */
const NAMES = {
  embers: 'sparks', planes: 'sheets', equalizer: 'equalizer_music', bass_drop: 'bass_drop_music', disco: 'disco_music',
};
export const microphoneOf = ({ device = null, sensitivity = 0 }) => ({ device, sensitivity });

/** `lightsFile` is the file in which the mode was kept, and `turnsFile` the one that says whether a group takes turns. */
export function migrateOldMusic(store, { lightsFile, turnsFile }) {
  const { music, ...lights } = readKept(store, lightsFile);
  if (!music) return;
  const files = { [lightsFile]: { ...lights, microphone: microphoneOf(music) } };
  // In the dark nothing was to be seen of it, and it stays dark.
  const wasSeen = music.on === true && store.read('show')?.id !== null;
  if (wasSeen) {
    files.show = { id: NAMES[music.effect] ?? music.effect ?? 'ripples', params: {}, since: new Date().toISOString() };
    files[turnsFile] = { ...(files[turnsFile] ?? store.read(turnsFile)), rotate: false };
    // In the middle of a slot: until the next one the timetable leaves it alone.
    const timetable = store.read('timetable');
    if (timetable.begun) files.timetable = { ...timetable, hand: SOMEBODY };
  }
  tryToKeep(() => {
    store.writeAll(Object.entries(files).map(([name, value]) => store.asChange(name, value)));
    if (wasSeen) log('the tree followed music; its effect is the show now:', files.show.id);
  });
}
