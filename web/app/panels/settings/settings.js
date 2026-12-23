/* Everything that is set once and then left alone, each with a line on what it
 * is for. First the real trees of the home, with what is about one of them. */
import { PROJECT } from '../../ui/addresses.js';
import { el, icon } from '../../ui/dom.js';
import { LANGUAGES, current } from '../../ui/i18n.js';
import { refill } from '../../ui/refill.js';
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
  function languages() {
    const buttons = Object.entries(LANGUAGES).map(([id, name]) => {
      const onclick = () => page.speak(id);
      const one = el('button', { type: 'button', className: 'chip', lang: id, textContent: name, onclick });
      one.setAttribute('aria-pressed', id === current());
      return one;
    });
    const group = el('div', { className: 'choices', role: 'group' }, ...buttons);
    group.setAttribute('aria-label', t('preferences.language'));
    return el('div', { className: 'item choice still' }, icon('speech'), el('b', {}, t('preferences.language')), group);
  }
  function signOut() {
    const onclick = () => connection.signOut();
    return line('button', 'close', 'preferences.sign_out', 'preferences.sign_out_for', { type: 'button', onclick });
  }
  function draw() {
    if (box.isConnected) refill(box, parts);
  }
  function parts() {
    const guide = `${PROJECT}/blob/main/docs/guide${current() === 'hu' ? '.hu' : ''}.md`;
    const has = wanted => tools(connection.can).some(({ id }) => id === wanted);
    const rows = [
      tool('tree', 'fir', 'tree.title', 'preferences.tree_for'),
      has('flashing') ? tool('flashing', 'flash', 'flashing.title', 'preferences.flashing_for') : null,
      has('homeassistant') ? tool('homeassistant', 'house', 'preferences.homeassistant', 'preferences.homeassistant_for') : null,
      has('programs') ? tool('programs', 'layers', 'programs.title', 'preferences.programs_for') : null,
      has('password') ? tool('password', 'lock', 'password.title', 'preferences.password_for') : null,
      languages(),
      link(guide, 'book', 'preferences.guide', 'preferences.guide_for'),
      link(PROJECT, 'code', 'preferences.project', 'preferences.project_for'),
      page.state()?.password ? signOut() : null,
    ];
    const trees = connection.can.setup ? [home.section(), el('h3', {}, t('preferences.rest'))] : [];
    return [...trees, el('div', { className: 'rows' }, ...rows)];
  }

  // The state comes every few seconds: only what is told here counts, and nobody is disturbed while typing a name.
  const whatIsThere = () => JSON.stringify([!!page.state()?.password, page.state()?.tree, home.trees()]);
  let known = whatIsThere();
  draw();
  if (home.isMaking) requestAnimationFrame(() => box.querySelector('.maker')?.scrollIntoView({ block: 'center' }));
  return page.listen(() => {
    if (whatIsThere() === known || box.querySelector('.home input')) return;
    known = whatIsThere();
    draw();
  });
}
