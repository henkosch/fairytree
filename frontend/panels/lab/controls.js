/* The controls for the settings of a layer, made from their description
 * (effects/engine/blocks/settings.js): sliders, choices and colours.
 */
import { PALETTES, coloursFor } from '../../../effects/engine/recipes/palettes.js';
import { button, el, iconButton, slider } from '../../ui/dom.js';
import { t } from '../../ui/i18n.js';
import { keyed, removing } from '../../ui/rebuild.js';

const TIMES = ['speed', 'size']; // these are so many times the usual
/** A number as people read it: 60%, 1.5×, 112. */
function amount({ key, max }, value) {
  if (max === 1) return t('lights.percent', { n: Math.round(100 * value) });
  const number = value.toLocaleString(document.documentElement.lang, { maximumFractionDigits: 2 });
  return TIMES.includes(key) ? number + '×' : number;
}
function group(className, label, controls) {
  const element = el('div', { className, role: 'group' }, ...controls);
  element.setAttribute('aria-label', label);
  return element;
}
/** One of several, as chips: `options` are [[value, text], ...]. */
export function choices(label, options, chosen, set) {
  return group(
    'choices',
    label,
    options.map(([value, text]) => {
      const chip = button(text, () => set(value), 'chip');
      chip.setAttribute('aria-pressed', value === chosen);
      return keyed(`${label}-${value}`, chip);
    }),
  );
}
const SHOWN = 3; // colours of a palette on its button
/** The palettes to choose from. `coloursOf(palette)` are those on its button, `use(palette)` is what a tap does. */
export function palettes(label, coloursOf, use) {
  return group(
    'palettes',
    label,
    PALETTES.map(palette => {
      const spots = coloursOf(palette)
        .slice(0, SHOWN)
        .map(colour => {
          const spot = el('i');
          spot.style.background = colour;
          return spot;
        });
      const name = t(`lab.palettes.${palette.id}`);
      const choice = el('button', { type: 'button', title: name, onclick: () => use(palette) }, ...spots);
      choice.setAttribute('aria-label', name);
      return keyed(`${label}-${palette.id}`, choice);
    }),
  );
}

/** Makes the control for `setting` of layer number `k`. `bench` is what the lab works on (workbench.js). `moved(k)`
 * is called while something is dragged, `redraw()` after everything else. */
export function openControls({ bench, moved, redraw }) {
  function colours(k, layer, { max }) {
    const label = t('lab.settings.colors.name');
    function set(colors) {
      bench.editLayer(k, { colors });
      redraw();
    }
    function swatch(colour, at) {
      const input = keyed(`colour-${at}`, el('input', { type: 'color', value: colour, onchange: bench.letGo }));
      input.setAttribute('aria-label', t('lab.colour_n', { n: at + 1 }));
      input.oninput = () => {
        const colors = bench.now.recipe.layers[k].colors.map((one, i) => (i === at ? input.value : one));
        bench.editLayer(k, { colors }, `colour ${k} ${at}`);
        moved(k);
      };
      const remove = () => set(layer.colors.filter((_, i) => i !== at));
      const less =
        layer.colors.length > 1
          ? removing(
              `less-${at}`,
              iconButton('close', t('lab.colour_remove', { n: at + 1 }), remove, { className: 'less' }),
            )
          : null;
      return el('span', { className: 'swatch' }, input, less);
    }
    const oneMore = () => set([...layer.colors, layer.colors.at(-1)]);
    const more =
      layer.colors.length < max
        ? keyed('colour-add', iconButton('plus', t('lab.colour_add'), oneMore, { className: 'round more' }))
        : null;
    const fitting = palette => coloursFor(palette, layer.block, k === 0);
    return el(
      'div',
      {},
      el('p', { className: 'what' }, label),
      el('div', { className: 'swatches' }, ...layer.colors.map(swatch), more),
      palettes(t('lab.palettes_of_layer'), fitting, palette => set(fitting(palette).slice(0, max))),
    );
  }
  function number(k, layer, setting) {
    const { key } = setting;
    const control = slider(
      t(`lab.settings.${key}.name`),
      setting,
      layer[key],
      value => amount(setting, value),
      value => {
        bench.editLayer(k, { [key]: value }, `${k} ${key}`);
        moved(k);
      },
    );
    control.title = t(`lab.settings.${key}.text`);
    keyed(key, control.querySelector('input')).onchange = bench.letGo;
    return control;
  }
  function choice(k, layer, { key, options }) {
    const label = t(`lab.settings.${key}.name`);
    const isBlend = key === 'blend';
    const nameOf = option => t(isBlend ? `lab.blends.${option}.name` : `lab.options.${option}`);
    function set(value) {
      bench.editLayer(k, { [key]: value });
      redraw();
    }
    // The lowest layer has nothing below that it could meet.
    const note = isBlend
      ? el('p', { className: 'note' }, t(k === 0 ? 'lab.lowest' : `lab.blends.${layer.blend}.text`))
      : null;
    return el(
      'div',
      {},
      el('p', { className: 'what' }, label),
      choices(
        label,
        options.map(one => [one, nameOf(one)]),
        layer[key],
        set,
      ),
      note,
    );
  }
  const KINDS = { colors: colours, number, choice };
  return (k, layer, setting) => KINDS[setting.kind](k, layer, setting);
}
