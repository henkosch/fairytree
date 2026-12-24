/* The real trees of the home: their names, what is about one of them, and adding
 * another one.
 */
import { tidyTreeChoice } from '../../../shared/tree-choice.js';
import { button, careful, el, icon, nameInput } from '../../ui/dom.js';
import { t } from '../../ui/i18n.js';
import { nextName, treeName } from '../../ui/names.js';
import { keyed } from '../../ui/rebuild.js';
import { samples } from '../../own/samples.js';
import { sampleRow } from '../tree/cards.js';

const row = (...children) => el('div', { className: 'row' }, ...children);
const sum = numbers => numbers.reduce((all, one) => all + one, 0);
/** { key, treeChoice } of a sample (tree/cards.js). */
const chosenOf = treeChoice => ({ key: treeChoice.id ?? treeChoice.tree ?? 'living', treeChoice });

function factsOf({ strings, leds, failed }) {
  if (failed) return t('preferences.tree_failed');
  if (!strings) return t('preferences.tree_empty');
  return t(strings > 1 ? 'preferences.tree_has' : 'preferences.tree_has_one', { strings, leds });
}

/** `sample`: a tree is to be made of this one, or null. `draw()` draws the panel anew, `box`. */
export function openHome({ box, connection, page, sample, draw }) {
  let naming = null; // the id of the tree that gets another name
  let said = ''; // what went wrong, or: that it is done
  let isDone = false;
  let making = sample ? chosenOf(sample) : null; // the sample a new tree is to be made of, while one is being chosen

  /** The list as the server has it. With one tree it says nothing about others. */
  function trees() {
    const state = page.state();
    const strings = state?.set_up ? state.strings : [];
    return state?.trees ?? [{ id: null, strings: strings.length, leds: sum(strings.map(one => one.leds || 0)) }];
  }
  /** Waits for something that the server is to do, and draws what came of it. */
  async function keep(promise, then = () => {}) {
    try {
      await then(await promise);
    } catch (e) {
      isDone = false;
      said = t(e.reason === 'too many trees' ? 'setup.tree_most' : 'setup.no_answer');
    }
    draw();
  }

  // ---------------------------------------------------------------- adding one
  /** Whether nothing was ever done with the only tree that there is from the start. */
  function isUntouched() {
    const [only, ...others] = trees();
    const { look, measured } = page.state() ?? {};
    return !others.length && !only.strings && !look && !measured;
  }
  /** It gets a real name at once, and so does the one that was alone until now. */
  async function saveNamed(treeChoice) {
    const all = page.state()?.trees ?? [{ id: '1', name: '' }];
    const names = all.map(({ id }) => treeName(all, id));
    const name = nextName(n => t('ui.tree_n', { n }), names);
    const id = await connection.setup.saveTree({ name, sample: treeChoice });
    for (const [i, one] of all.entries()) {
      if (!one.name) await connection.setup.saveTree({ id: one.id, name: names[i] });
    }
    return id;
  }
  function add(treeChoice) {
    if (!isUntouched()) {
      return keep(saveNamed(treeChoice), id => {
        making = null;
        return page.going.toTree(id);
      });
    }
    // Then that is the tree that is meant.
    const [{ id }] = trees();
    keep(connection.setup.saveTree({ id: id ?? '1', sample: treeChoice }), () => {
      making = null;
      isDone = true;
      said = t('preferences.made_first');
      page.picture.show({ tree: null, id: null, own: null });
    });
  }
  /** A new tree begins as a copy of a sample. One is chosen already, so whoever does not care presses once more. */
  function maker() {
    const choose = (key, treeChoice) => {
      making = { key, treeChoice };
    };
    const make = button(t('preferences.make'), makeIt, 'plain main');
    function makeIt() {
      make.disabled = true;
      said = '';
      add(making.treeChoice);
    }
    const rather = button(t('preferences.make_not'), () => {
      making = null;
      draw();
    });
    return el(
      'div',
      { className: 'maker' },
      el('h4', {}, t('preferences.make_title')),
      el('p', { className: 'note' }, t('preferences.make_note')),
      sampleRow({ place: 'new ', chosen: making.key, choose }, t),
      row(make, rather),
    );
  }
  function startMaking() {
    const [first] = samples();
    said = '';
    making = chosenOf(first ?? tidyTreeChoice({ tree: 'living' }));
    draw();
    box.querySelector('.maker .main').focus({ preventScroll: true });
    box.querySelector('.maker').scrollIntoView({ block: 'nearest' });
  }

  // ---------------------------------------------------------- one of the trees
  function nameForm(id, name) {
    const input = keyed(`name-${id}`, nameInput(name));
    input.setAttribute('aria-label', t('setup.tree_name'));
    const save = el('button', { className: 'plain main', textContent: t('preferences.name_save') });
    const form = el('form', { className: 'name' }, input, save);
    form.onsubmit = event => {
      event.preventDefault();
      naming = null;
      keep(connection.setup.saveTree({ id, name: input.value.trim() || name }));
    };
    return form;
  }
  function startNaming(id) {
    naming = id;
    draw();
    box.querySelector('.home input').select();
  }
  /** What is about one tree. Its lights and its map are set up in tools that are always about the chosen one. */
  function toolsFor({ id, strings, failed }) {
    if (failed) return [];
    const open = tool => async () => {
      if (id !== null && id !== page.state().tree) await page.going.toTree(id);
      page.going.open(tool);
    };
    const canScan = strings && connection.can.scan;
    return [
      button(t('setup.title'), open('setup'), strings ? 'plain' : 'plain main'),
      canScan ? button(t('scan.title'), open('scan')) : null,
      button(t('look.title'), open('look')),
    ];
  }
  function treeRow(tree, i, all) {
    const { id } = tree;
    const isOneOfMany = all.length > 1;
    const isNow = isOneOfMany && id === page.state().tree;
    const isNaming = isOneOfMany && naming === id;
    const name = isOneOfMany ? treeName(all, id) : t('preferences.one_tree');
    // Its key is that of the field that takes its place, so the focus goes there and comes back.
    const rename = keyed(
      `name-${id}`,
      button(t('preferences.rename'), () => startNaming(id)),
    );
    const removeIt = () => keep(connection.setup.removeTree(id));
    const remove = keyed(`remove-${id}`, careful(t('setup.tree_remove'), t('setup.tree_sure'), removeIt));
    const head = el(
      'div',
      { className: 'head' },
      icon('fir'),
      el('b', {}, name),
      el('small', {}, factsOf(tree)),
      isNow ? el('em', {}, t('preferences.tree_now')) : null,
    );
    return el(
      'li',
      { className: isNow ? 'now' : '' },
      isNaming ? nameForm(id, name) : head,
      row(
        ...toolsFor(tree),
        isOneOfMany && !isNaming ? rename : null,
        i > 0 ? remove : null, // the first one's files are those of the home
      ),
    );
  }

  return {
    trees,
    get isMaking() {
      return making !== null;
    },
    section() {
      const all = trees();
      return el(
        'section',
        {},
        el('h3', {}, t('preferences.trees')),
        el('p', { className: 'note' }, t('preferences.trees_for')),
        el('ul', { className: 'home' }, ...all.map(treeRow)),
        said ? el('p', { className: isDone ? 'line good' : 'line', role: 'status', textContent: said }) : null,
        making ? maker() : row(button(t('setup.tree_add'), startMaking)),
        all.length > 1 ? el('p', { className: 'note' }, t('setup.tree_keeps')) : null,
      );
    },
  };
}
