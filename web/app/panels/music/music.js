/* Lights that follow the music in the room: one large button, and which effect. What
 * happens behind it is in session.js.
 */
import { MUSIC_EFFECTS } from '../../../music/index.js';
import { PROJECT } from '../../ui/addresses.js';
import { addStyles, el, icon, slider } from '../../ui/dom.js';
import { current } from '../../ui/i18n.js';
import { keyed, refill } from '../../ui/refill.js';
import { whyNoMicrophone } from './microphone.js';
import { openSession } from './session.js';

export const title = 'music.title';
export const oneTree = true;

const DEMO = 'https://henkosch.github.io/magic-fairy-tree/';
/** Home Assistant Cloud: every picture goes by way of the internet, also from the next room. */
const isRelayed = () => location.hostname.endsWith('.ui.nabu.casa');
const LOOK_MS = 60; // so often the sign that it hears something is drawn
const QUIET = 0.04; // a level below that is nothing
const QUIET_MS = 5000; // so long it has to last until it is said
const AGAIN_MS = 1500; // so soon the panel is back if only the language is another one

/** Closed while it played, only to be opened again in another language: { at, language }. */
let left = null;

export function open(box, { connection, page, view, t }) {
  const styles = addStyles(new URL('./music.css', import.meta.url).href);
  const note = (key, values) => el('p', { className: 'note' }, t(key, values));
  const link = (href, text) => el('a', { href, target: '_blank', rel: 'noopener' }, text);
  const chapter = name => `${PROJECT}/blob/main/docs/${name}${current() === 'hu' ? '.hu' : ''}.md`;

  const titleOf = effect => t(`music.effects.${effect.id}.title`);
  const session = openSession({
    connection,
    page,
    view,
    name: () => t('music.playing', { title: titleOf(session.now.effect) }),
    changed: draw,
  });

  // ------------------------------------------------- whether it hears something
  // Made once: it is drawn many times a second.
  const sign = el('i', { className: 'music-sign' });
  sign.setAttribute('aria-hidden', 'true');
  const says = el('p', { className: 'music-says' });
  says.setAttribute('role', 'status');
  let beats = 0;
  let loudAt = 0;
  let isOnTree; // as the switch says it here
  function look() {
    if (page.screen.isOnTree() !== isOnTree) draw(); // the same switch is below the picture, too
    const heard = session.heard();
    if (!heard) return;
    if (heard.swell > QUIET) loudAt = performance.now();
    sign.style.setProperty('--loud', heard.swell.toFixed(2));
    if (heard.beats !== beats) sign.animate([{ scale: 1.25 }, { scale: 1 }], 260);
    beats = heard.beats;
    const isQuiet = performance.now() - loudAt > QUIET_MS;
    say(isQuiet ? 'music.quiet' : 'music.hears');
  }
  function say(key) {
    const text = key ? t(key) : '';
    if (says.textContent !== text) says.textContent = text;
  }
  const looking = setInterval(look, LOOK_MS);

  // ------------------------------------------------------------------ the parts
  /** Why there is no microphone in this browser, and what works instead. */
  function instead(why) {
    const isFramed = window !== window.top;
    const here = `http://localhost${location.port && `:${location.port}`}`;
    const way = (name, ...what) => el('li', {}, el('b', {}, name), el('span', {}, ...what));
    const ways = [
      way(t('music.way_https'), t('music.way_https_how')),
      // In the frame of Home Assistant this address is that one's, and the computer often has no screen.
      ...(isFramed ? [] : [way(t('music.way_here'), t('music.way_here_how', { address: here }))]),
      way(t('music.way_demo'), t('music.way_demo_how'), ' ', link(DEMO, t('music.way_demo_open'))),
      way(t('music.way_ledfx'), t('music.way_ledfx_how'), ' ', link(chapter('programs'), t('music.way_ledfx_open'))),
    ];
    if (why === 'old') return [el('p', { className: 'music-why' }, t('music.old_browser'))];
    return [
      el('p', { className: 'music-why' }, t('music.insecure')),
      el('h3', {}, t('music.what_works')),
      el('ul', { className: 'music-ways' }, ...ways),
    ];
  }
  function startButton({ phase }) {
    const isOff = phase === 'off';
    const words = { off: 'music.start', asking: 'music.asking', on: 'music.stop' }[phase];
    const props = { type: 'button', className: 'music-start', onclick: isOff ? session.start : session.stop };
    const control = el('button', props, isOff ? icon('note') : sign, el('span', {}, t(words)));
    control.classList.toggle('on', !isOff);
    return keyed('start', control);
  }
  /** The same switch as below the picture. */
  function where({ canReach }) {
    isOnTree = page.screen.isOnTree();
    if (!canReach) return null;
    const side = (key, isOn) => {
      const one = el('button', { type: 'button', textContent: t(key), onclick: () => page.screen.together(isOn) });
      one.setAttribute('aria-pressed', isOnTree === isOn);
      return one;
    };
    const both = el('div', { className: 'switch' }, side('ui.together', true), side('ui.only_here', false));
    both.setAttribute('role', 'group');
    both.setAttribute('aria-label', t('ui.where'));
    return both;
  }
  function choice({ effect }) {
    const chips = MUSIC_EFFECTS.map(one => {
      const onclick = () => session.choose(one.id);
      const chip = el('button', { type: 'button', className: 'chip', textContent: titleOf(one), onclick });
      chip.setAttribute('aria-pressed', one === effect);
      return chip;
    });
    const group = el('div', { className: 'choices', role: 'group' }, ...chips);
    group.setAttribute('aria-label', t('music.which'));
    return [el('h3', {}, t('music.which')), group, note(`music.effects.${effect.id}.story`)];
  }
  const percent = value => t('lights.percent', { n: Math.round(50 + 50 * value) });
  const range = { min: -1, max: 1, step: 0.1 };
  function draw() {
    const { now } = session;
    const why = whyNoMicrophone();
    if (now.phase !== 'on') say('');
    refill(box, () => [
      el('p', { className: 'lead' }, t('music.what')),
      ...(why ? instead(why) : [startButton(now), says, isRelayed() && now.canReach ? note('music.relayed') : null]),
      now.note ? el('p', { className: 'music-note', role: 'status' }, t(now.note)) : null,
      ...(why ? [] : [where(now), ...choice(now)]),
      why ? null : slider(t('music.sensitivity'), range, now.sensitivity, percent, session.setSensitivity),
      why ? null : note('music.sensitivity_note'),
      el('p', { className: 'note music-private' }, t('music.private')),
    ]);
  }
  draw();
  if (left && left.language !== current() && performance.now() - left.at < AGAIN_MS) session.start();
  left = null;
  return () => {
    clearInterval(looking);
    if (session.now.phase === 'on') left = { at: performance.now(), language: current() };
    session.close();
    styles.remove();
  };
}
