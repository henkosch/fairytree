/* Everything that is set once and then left alone, each with a line on what it is for. */
import { el, icon } from '../dom.js';
import { LANGUAGES, current } from '../i18n.js';
import { tools } from '../panels.js';

export const title = 'preferences.title';
const PROJECT = 'https://github.com/henkosch/magic-fairy-tree';
const TOOLS = { setup: ['bulb', 'setup.title', 'preferences.setup_for'], scan: ['camera', 'scan.title', 'preferences.scan_for'], tree: ['fir', 'tree.title', 'preferences.tree_for'], flashing: ['flash', 'flashing.title', 'preferences.flashing_for'] };

export function open(box, { connection, page, t }) {
  const row = (tag, picture, name, what, props) => el(tag, { className: 'item choice', ...props }, icon(picture), el('b', {}, t(name)), el('span', {}, t(what)));
  function draw() {
    const languages = el('div', { className: 'choices', role: 'group' }, ...Object.entries(LANGUAGES).map(([id, name]) => {
      const b = el('button', { type: 'button', className: 'chip', lang: id, textContent: name, onclick: () => page.speak(id) });
      b.setAttribute('aria-pressed', id === current());
      return b;
    }));
    languages.setAttribute('aria-label', t('preferences.language'));
    const outside = { target: '_blank', rel: 'noopener' };
    box.replaceChildren(el('div', { className: 'rows' },
      ...['setup', 'scan', 'tree', 'flashing'].filter(id => id === 'tree' || tools(connection.can).some(one => one.id === id)).map(id => row('button', ...TOOLS[id], { type: 'button', onclick: () => page.open(id) })),
      el('div', { className: 'item choice still' }, icon('speech'), el('b', {}, t('preferences.language')), languages),
      row('a', 'book', 'preferences.guide', 'preferences.guide_for', { href: `${PROJECT}/blob/main/docs/guide${current() === 'hu' ? '.hu' : ''}.md`, ...outside }),
      row('a', 'code', 'preferences.project', 'preferences.project_for', { href: PROJECT, ...outside }),
      ...(page.state()?.password ? [row('button', 'close', 'preferences.sign_out', 'preferences.sign_out_for', { type: 'button', onclick: () => connection.signOut() })] : [])));
  }
  draw();
  let locked = !!page.state()?.password;
  return page.listen(state => { if (!!state?.password !== locked) { locked = !locked; draw(); } });
}
