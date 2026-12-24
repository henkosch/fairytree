/* Everything that is set once and then left alone, each with a line on what it
 * is for. First the real trees of the home, with what is about one of them. */
import { PROJECT } from '../../ui/addresses.js';
import { el, icon } from '../../ui/dom.js';
import { RATES } from '../../../shared/frame-rate.js';
import { LANGUAGES, current } from '../../ui/i18n.js';
import { rebuild } from '../../ui/rebuild.js';
import { tools } from '../index.js';
import { openHome } from './home.js';

export const title = 'preferences.title';

/** `wish.sample`: another tree is to be made of this one (tree-choice.js). */
export function open(box, { connection, page, t, wish }) {
  const home = openHome({ box, connection, page, sample: wish?.sample ?? null, draw });

  /** One line: a picture, a name, and what it is for. */
  const line = (tag, picture, name, what, props) =>
    el(tag, { className: 'item choice', ...props }, icon(picture), el('b', {}, t(name)), el('span', {}, t(what)));
  const tool = (id, ...words) => line('button', ...words, { type: 'button', onclick: () => page.going.open(id) });
  const link = (href, ...words) => line('a', ...words, { href, target: '_blank', rel: 'noopener' });
  /** A line that has its answers in it: [{ text, isOn, choose(), ...props }]. */
  function choiceOf(picture, name, what, answers) {
    const buttons = answers.map(({ text, isOn, choose, ...props }) => {
      const one = el('button', { type: 'button', className: 'chip', textContent: text, onclick: choose, ...props });
      one.setAttribute('aria-pressed', isOn);
      return one;
    });
    const group = el('div', { className: 'choices', role: 'group' }, ...buttons);
    group.setAttribute('aria-label', t(name));
    const note = what && el('span', {}, t(what));
    return el('div', { className: 'item choice still' }, icon(picture), el('b', {}, t(name)), note, group);
  }
  const languages = () =>
    choiceOf(
      'speech',
      'preferences.language',
      null,
      Object.entries(LANGUAGES).map(([id, text]) => ({
        text,
        lang: id,
        isOn: id === current(),
        choose: () => page.speak(id),
      })),
    );
  /** How many pictures a second the real trees get at most. */
  function frameRate() {
    const { fps } = page.state();
    const trouble = el('span', { className: 'line', role: 'status' });
    async function choose(rate) {
      trouble.textContent = '';
      try {
        await connection.lights({ fps: rate });
      } catch (e) {
        trouble.textContent = t('ui.not_saved');
      }
    }
    const answers = RATES.map(rate => ({ text: String(rate), isOn: rate === fps, choose: () => choose(rate) }));
    const row = choiceOf('film', 'preferences.frame_rate', 'preferences.frame_rate_for', answers);
    row.append(trouble);
    return row;
  }
  /** In Home Assistant nobody is asked for the password of the page. */
  const isInHomeAssistant = () => !!page.state()?.home_assistant && document.documentElement.classList.contains('framed');
  function signOut() {
    const onclick = () => connection.signOut();
    return line('button', 'close', 'preferences.sign_out', 'preferences.sign_out_for', { type: 'button', onclick });
  }
  function draw() {
    if (box.isConnected) rebuild(box, parts);
  }
  function parts() {
    const guide = `${PROJECT}/blob/main/docs/guide${current() === 'hu' ? '.hu' : ''}.md`;
    const has = wanted => tools(connection.can).some(({ id }) => id === wanted);
    const rows = [
      tool('tree', 'fir', 'tree.title', 'preferences.tree_for'),
      has('flashing') ? tool('flashing', 'flash', 'flashing.title', 'preferences.flashing_for') : null,
      has('homeassistant') ? tool('homeassistant', 'house', 'preferences.homeassistant', 'preferences.homeassistant_for') : null,
      has('programs') ? tool('programs', 'layers', 'programs.title', 'preferences.programs_for') : null,
      tool('music', 'note', 'music.title', 'preferences.music_for'),
      has('password') ? tool('password', 'lock', 'password.title', 'preferences.password_for') : null,
      has('backup') ? tool('backup', 'copy', 'preferences.backup', 'preferences.backup_for') : null,
      connection.can.setup && page.state()?.fps ? frameRate() : null,
      languages(),
      link(guide, 'book', 'preferences.guide', 'preferences.guide_for'),
      link(PROJECT, 'code', 'preferences.project', 'preferences.project_for'),
      page.state()?.password && !isInHomeAssistant() ? signOut() : null,
    ];
    const trees = connection.can.setup ? [home.section(), el('h3', {}, t('preferences.rest'))] : [];
    return [...trees, el('div', { className: 'rows' }, ...rows)];
  }

  // The state comes every few seconds: only what is told here counts, and nobody is disturbed while typing a name.
  const whatIsThere = () => JSON.stringify([!!page.state()?.password, page.state()?.fps, page.state()?.tree, home.trees()]);
  let known = whatIsThere();
  draw();
  if (home.isMaking) requestAnimationFrame(() => box.querySelector('.maker')?.scrollIntoView({ block: 'center' }));
  return page.listen(() => {
    if (whatIsThere() === known || box.querySelector('.home input')) return;
    known = whatIsThere();
    draw();
  });
}
