/* The tree alone, over the whole screen. */
import { byId, turnInto } from '../ui/dom.js';

const nothing = () => {};

export function openFullScreen() {
  const isOn = () => document.body.classList.contains('full');
  function set(on) {
    document.body.classList.toggle('full', on);
    turnInto(byId('full'), on ? 'shrink' : 'grow', on ? 'ui.full_end' : 'ui.full');
    // An iPhone has no real full screen for a page; there the tree fills the window.
    if (on) document.documentElement.requestFullscreen?.().catch(nothing);
    else if (document.fullscreenElement) document.exitFullscreen().catch(nothing);
  }
  byId('full').onclick = () => set(!isOn());
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement) set(false);
  });
  return {
    isOn,
    end() {
      if (isOn()) set(false);
    },
  };
}
