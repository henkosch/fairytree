/* How the strings are wound: a few choices, and the 3D tree shows what they mean.
 * A new tree may be made of a sample: then that knows the answers.
 */
import { copyOf } from '../../../shared/tree-choice.js';
import { usualTurns } from '../../../shared/trees/natural.js';
import { button, el, slider, toggle } from '../../ui/dom.js';
import { t } from '../../ui/i18n.js';
import { keyed } from '../../ui/rebuild.js';
import { sampleRow } from '../tree/cards.js';
import { ledsOf } from './answers.js';

const TURNS = { min: 1, max: 30, step: 0.5 };
/** The question, and the answers to choose from: [key of the text, value]. */
const FROM = [
  'setup.from',
  [
    ['setup.from_bottom', 'bottom'],
    ['setup.from_top', 'top'],
  ],
];
const TOGETHER = [
  'setup.together',
  [
    ['setup.beside', false],
    ['setup.stacked', true],
  ],
];
// In front of the tree, to the left is clockwise seen from above.
const WAY = [
  'setup.way',
  [
    ['setup.left', true],
    ['setup.right', false],
  ],
];

/** `panel` is the setup: { answers(), changed(), preview() }. */
export function openWinding({ panel }) {
  // Whoever comes back to a sample that was chosen before sees it.
  let showsSample = !!panel.answers().sample;

  function choice([question, options], chosen, set) {
    const buttons = options.map(([key, value]) => {
      const one = button(t(key), () => {
        set(value);
        panel.changed();
      });
      one.setAttribute('aria-pressed', value === chosen);
      return keyed(key, one);
    });
    return el('fieldset', { className: 'setup-choice' }, el('legend', {}, t(question)), el('div', {}, ...buttons));
  }
  /** For all strings together if they are stacked, else for each. */
  function usualOf(answers) {
    const leds = ledsOf(answers);
    const all = leds.reduce((sum, n) => sum + n, 0);
    return Math.round(2 * usualTurns(answers.wound.stacked ? all : all / leds.length)) / 2;
  }
  function turns(answers) {
    const { wound, strings } = answers;
    const several = wound.stacked ? 'setup.turns_all' : 'setup.turns_each';
    const say = value => t('setup.turns_n', { n: value.toLocaleString(document.documentElement.lang) });
    const name = t(strings.length > 1 ? several : 'setup.turns');
    const control = slider(name, TURNS, wound.turns ?? usualOf(answers), say, value => {
      wound.turns = value;
      panel.preview();
    });
    keyed('turns', control.querySelector('input'));
    return control;
  }
  /** Only a tree that was made of a sample can be perfectly regular. */
  function regular({ wound }) {
    const { regular: isRegular = null } = wound;
    if (isRegular === null) return null;
    function set(isWanted) {
      wound.regular = isWanted;
      panel.changed();
    }
    return keyed('regular', toggle(t('tree.regular'), isRegular, set));
  }
  return {
    /** The samples to make a new tree of: its look, and the answers as far as the sample knows them. */
    drawSamples() {
      const answers = panel.answers();
      function choose(key, treeChoice) {
        const { wound } = copyOf(treeChoice).layout;
        answers.sample = { key, treeChoice };
        if (wound) answers.wound = { ...wound };
        panel.changed();
      }
      const row = sampleRow({ place: 'setup ', chosen: answers.sample?.key ?? null, choose }, t);
      const box = el('details', { open: showsSample }, el('summary', {}, t('setup.sample')));
      box.append(el('p', { className: 'note' }, t('setup.sample_note')), row);
      showsSample = false;
      return box;
    },
    draw() {
      const answers = panel.answers();
      const { wound, strings } = answers;
      function setTogether(isStacked) {
        wound.stacked = isStacked;
        delete wound.turns; // they were meant for the other way
      }
      return [
        el('p', { className: 'note' }, t('setup.wound_note')),
        choice(FROM, wound.from, from => {
          wound.from = from;
        }),
        strings.length > 1 ? choice(TOGETHER, wound.stacked, setTogether) : null,
        choice(WAY, wound.clockwise ?? false, clockwise => {
          wound.clockwise = clockwise;
        }),
        turns(answers),
        regular(answers),
      ];
    },
  };
}
