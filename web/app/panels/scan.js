/* Measuring the tree with a phone: the pattern, the videos, and the map they
 * give, shown on the 3D tree while it gets better. Without a phone: by hand.
 */
import { addStyles, el } from '../dom.js';
import { openByHand } from './scan/by-hand.js';
import { openMap } from './scan/map.js';
import { openPattern } from './scan/pattern.js';
import { openScanPicture } from './scan/picture.js';
import { refusal, sendingFor } from './scan/sending.js';
import { openVideos } from './scan/videos.js';

export const title = 'scan.title';
export const oneTree = true;
export const ownTree = true;

const FFMPEG = { win32: 'winget install ffmpeg', darwin: 'brew install ffmpeg', linux: 'sudo apt install ffmpeg' };
/** So often the server is asked how far it is, in milliseconds. */
const WORKING_MS = 1000;
const RESTING_MS = 3000;

export function open(box, { connection, view, page, t }) {
  const { scan } = connection;
  const style = addStyles(new URL('./scan/scan.css', import.meta.url).href);
  let state = null; // as the server last said (docs/contracts/scan.md)
  let isClosed = false;
  let timer = 0;
  let said = ''; // the key of what went wrong

  // ------------------------------------------------------- asking the server
  const isWorking = () =>
    sending.files.size > 0 ||
    state?.solving !== null ||
    state.videos.some(video => ['waiting', 'reading'].includes(video.state));
  async function poll() {
    clearTimeout(timer);
    if (isClosed) return;
    try {
      if (!document.hidden) {
        state = await scan.state();
        if (state.map && !state.map.used) showMap();
      }
      if (said === 'scan.no_answer') said = '';
    } catch (e) {
      said = 'scan.no_answer';
    }
    if (isClosed) return;
    draw();
    timer = setTimeout(poll, isWorking() ? WORKING_MS : RESTING_MS);
  }
  /** Asks for something. Resolves to whether it was done. */
  async function change(what, body) {
    sayPlaced(null);
    try {
      state = await scan.change(what, body);
      said = '';
      draw();
      return true;
    } catch (e) {
      said = refusal(e) ?? 'scan.no_answer';
      draw();
      return false;
    }
  }
  /** Asks for something that puts another map on the tree. */
  async function place(what) {
    if (!(await change(what))) return;
    picture.takeAway();
    sayPlaced('scan.done');
  }

  // ---------------------------------------------------------------- the parts
  const picture = openScanPicture({ view, page, askMap: scan.map, changed: draw });
  function showMap(again) {
    if (state.map && !hand.isOpen) picture.showMap(state.map.id, again);
  }
  const sending = sendingFor(page.state()?.tree ?? '');
  sending.tell = isSent => (isSent ? poll() : draw());
  const pattern = openPattern({ change, isOn: () => !!state.pattern });
  const videos = openVideos({
    sending,
    add(files) {
      said = '';
      sending.add(files, scan.send);
    },
    remove: id => change('remove', { id }),
    async removeAll() {
      if (await change('remove', { all: true })) picture.takeAway();
    },
  });
  const map = openMap({
    use: () => place('use'),
    goBack: () => place('back'),
    look: () => (picture.isShown() ? picture.takeAway() : showMap(true)),
    async settle(clockwise) {
      if (await change('settle', { clockwise })) showMap();
    },
  });
  const hand = openByHand({
    change,
    state: () => state,
    show: picture.showMark,
    /** The one white light is only for marking. */
    lightsOut: () => scan.change('pattern', { on: false }).catch(() => {}),
    takeAway: () => picture.isShown() && picture.takeAway(),
    async done(isUsed) {
      if (!isUsed) await change('pattern', { on: false });
      picture.takeAway();
      sayPlaced(isUsed ? 'scan.done_by_hand' : null);
    },
  });

  const missing = el('div', { className: 'scan-warning', hidden: true });
  const trouble = el('p', { className: 'scan-warning', hidden: true });
  trouble.setAttribute('role', 'status');
  const placed = el('p', { className: 'scan-done', role: 'status', hidden: true });
  /** It worked: that is worth a word, for the tree goes on as before. */
  function sayPlaced(key) {
    placed.hidden = !key;
    placed.textContent = key ? t(key) : '';
    if (key) placed.scrollIntoView({ block: 'nearest' });
  }
  box.append(el('p', { className: 'note' }, t('scan.intro')), missing, trouble, placed);
  box.append(pattern.element, videos.element, map.element, hand.element);

  function drawTrouble() {
    const wrong = sending.wrong.map(([name, key]) => `${name}: ${t(key)}`);
    trouble.textContent = [said && t(said), ...wrong].filter(Boolean).join(' ');
    trouble.hidden = !trouble.textContent;
    missing.hidden = state?.ffmpeg !== false;
    if (missing.hidden) return;
    missing.replaceChildren(
      el('p', {}, t('scan.no_ffmpeg')),
      el('code', {}, FFMPEG[state.system] || FFMPEG.linux),
      el('p', {}, t('scan.no_ffmpeg_after')),
    );
  }
  function draw() {
    if (isClosed) return;
    drawTrouble();
    for (const button of box.querySelectorAll('section button')) button.disabled = !state;
    if (!state) return;
    pattern.draw(state, page.state()?.flashing !== false);
    videos.draw(state);
    map.draw(state, { isPlaced: !placed.hidden, isShown: picture.isShown() });
  }

  document.addEventListener('visibilitychange', poll);
  draw();
  poll();
  return () => {
    isClosed = true;
    sending.tell = null;
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', poll);
    // The blinking pattern stays on for filming.
    hand.close();
    picture.close();
    style.remove();
  };
}
