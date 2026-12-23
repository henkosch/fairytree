/* Lights that follow music. First who listens: this device (here.js), or a microphone
 * device at the tree (device.js). Without a real tree there is nothing to choose.
 */
import { addStyles, el } from '../../ui/dom.js';
import { openDevice } from './device.js';
import { openHere } from './here.js';
import { whyNoMicrophone } from './microphone.js';

export const title = 'music.title';
export const oneTree = true;

const LISTENERS = {
  here: { name: 'music.by_this', what: 'music.by_this_for', open: openHere },
  device: { name: 'music.by_device', what: 'music.by_device_for', open: openDevice },
};
/** Who was chosen on this page, until it is loaded again. */
let chosen = null;

export function open(box, given) {
  const { connection, page, t } = given;
  const styles = addStyles(new URL('./music.css', import.meta.url).href);
  const canFollowDevice = () => connection.can.tree && !!page.state()?.music_device;
  const content = el('div');
  const who = el('div', { className: 'music-who', role: 'group' });
  who.setAttribute('aria-label', t('music.who'));
  let shown = null;
  let close = () => {};

  /** The one that can listen comes first: over plain http that is never this device. */
  const order = () => (whyNoMicrophone() ? ['device', 'here'] : ['here', 'device']);
  function usual() {
    if (!canFollowDevice()) return 'here';
    return chosen ?? (page.state().music_device.on ? 'device' : order()[0]);
  }
  function button(id) {
    const { name, what } = LISTENERS[id];
    const onclick = () => {
      chosen = id;
      show(id);
    };
    const one = el('button', { type: 'button', className: 'item', onclick }, el('b', {}, t(name)), el('span', {}, t(what)));
    one.dataset.who = id;
    return one;
  }
  function mark() {
    who.hidden = !canFollowDevice();
    for (const one of who.children) one.setAttribute('aria-pressed', one.dataset.who === shown);
  }
  function show(id) {
    if (id !== shown) {
      close();
      shown = id;
      content.replaceChildren();
      close = LISTENERS[id].open(content, given);
    }
    mark();
  }

  who.append(...order().map(button));
  box.replaceChildren(who, content);
  show(usual());
  // The lights may be there only a moment after the page.
  const unlisten = page.listen(() => {
    if (canFollowDevice() === who.hidden) show(usual());
  });
  return () => {
    unlisten();
    close();
    styles.remove();
  };
}
