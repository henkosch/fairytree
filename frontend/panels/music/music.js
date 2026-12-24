/* The effects that move to sound, and what they follow. First which effect: one of them can
 * be chosen here, too. Then who listens: this device (here.js), or a separate microphone
 * device (device.js). Without a real tree there is nothing to choose there.
 */
import { shows } from '../../../effects/engine/catalogue/catalogue.js';
import { addStyles, el } from '../../ui/dom.js';
import { titleOf } from '../../ui/names.js';
import { openDevice } from './device.js';
import { openHere } from './here.js';
import { listeningOn } from './listening.js';
import { whyNoMicrophone } from './microphone.js';
import { goToMicrophone } from './sound-sign.js';

export const title = 'music.title';
export const oneTree = true;

const LISTENERS = {
  here: { name: 'music.by_this', what: 'music.by_this_for', open: openHere },
  device: { name: 'music.by_device', what: 'music.by_device_for', open: openDevice },
};
/** Who was chosen on this page, until it is loaded again. */
let chosen = null;

/** One of the effects for each button, and the one that plays is marked. Returns { element, close }. */
function openEffects({ page, t }) {
  const list = el('div', { className: 'choices', role: 'group' });
  list.setAttribute('aria-label', t('music.which'));
  const note = el('p', { className: 'music-note music-other', role: 'status' }, t('music.other_effect'));
  const element = el('div', {}, el('p', { className: 'lead' }, t('music.what')), el('h3', {}, t('music.which')), note, list);
  let drawn = '';
  function draw() {
    const all = shows()
      .filter(({ effect }) => effect.sound)
      .map(({ id }) => ({ id, name: titleOf(id) }));
    const { id: now } = page.show.now();
    const key = JSON.stringify([all, now]);
    if (key === drawn) return;
    drawn = key;
    note.hidden = all.some(({ id }) => id === now);
    list.replaceChildren(
      ...all.map(({ id, name }) => {
        const chip = el('button', { type: 'button', className: 'chip', textContent: name, onclick: () => page.show.play(id) });
        chip.dataset.show = id;
        chip.setAttribute('aria-pressed', id === now);
        return chip;
      }),
    );
  }
  draw();
  const ends = [page.show.watch(draw), page.listen(draw)];
  return { element, close: () => ends.forEach(end => end()) };
}

export function open(box, given) {
  const { connection, page, t, wish } = given;
  const styles = addStyles(new URL('./music.css', import.meta.url).href);
  const canFollowDevice = () => connection.can.tree && !!page.state()?.microphone;
  const effects = openEffects(given);
  const content = el('div');
  const who = el('div', { className: 'music-who', role: 'group' });
  who.setAttribute('aria-label', t('music.who'));
  let shown = null;
  let close = () => {};

  /** The one that can listen comes first: over plain http that is never this device. */
  const order = () => (whyNoMicrophone() ? ['device', 'here'] : ['here', 'device']);
  function usual() {
    if (!canFollowDevice() || listeningOn(page).now.phase !== 'off') return 'here';
    return chosen ?? (page.state().microphone.by === 'device' ? 'device' : order()[0]);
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

  // From the button on the picture: whose microphone it is, 'here' or 'device' (shell/microphone-sign.js).
  if (wish?.microphone) chosen = wish.microphone;
  who.append(...order().map(button));
  box.replaceChildren(effects.element, el('h3', {}, t('music.who')), who, content);
  show(usual());
  // The page puts the panel to its beginning first, and the styles say where everything is.
  if (wish?.microphone) styles.ready.then(() => setTimeout(() => goToMicrophone(box)));
  // The lights may be there only a moment after the page.
  const unlisten = page.listen(() => {
    if (canFollowDevice() === who.hidden) show(usual());
  });
  return () => {
    unlisten();
    effects.close();
    close();
    styles.remove();
  };
}
