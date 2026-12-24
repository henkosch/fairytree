/* The tiny meter on the button on the picture (shell/microphone-sign.js), and the way from
 * there to the choice of the microphone.
 */
import { whileSeen } from '../../ui/while-seen.js';
import { followedOf, soundOf } from './device-sound.js';
import { openMeter } from './meter.js';

/** Puts it into the button. Returns follow(source), which says what it shows from now on: { watchSound }, that of a guest
 * that follows the microphone of this page, or { connection, state } with the device that a tree follows; null for
 * nothing. `state()` is what the connection last said. */
export function openSoundSign(button, t) {
  let source = null;
  let isOver = () => {};
  function listen(meter) {
    const { watchSound, connection, state } = source;
    if (watchSound) return watchSound(meter.hear);
    meter.connect(false);
    return connection.watchSound(devices => {
      meter.connect(devices !== null);
      if (!devices) return;
      const { music_device: device } = state();
      const followed = device && followedOf(devices, device);
      if (followed) meter.hear(soundOf(followed, device.sensitivity));
    });
  }
  return next => {
    if (next?.watchSound === source?.watchSound && next?.connection === source?.connection) return;
    isOver();
    isOver = () => {};
    source = next;
    if (!next) return;
    // A new one: nothing is left of what another microphone heard.
    const meter = openMeter(t, { isTiny: true });
    button.querySelector('.meter')?.remove();
    button.append(meter.element);
    isOver = whileSeen(button, () => {
      const ends = [meter.play(), listen(meter)];
      return () => ends.forEach(end => end());
    });
  };
}

/** To the choice of the microphone in the open panel, or to its meter if there is nothing to choose. */
export function goToMicrophone(box) {
  const list = box.querySelector('[data-key=microphone]');
  (list?.closest('label') ?? box.querySelector('.meter'))?.scrollIntoView({ block: 'center' });
  list?.focus({ preventScroll: true });
}
