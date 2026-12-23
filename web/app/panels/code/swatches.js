/* The colours in the code, each with a small square before it that shows it: a tap
 * on it chooses another one.
 */
import { Decoration, ViewPlugin, WidgetType, syntaxTree } from '../../../vendor/codemirror/codemirror.js';
import { coloursIn } from './meaning.js';

const hex = colour => '#' + colour.map(v => v.toString(16).padStart(2, '0')).join('');
/** Writes a colour, '#ff5a08', in place of the one that begins there. */
function write(view, at, wanted) {
  const all = coloursIn(view.state.doc.toString(), syntaxTree(view.state).topNode);
  const one = all.find(({ from }) => from === at);
  if (!one) return;
  const numbers = [1, 3, 5].map(i => parseInt(wanted.slice(i, i + 2), 16));
  view.dispatch({ changes: { from: one.from, to: one.to, insert: `[${numbers.join(', ')}]` }, userEvent: 'input' });
}
/** A small square before [r, g, b]. */
class Swatch extends WidgetType {
  constructor(colour, label) {
    super();
    this.hex = hex(colour);
    this.label = label;
  }
  eq(other) {
    return other.hex === this.hex;
  }
  toDOM(view) {
    const input = Object.assign(document.createElement('input'), {
      type: 'color',
      className: 'cm-colour',
      value: this.hex,
      tabIndex: -1,
    });
    input.setAttribute('aria-label', this.label);
    input.oninput = () => write(view, view.posAtDOM(input), input.value);
    return input;
  }
  // The same square goes on while its chooser is open.
  updateDOM(input) {
    input.value = this.hex;
    return true;
  }
  ignoreEvent() {
    return true;
  }
}
/** The squares for CodeMirror; `label` says what one is. Only those in sight are made. */
export const swatches = label =>
  ViewPlugin.define(
    view => ({
      decorations: squaresIn(view, label),
      update({ view: now, docChanged, viewportChanged, state, startState }) {
        const isReadAnew = syntaxTree(state) !== syntaxTree(startState);
        if (docChanged || viewportChanged || isReadAnew) this.decorations = squaresIn(now, label);
      },
    }),
    { decorations: plugin => plugin.decorations },
  );
function squaresIn({ state, viewport: { from, to } }, label) {
  const colours = coloursIn(state.doc.toString(), syntaxTree(state).topNode, from, to);
  const squares = colours.map(one =>
    Decoration.widget({ widget: new Swatch(one.colour, label), side: -1 }).range(one.from),
  );
  return Decoration.set(squares, true);
}
