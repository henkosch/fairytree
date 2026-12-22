/* Everything that is set once and then left alone, each with a line on what it is for. */
import { el, icon } from '../dom.js';
import { LANGUAGES, current } from '../i18n.js';
import { tools } from '../panels.js';

export const title = 'settings.title';
const PROJECT = 'https://github.com/henkosch/magic-fairy-tree';
const TOOLS = { setup: ['bulb', 'setup.title', 'settings.setup_for'], scan: ['camera', 'scan.title', 'settings.scan_for'], tree: ['fir', 'tree.title', 'settings.tree_for'], flashing: ['flash', 'flashing.title', 'settings.flashing_for'] };

export function open(box, { connection, page, t }) {
  const row = (tag, picture, name, what, props) => el(tag, { className: 'item choice', ...props }, icon(picture), el('b', {}, t(name)), el('span', {}, t(what)));
  function draw() {
    const languages = el('div', { className: 'choices', role: 'group' }, ...Object.entries(LANGUAGES).map(([id, name]) => {
      const b = el('button', { type: 'button', className: 'chip', lang: id, textContent: name, onclick: () => page.speak(id) });
      b.setAttribute('aria-pressed', id === current());
      return b;
    }));
    languages.setAttribute('aria-label', t('settings.language'));
    const outside = { target: '_blank', rel: 'noopener' };
    box.replaceChildren(el('div', { className: 'rows' },
      ...tools(connection.can).filter(({ id }) => TOOLS[id]).map(({ id }) => row('button', ...TOOLS[id], { type: 'button', onclick: () => page.open(id) })),
      el('div', { className: 'item choice still' }, icon('speech'), el('b', {}, t('settings.language')), languages),
      row('a', 'book', 'settings.guide', 'settings.guide_for', { href: `${PROJECT}/blob/main/docs/guide${current() === 'hu' ? '.hu' : ''}.md`, ...outside }),
      row('a', 'code', 'settings.project', 'settings.project_for', { href: PROJECT, ...outside }),
      ...(page.state()?.password ? [row('button', 'close', 'settings.sign_out', 'settings.sign_out_for', { type: 'button', onclick: () => connection.signOut() })] : [])));
  }
  draw();
  let locked = !!page.state()?.password;
  return page.listen(state => { if (!!state?.password !== locked) { locked = !locked; draw(); } });
}
