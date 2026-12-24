/* The fields that a sample tree and the look of a real one have in common. */
import { button, el, slider, toggle } from '../../ui/dom.js';
import { KINDS } from '../../../shared/tree-choice.js';
import { SIZES, TABLE } from '../../../shared/trees/look.js';
import { wholeHeight } from '../../tree3d/size.js';

const FIRS = { nordmann: 'tree.fir_nordmann', slim: 'tree.fir_slim', spruce: 'tree.fir_spruce', none: 'tree.fir_none' };
const SOON_MS = 150; // while a slider moves, a new tree not more often than this

/** One of several, as chips: [[value, key of its text], ...]. */
export function choice(options, now, set, t) {
  return el(
    'div',
    { className: 'choices' },
    ...options.map(([value, key]) => {
      const b = button(t(key), () => set(value), 'chip');
      b.setAttribute('aria-pressed', value === now);
      return b;
    }),
  );
}
/** Which fir, with baubles or not, and on a table if it is a small one. */
export const firFields = ({ fir, baubles, table, height }, set, t) => [
  choice(
    KINDS.map(kind => [kind, FIRS[kind]]),
    fir,
    value => set({ fir: value }),
    t,
  ),
  ...(fir === 'none' ? [] : [toggle(t('tree.baubles'), baubles, on => set({ baubles: on }))]),
  ...(height <= TABLE.most ? [toggle(t('tree.table'), !!table, on => set({ table: on }))] : []),
];

const range = key => {
  const [min, max, step] = SIZES[key];
  return { min, max, step };
};
export const heightField = (value, set, t) =>
  slider(
    t('tree.height'),
    range('height'),
    value,
    v =>
      t('tree.metres', {
        n: wholeHeight(v).toLocaleString(document.documentElement.lang, { maximumFractionDigits: 1 }),
      }),
    set,
  );
export const widthField = (value, set, t) =>
  slider(t('tree.width'), range('width'), value, v => t('lights.percent', { n: Math.round(100 * v) }), set);

/** While a slider moves: `put(value)` soon, and at a pace a phone can follow. */
export function paced(put) {
  let timer = 0;
  let wanted = null;
  const now = () => {
    clearTimeout(timer);
    timer = 0;
    const one = wanted;
    wanted = null;
    if (one) put(one);
  };
  return {
    soon(value) {
      wanted = value;
      timer ||= setTimeout(now, SOON_MS);
    },
    /** Whatever waits, at once. */
    now,
    drop() {
      clearTimeout(timer);
      timer = 0;
      wanted = null;
    },
    get waits() {
      return !!timer;
    },
  };
}
