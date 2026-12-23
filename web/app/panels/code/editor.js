/* The text field for code: CodeMirror, dressed like the page. It lives in a
 * shadow root, where it may bring its own styles without our policy having to
 * allow styles in general. */
import * as cm from '../../../vendor/codemirror/codemirror.js';
import { ALL, NAMES } from './lists.js';
import { argumentNames, coloursIn } from './meaning.js';
import { importing } from './source.js';

const { tags } = cm;
const COLOURS = cm.HighlightStyle.define([
  { tag: tags.comment, color: '#8fa595', fontStyle: 'italic' },
  { tag: [tags.keyword, tags.operatorKeyword, tags.modifier], color: '#ff9d8a' },
  { tag: [tags.string, tags.special(tags.string)], color: '#a8d99a' },
  { tag: [tags.number, tags.bool, tags.null], color: '#f3c68a' },
  { tag: [tags.function(tags.variableName), tags.function(tags.propertyName)], color: '#9fd0ff' },
  { tag: tags.propertyName, color: '#d9d2ff' },
  { tag: tags.invalid, color: '#ffb4a8' },
]);
const LOOK = cm.EditorView.theme(
  {
    '&': { color: '#efe9dc', backgroundColor: '#0a100d', fontSize: '14px', borderRadius: '12px', height: '100%' },
    '&.cm-focused': { outline: '2px solid #f3c68a' },
    '.cm-scroller': {
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
      lineHeight: '1.55',
      borderRadius: '12px',
    },
    '.cm-content': { caretColor: '#f3c68a', padding: '10px 0' },
    '.cm-cursor': { borderLeftColor: '#f3c68a', borderLeftWidth: '2px' },
    '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection':
      { backgroundColor: '#35503f' },
    '.cm-activeLine': { backgroundColor: '#ffffff0a' },
    '.cm-gutters': { backgroundColor: '#0a100d', color: '#7d8f83', border: 'none', borderRadius: '12px 0 0 12px' },
    '.cm-activeLineGutter': { backgroundColor: '#ffffff0a', color: '#efe9dc' },
    '.cm-matchingBracket, &.cm-focused .cm-matchingBracket': {
      backgroundColor: '#f3c68a33',
      outline: '1px solid #f3c68a88',
    },
    '.cm-selectionMatch': { backgroundColor: '#f3c68a26' },
    '.cm-searchMatch': { backgroundColor: '#f3c68a55' },
    '.cm-searchMatch-selected': { backgroundColor: '#f3c68aaa', color: '#1b1206' },
    '.cm-panels': { backgroundColor: '#14201a', color: '#efe9dc', borderColor: '#24342b' },
    '.cm-panel.cm-search': { padding: '8px 34px 8px 8px', fontFamily: 'inherit' },
    '.cm-textfield': {
      backgroundColor: '#0d1511',
      border: '1px solid #6b7f72',
      borderRadius: '8px',
      padding: '7px 9px',
      color: 'inherit',
      fontSize: '16px',
    },
    '.cm-button': {
      backgroundImage: 'none',
      backgroundColor: '#1b2a22',
      border: '1px solid #24342b',
      borderRadius: '16px',
      padding: '7px 12px',
      color: 'inherit',
      fontSize: '14px',
    },
    '.cm-panel.cm-search [name=close]': { color: 'inherit', fontSize: '22px', padding: '4px 10px' },
    '.cm-tooltip': {
      backgroundColor: '#14201a',
      border: '1px solid #6b7f72',
      borderRadius: '8px',
      maxWidth: 'min(440px, 80vw)',
    },
    '.cm-tooltip-autocomplete > ul > li': { padding: '5px 8px' },
    '.cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]': { backgroundColor: '#35503f', color: '#fff' },
    '.cm-completionInfo': { padding: '7px 10px', fontFamily: 'Inter, system-ui, sans-serif' },
    '.cm-fresh': { backgroundColor: '#f3c68a1f', boxShadow: 'inset 3px 0 #f3c68a' },
    '.cm-colour': {
      appearance: 'none',
      width: '1.05em',
      height: '1.05em',
      padding: 0,
      margin: '0 4px 0 1px',
      border: '1px solid #ffffff60',
      borderRadius: '4px',
      background: 'none',
      cursor: 'pointer',
      verticalAlign: '-0.16em',
    },
    '.cm-colour::-webkit-color-swatch-wrapper': { padding: 0 },
    '.cm-colour::-webkit-color-swatch': { border: 0, borderRadius: '3px' },
    '.cm-snippetField': { backgroundColor: '#f3c68a2e' },
    '.card-help': {
      padding: '8px 11px',
      fontFamily: 'Inter, system-ui, sans-serif',
      fontSize: '14px',
      lineHeight: '1.45',
    },
    '.card-help code, .card-help pre': {
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
      fontSize: '13px',
      color: '#f3c68a',
      whiteSpace: 'pre-wrap',
    },
    '.card-help p': { margin: '4px 0 0' },
    '.card-help pre': {
      margin: '8px 0 0',
      padding: '7px 9px',
      borderRadius: '7px',
      backgroundColor: '#0a100d',
      color: '#efe9dc',
    },
    '.card-help dl': { margin: '5px 0 0', display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '1px 10px' },
    '.card-help dt': {
      color: '#9fd0ff',
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
      fontSize: '13px',
    },
    '.card-help dd': { margin: 0, color: '#c9d2c9' },
    '.card-help .note': { color: '#a6b2a7' },
    '.cm-diagnostic': { padding: '6px 10px', fontFamily: 'Inter, system-ui, sans-serif' },
    '.cm-diagnostic-error': { borderLeft: '4px solid #ffb4a8' },
  },
  { dark: true },
);

/** Whom the editor talks to. Its state outlives it (see close), and the next one goes on with it. */
let hooks = {};
const quiet = cm.Annotation.define();

// ------------------------------------------------------------- the marked lines
const setFresh = cm.StateEffect.define();
const fresh = cm.StateField.define({
  create: () => cm.Decoration.none,
  update(marks, tr) {
    for (const e of tr.effects)
      if (e.is(setFresh))
        return cm.Decoration.set(
          e.value
            .filter(line => line <= tr.state.doc.lines)
            .map(line => cm.Decoration.line({ class: 'cm-fresh' }).range(tr.state.doc.line(line).from)),
        );
    return marks.map(tr.changes);
  },
  provide: field => cm.EditorView.decorations.from(field),
});

// ------------------------------------------------------------ colours in the code
const hex = colour => '#' + colour.map(v => v.toString(16).padStart(2, '0')).join('');
/** A small square before [r, g, b]: it shows the colour, and a tap chooses another one. */
class Swatch extends cm.WidgetType {
  constructor(colour) {
    super();
    this.hex = hex(colour);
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
    input.setAttribute('aria-label', hooks.colourLabel);
    input.oninput = () => {
      const at = view.posAtDOM(input);
      const one = coloursIn(view.state.doc.toString(), cm.syntaxTree(view.state).topNode).find(c => c.from === at);
      if (one)
        view.dispatch({
          changes: {
            from: one.from,
            to: one.to,
            insert: `[${[1, 3, 5].map(i => parseInt(input.value.slice(i, i + 2), 16)).join(', ')}]`,
          },
          userEvent: 'input',
        });
    };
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
const swatches = cm.ViewPlugin.fromClass(
  class {
    constructor(view) {
      this.decorations = this.find(view);
    }
    update(u) {
      if (u.docChanged || u.viewportChanged || cm.syntaxTree(u.state) !== cm.syntaxTree(u.startState))
        this.decorations = this.find(u.view);
    }
    find({ state, viewport: { from, to } }) {
      return cm.Decoration.set(
        coloursIn(state.doc.toString(), cm.syntaxTree(state).topNode, from, to).map(c =>
          cm.Decoration.widget({ widget: new Swatch(c.colour), side: -1 }).range(c.from),
        ),
        true,
      );
    }
  },
  { decorations: plugin => plugin.decorations },
);

// ------------------------------------------------------------- putting a helper in
/** Puts a helper into the code, its arguments as fields to fill, and its name into the import line. */
function put(view, name, from, to) {
  const text = view.state.doc.toString();
  const { fill } = ALL[name];
  const own = argumentNames(text);
  const inCode = s => s.replace(/\b(time|settings)\b/g, word => own[word]);
  const filled = (fill ?? []).map(inCode);
  const needs = NAMES.filter(other => filled.some(s => new RegExp(`\\b${other}\\(`).test(s)));
  const change = importing(text, [name, ...needs]);
  const inImport = change && from >= change.from && from <= change.to;
  let by = 0;
  if (change && !inImport) {
    view.dispatch({ changes: change });
    if (change.from <= from) by = change.insert.length - (change.to - change.from);
  }
  // Where a bracket stands already, only the name is missing.
  const isCall = fill && !inImport && text[to] !== '(';
  const fields = filled.map((s, k) => (/[{}]/.test(s) ? s.replace(/[{}]/g, '\\$&') : `\${${k + 1}:${s}}`));
  if (isCall) hooks.filling(fields.length);
  cm.snippet(name + (isCall ? `(${fields.join(', ')})` : ''))(view, null, from + by, to + by);
  view.focus();
}

/** `box` gets the editor. `was` is what close() of the one before gave: then its
 * text and undo are there again. It calls:
 *   changed(text)               a person changed the text, not the page
 *   cursor(text, top, pos)      the cursor is there now; `top` is the parsed text
 *   card(text, top, pos)        for the mouse: { from, to, dom } or null
 *   complete({ text, top, pos, object })   what to choose from: [{ label, type, detail, info, helper }];
 *                               `object` is what stands before a dot, `helper` is put in with its arguments
 *   filling(n)                  a helper comes into the code with n arguments to fill
 *   covered()                   how much of the window something else covers at the top */
export function createEditor(box, { text, was, label, phrases, ...calls }) {
  hooks = calls;
  const root = box.attachShadow({ mode: 'open' });
  /** After two letters, after a dot, or when asked for with Ctrl+Space. */
  const suggest = context => {
    const { state, pos } = context;
    const { from } = context.matchBefore(/[\w$]*/);
    const top = cm.syntaxTree(state).topNode;
    if (/String|Comment/.test(top.resolveInner(pos, -1).name)) return null;
    const [, object] = /([\w$]+)\s*\.$/.exec(state.sliceDoc(Math.max(0, from - 60), from)) ?? [];
    const isMember = state.sliceDoc(from - 1, from) === '.';
    if (!isMember && !context.explicit && pos - from < 2) return null;
    const options = hooks.complete({
      text: state.doc.toString(),
      top,
      pos: from,
      object: isMember ? (object ?? '') : null,
    });
    return options.length
      ? {
          from,
          validFor: /^[\w$]*$/,
          options: options.map(({ helper, ...o }) => ({
            ...o,
            ...(helper && { apply: (view, option, a, b) => put(view, helper, a, b) }),
          })),
        }
      : null;
  };
  const hover = cm.hoverTooltip(
    (view, pos) => {
      const found = hooks.card(view.state.doc.toString(), cm.syntaxTree(view.state).topNode, pos);
      return found && { pos: found.from, end: found.to, above: true, create: () => ({ dom: found.dom }) };
    },
    { hideOnChange: true },
  );
  const make = doc =>
    cm.EditorState.create({
      doc,
      extensions: [
        cm.lineNumbers(),
        cm.highlightActiveLineGutter(),
        cm.highlightSpecialChars(),
        cm.history(),
        cm.drawSelection(),
        cm.indentOnInput(),
        cm.bracketMatching(),
        cm.closeBrackets(),
        cm.highlightActiveLine(),
        cm.highlightSelectionMatches(),
        cm.search({ top: matchMedia('(min-width:1250px)').matches }),
        cm.lintGutter(),
        cm.javascript(),
        cm.syntaxHighlighting(COLOURS),
        LOOK,
        cm.autocompletion({ override: [suggest], icons: false }),
        hover,
        fresh,
        swatches,
        cm.EditorView.scrollMargins.of(() => ({ top: hooks.covered() })),
        cm.EditorState.phrases.of(phrases),
        cm.EditorState.tabSize.of(2),
        cm.EditorView.lineWrapping,
        cm.EditorView.contentAttributes.of({
          'aria-label': label,
          spellcheck: 'false',
          autocorrect: 'off',
          autocapitalize: 'off',
        }),
        // Tab indents. Who has no mouse leaves the field with Escape, then Tab; the editor sees to that.
        cm.keymap.of([
          ...cm.closeBracketsKeymap,
          ...cm.defaultKeymap,
          ...cm.searchKeymap,
          ...cm.historyKeymap,
          ...cm.completionKeymap,
          ...cm.lintKeymap,
          cm.indentWithTab,
        ]),
        cm.EditorView.updateListener.of(u => {
          if (u.docChanged || u.selectionSet || u.focusChanged)
            hooks.cursor(u.state.doc.toString(), cm.syntaxTree(u.state).topNode, u.state.selection.main.head);
          if (u.docChanged && !u.transactions.some(tr => tr.annotation(quiet))) hooks.changed(u.state.doc.toString());
        }),
      ],
    });
  const view = new cm.EditorView({ state: was ?? make(text), parent: root, root });
  // Escape closes what is open in the editor, or lets Tab out; it does not close the tool.
  box.addEventListener('keydown', e => {
    if (e.key === 'Escape') e.stopPropagation();
  });
  const doc = () => view.state.doc;
  return {
    text: () => doc().toString(),
    /** Another text altogether: nothing of the one before can be undone into it. */
    open(next) {
      view.setState(make(next));
      view.scrollDOM.scrollTop = 0;
    },
    /** Changes made by the page, one step for "undo". `silent`: `changed` does not hear of it. */
    change(changes, { silent = false, select } = {}) {
      view.dispatch({
        changes,
        ...(select && { selection: { anchor: select.from, head: select.to }, scrollIntoView: true }),
        userEvent: 'input',
        annotations: silent ? quiet.of(true) : [],
      });
    },
    selection: () => view.state.selection.main,
    /** Marks a mistake, { line, column, said }, or none. */
    mark(problem) {
      const at = problem && problem.line <= doc().lines ? doc().line(problem.line) : null;
      const from = at ? Math.min(at.to, at.from + Math.max(0, (problem.column ?? 1) - 1)) : 0;
      const word = at ? view.state.wordAt(from) : null;
      view.dispatch(
        cm.setDiagnostics(
          view.state,
          at
            ? [
                {
                  from: word?.from ?? Math.max(at.from, Math.min(from, at.to - 1)),
                  to: word?.to ?? Math.min(at.to, from + 1),
                  severity: 'error',
                  message: problem.said,
                },
              ]
            : [],
        ),
      );
    },
    show(line) {
      const at = doc().line(Math.min(line, doc().lines));
      view.dispatch({
        selection: { anchor: at.from + /^\s*/.exec(at.text)[0].length },
        effects: cm.EditorView.scrollIntoView(at.from, { y: 'center' }),
      });
      view.focus();
    },
    find: () => {
      cm.openSearchPanel(view);
    },
    undo: () => cm.undo(view),
    redo: () => cm.redo(view),
    can: () => ({ undo: cm.undoDepth(view.state) > 0, redo: cm.redoDepth(view.state) > 0 }),
    focus: () => view.focus(),
    /** Marks lines, by their numbers: they are what this step is about. */
    fresh(lines) {
      view.dispatch({ effects: setFresh.of(lines) });
    },
    /** Puts a helper where the cursor is. */
    put(name) {
      const { from, to } = view.state.selection.main;
      put(view, name, from, to);
    },
    /** Selects everything: the next thing typed or pasted takes its place. */
    all() {
      view.dispatch({ selection: { anchor: 0, head: doc().length } });
      view.focus();
    },
    /** Ends it, and gives what another one can go on with. */
    close() {
      const { state } = view;
      view.destroy();
      return state;
    },
  };
}
