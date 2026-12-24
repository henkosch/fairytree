/* A small button on the picture while the effect on it follows a microphone, or this page listens: tiny bars that jump
 * with what it hears, so one sees that it is not only the effect that moves. It leads to
 * the choice of the microphone. The bars are those of the music panel; they are
 * loaded when they are needed for the first time.
 */
import { byId } from '../ui/dom.js';
import { t } from '../ui/i18n.js';
import { loadSoundSign, placeOf } from '../panels/index.js';
import { isKnown } from './title.js';

export function openMicrophoneSign({ realTree, sound, navigation, side }) {
  const button = byId('microphone');
  const state = () => realTree.state;
  let sign = null; // { goToMicrophone, follow }, once it is there
  let loading = null;

  /** Whose microphone it is: 'here' this page's, 'device' that of a device in the home; '' if there is none. Other
   * light programs may play to music, too, but what they hear nobody knows. */
  function whose() {
    if (sound.microphone) return 'here';
    const canWatch = !!realTree.connection?.watchSound;
    return canWatch && isKnown(realTree) && state().microphone?.by === 'device' ? 'device' : '';
  }
  async function load() {
    const { openSoundSign, goToMicrophone } = await loadSoundSign();
    sign = { goToMicrophone, follow: openSoundSign(button, t) };
    draw();
  }
  function draw() {
    const who = whose();
    button.hidden = !who;
    if (who && !sign) loading ??= load().catch(() => (loading = null)); // without it the button leads there all the same
    if (who === 'here') sign?.follow({ watchSound: sound.microphone.watchSound });
    else sign?.follow(who ? { connection: realTree.connection, state } : null);
  }
  button.onclick = async () => {
    const who = whose();
    const place = placeOf('music');
    const isThere = side.tool?.id === 'music' && !!byId('toolBox').querySelector(`[data-who=${who}][aria-pressed=true]`);
    await navigation.go(place, { open: 'music', wish: isThere ? null : { microphone: who } });
    if (isThere) sign?.goToMicrophone(byId('toolBox'));
  };
  return { draw };
}
