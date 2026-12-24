/* This device listens: one large button, and which effect. What happens behind it is
 * in session.js.
 */
import { PROJECT } from '../../ui/addresses.js';
import { el, icon } from '../../ui/dom.js';
import { current } from '../../ui/i18n.js';
import { keyed, refill } from '../../ui/refill.js';
import { whileSeen } from '../../ui/while-seen.js';
import { listMicrophones, watchMicrophones, whyNoMicrophone } from './microphone.js';
import { effectChoice, microphoneChoice, sensitivitySlider } from './controls.js';
import { openMeter } from './meter.js';
import { openSession } from './session.js';

const DEMO = 'https://henkosch.github.io/magic-fairy-tree/';
/** Home Assistant Link: every picture goes by way of the internet, also from the next room. */
const isRelayed = () => location.hostname.endsWith('.ui.nabu.casa');
const LOOK_MS = 60; // so often the sign that it hears something is drawn
const QUIET_S = 6; // so long without music until that is said
const AGAIN_MS = 1500; // so soon the panel is back if only the language is another one

/** Closed while it played, only to be opened again in another language: { at, language }. */
let left = null;

/** Draws itself into the box; returns what ends it. */
export function openHere(box, { connection, page, view, t }) {
  const note = (key, values) => el('p', { className: 'note' }, t(key, values));
  const link = (href, text) => el('a', { href, target: '_blank', rel: 'noopener' }, text);
  const chapter = name => `${PROJECT}/blob/main/docs/${name}${current() === 'hu' ? '.hu' : ''}.md`;

  const session = openSession({
    connection,
    page,
    view,
    name: () => t('music.playing', { title: t(`music.effects.${session.now.effect.id}.title`) }),
    changed() {
      draw();
      // Their names are told only after somebody has allowed the page to listen.
      if (session.now.phase === 'on') lookForMicrophones();
    },
  });

  // ------------------------------------------------- whether it hears something
  // Made once: it is drawn many times a second.
  const sign = el('i', { className: 'music-sign' });
  sign.setAttribute('aria-hidden', 'true');
  const says = el('p', { className: 'music-says' });
  says.setAttribute('role', 'status');
  const meter = openMeter(t);
  const unwatchMeter = whileSeen(meter.element, () => {
    const ends = [meter.play(), session.watchSound(meter.hear)];
    return () => ends.forEach(end => end());
  });
  let beats = 0;
  let isOnTree; // as the switch says it here
  function look() {
    if (page.screen.isOnTree() !== isOnTree) draw(); // the same switch is below the picture, too
    const heard = session.heard();
    if (!heard) return;
    sign.style.setProperty('--loud', heard.swell.toFixed(2));
    if (heard.beats !== beats) sign.animate([{ scale: 1.25 }, { scale: 1 }], 260);
    beats = heard.beats;
    say(heard.quiet_s > QUIET_S ? 'music.quiet' : '');
  }
  function say(key) {
    const text = key ? t(key) : '';
    if (says.textContent !== text) says.textContent = text;
  }
  const looking = setInterval(look, LOOK_MS);

  // ------------------------------------------------------------------ the parts
  /** Why there is no microphone in this browser, and what works instead. */
  function instead(why) {
    const here = `http://localhost${location.port && `:${location.port}`}`;
    const way = (name, ...what) => el('li', {}, el('b', {}, name), el('span', {}, ...what));
    const ways = [
      way(t('music.way_https'), t('music.way_https_how')),
      // Home Assistant has its own address there, and its computer no browser.
      ...(page.state()?.home_assistant ? [] : [way(t('music.way_here'), t('music.way_here_how', { address: here }))]),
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
  let microphones = []; // those of this device, as far as the browser tells
  let isOver = false;
  async function lookForMicrophones() {
    const found = await listMicrophones();
    if (isOver || JSON.stringify(found) === JSON.stringify(microphones)) return;
    microphones = found;
    draw();
  }
  /** Only where there is something to choose. */
  function whichOne({ microphone, isMissing }) {
    if (microphones.length < 2 && !microphone) return [];
    // Safari gives them other ids from time to time.
    const chosen =
      microphones.find(({ id }) => id === microphone?.id) ??
      microphones.find(({ label }) => label === microphone?.label);
    const gone = microphone && !chosen ? [microphone] : [];
    const usual = { id: '', text: t('music.microphone_usual') };
    const choices = [usual, ...[...microphones, ...gone].map(({ id, label }) => ({ id, text: label }))];
    const choose = id => session.listenWith(microphones.find(one => one.id === id) ?? null);
    return [
      microphoneChoice(t('music.microphone'), choices, (chosen ?? microphone)?.id ?? '', choose),
      isMissing ? note('music.microphone_missing', { name: microphone.label }) : null,
    ];
  }
  function draw() {
    const { now } = session;
    const why = whyNoMicrophone();
    if (now.phase !== 'on') say('');
    refill(box, () => [
      el('p', { className: 'lead' }, t('music.what')),
      ...(why ? instead(why) : [startButton(now), says, isRelayed() && now.canReach ? note('music.relayed') : null]),
      now.note ? el('p', { className: 'music-note', role: 'status' }, t(now.note)) : null,
      ...(now.phase === 'on' ? [meter.element, el('p', { className: 'note' }, `${t('music.meter_note')} ${t('music.meter_marks')}`)] : []),
      ...(why ? [] : whichOne(now)),
      ...(why ? [] : [where(now), ...effectChoice(t, now.effect.id, session.choose)]),
      ...(why ? [] : sensitivitySlider(t, now.sensitivity, session.setSensitivity)),
      el('p', { className: 'note music-private' }, t('music.private')),
    ]);
  }
  draw();
  lookForMicrophones();
  const unwatchMicrophones = watchMicrophones(lookForMicrophones);
  if (left && left.language !== current() && performance.now() - left.at < AGAIN_MS) session.start();
  left = null;
  return () => {
    isOver = true;
    unwatchMicrophones();
    clearInterval(looking);
    unwatchMeter();
    if (session.now.phase === 'on') left = { at: performance.now(), language: current() };
    session.close();
  };
}
