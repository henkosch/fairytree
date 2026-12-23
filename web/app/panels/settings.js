/* Everything that is set once and then left alone, each with a line on what it
 * is for. First the real trees of the home, with what is about one of them. */
import { PROJECT } from '../addresses.js';
import { button, careful, el, icon, nameInput } from '../dom.js';
import { samples } from '../samples.js';
import { tidyTreeChoice } from '../../shared/tree-choice.js';
import { sampleRow } from './tree/cards.js';
import { LANGUAGES, current } from '../i18n.js';
import { nextName, treeName } from '../names.js';
import { tools } from '../panels.js';

export const title = 'preferences.title';
const TOOLS = {
  tree: ['fir', 'tree.title', 'preferences.tree_for'],
  flashing: ['flash', 'flashing.title', 'preferences.flashing_for'],
};

/** `wish.sample`: another tree is to be made of this one (tree-choice.js). */
export function open(box, { connection, page, t, wish }) {
  const row = (tag, picture, name, what, props) =>
    el(tag, { className: 'item choice', ...props }, icon(picture), el('b', {}, t(name)), el('span', {}, t(what)));
  // ------------------------------------------------------- the trees of the home
  let naming = null;
  let said = '';
  /** The sample a new tree is to be made of, while one is being chosen: { key, treeChoice }. */
  let making = wish?.sample ? { key: wish.sample.id ?? wish.sample.tree ?? 'living', treeChoice: wish.sample } : null;
  /** The list as the server has it. With one tree it says nothing about others. */
  function home() {
    const state = page.state();
    const own = state?.set_up ? state.strings : [];
    return state?.trees ?? [{ id: null, strings: own.length, leds: own.reduce((n, s) => n + (s.leds || 0), 0) }];
  }
  const change = (what, then = () => {}) =>
    what
      .then(then, e => {
        said = t(e.reason === 'too many trees' ? 'setup.tree_most' : 'setup.no_answer');
      })
      .then(draw);
  /** Its lights and its map are set up in tools that are always about the chosen tree. */
  const openFor = (id, tool) => async () => {
    if (id !== null && id !== page.state().tree) await page.going.toTree(id);
    page.going.open(tool);
  };
  function factsOf({ strings, leds, failed }) {
    if (failed) return t('preferences.tree_failed');
    if (!strings) return t('preferences.tree_empty');
    return t(strings > 1 ? 'preferences.tree_has' : 'preferences.tree_has_one', { strings, leds });
  }
  function treeRow({ id, strings, leds, failed }, i, all) {
    const several = all.length > 1;
    const called = several ? treeName(all, id) : t('preferences.one_tree');
    const now = several && id === page.state().tree;
    const facts = factsOf({ strings, leds, failed });
    const input = naming === id && several ? nameInput(called) : null;
    input?.setAttribute('aria-label', t('setup.tree_name'));
    const rename = e => {
      e.preventDefault();
      naming = null;
      change(connection.setup.saveTree({ id, name: input.value.trim() || called }));
    };
    return el(
      'li',
      { className: now ? 'now' : '' },
      input
        ? el(
            'form',
            { className: 'name', onsubmit: rename },
            input,
            el('button', { className: 'plain main', textContent: t('preferences.name_save') }),
          )
        : el(
            'div',
            { className: 'head' },
            icon('fir'),
            el('b', {}, called),
            el('small', {}, facts),
            ...(now ? [el('em', {}, t('preferences.tree_now'))] : []),
          ),
      el(
        'div',
        { className: 'row' },
        ...(failed
          ? []
          : [
              button(t('setup.title'), openFor(id, 'setup'), strings ? 'plain' : 'plain main'),
              ...(strings && connection.can.scan ? [button(t('scan.title'), openFor(id, 'scan'))] : []),
              button(t('look.title'), openFor(id, 'look')),
            ]),
        ...(several && !input
          ? [
              button(t('preferences.rename'), () => {
                naming = id;
                draw();
                box.querySelector('.home input').select();
              }),
            ]
          : []),
        // The first one's files are those of the home.
        ...(i
          ? [careful(t('setup.tree_remove'), t('setup.tree_sure'), () => change(connection.setup.removeTree(id)))]
          : []),
      ),
    );
  }
  /** It gets a real name at once, and so does the one that was alone until now. */
  async function addTree(sample) {
    // The first tree is there from the start. As long as nothing was ever done with it, it is the one that is meant.
    const [only, ...others] = home();
    if (!others.length && !only.strings && !page.state()?.look && !page.state()?.measured)
      return change(connection.setup.saveTree({ id: only.id ?? '1', sample }), () => {
        making = null;
        said = t('preferences.made_first');
        page.picture.show({ tree: null, id: null, own: null });
      });
    const all = page.state()?.trees ?? [{ id: '1', name: '' }];
    const say = n => t('ui.tree_n', { n });
    const names = all.map(({ id }) => treeName(all, id));
    change(
      (async () => {
        const id = await connection.setup.saveTree({ name: nextName(say, names), sample });
        for (const [i, one] of all.entries())
          if (!one.name) await connection.setup.saveTree({ id: one.id, name: names[i] });
        return id;
      })(),
      id => {
        making = null;
        return page.going.toTree(id);
      },
    );
  }
  /** A new tree begins as a copy of a sample. One is chosen already, so whoever does not care presses once more. */
  function maker() {
    const samplesToChoose = sampleRow(
      {
        place: 'new ',
        chosen: making.key,
        choose: (key, treeChoice) => {
          making = { key, treeChoice };
        },
      },
      t,
    );
    const add = button(
      t('preferences.make'),
      () => {
        add.disabled = true;
        said = '';
        addTree(making.treeChoice);
      },
      'plain main',
    );
    return el(
      'div',
      { className: 'maker' },
      el('h4', {}, t('preferences.make_title')),
      el('p', { className: 'note' }, t('preferences.make_note')),
      samplesToChoose,
      el(
        'div',
        { className: 'row' },
        add,
        button(t('preferences.make_not'), () => {
          making = null;
          draw();
        }),
      ),
    );
  }
  function trees() {
    const all = home();
    return el(
      'section',
      {},
      el('h3', {}, t('preferences.trees')),
      el('p', { className: 'note' }, t('preferences.trees_for')),
      el('ul', { className: 'home' }, ...all.map(treeRow)),
      ...(said ? [el('p', { className: 'line', textContent: said })] : []),
      making
        ? maker()
        : el(
            'div',
            { className: 'row' },
            button(t('setup.tree_add'), () => {
              const [one] = samples();
              said = '';
              making = one
                ? { key: one.id, treeChoice: one }
                : { key: 'living', treeChoice: tidyTreeChoice({ tree: 'living' }) };
              draw();
              box.querySelector('.maker .main').focus({ preventScroll: true });
              box.querySelector('.maker').scrollIntoView({ block: 'nearest' });
            }),
          ),
      ...(all.length > 1 ? [el('p', { className: 'note' }, t('setup.tree_keeps'))] : []),
    );
  }

  function draw() {
    if (!box.isConnected) return;
    const languages = el(
      'div',
      { className: 'choices', role: 'group' },
      ...Object.entries(LANGUAGES).map(([id, name]) => {
        const b = el('button', {
          type: 'button',
          className: 'chip',
          lang: id,
          textContent: name,
          onclick: () => page.speak(id),
        });
        b.setAttribute('aria-pressed', id === current());
        return b;
      }),
    );
    languages.setAttribute('aria-label', t('preferences.language'));
    const outside = { target: '_blank', rel: 'noopener' };
    box.replaceChildren(
      ...(connection.can.setup ? [trees(), el('h3', {}, t('preferences.rest'))] : []),
      el(
        'div',
        { className: 'rows' },
        ...['tree', 'flashing']
          .filter(id => id === 'tree' || tools(connection.can).some(one => one.id === id))
          .map(id => row('button', ...TOOLS[id], { type: 'button', onclick: () => page.going.open(id) })),
        el(
          'div',
          { className: 'item choice still' },
          icon('speech'),
          el('b', {}, t('preferences.language')),
          languages,
        ),
        row('a', 'book', 'preferences.guide', 'preferences.guide_for', {
          href: `${PROJECT}/blob/main/docs/guide${current() === 'hu' ? '.hu' : ''}.md`,
          ...outside,
        }),
        row('a', 'code', 'preferences.project', 'preferences.project_for', { href: PROJECT, ...outside }),
        ...(page.state()?.password
          ? [
              row('button', 'close', 'preferences.sign_out', 'preferences.sign_out_for', {
                type: 'button',
                onclick: () => connection.signOut(),
              }),
            ]
          : []),
      ),
    );
  }
  // The state comes every few seconds: only what is told here counts, and nobody is disturbed while typing a name.
  const told = () => JSON.stringify([!!page.state()?.password, page.state()?.tree, home()]);
  let last = told();
  draw();
  if (making) requestAnimationFrame(() => box.querySelector('.maker')?.scrollIntoView({ block: 'center' }));
  return page.listen(() => {
    if (told() !== last && !box.querySelector('.home input')) {
      last = told();
      draw();
    }
  });
}
