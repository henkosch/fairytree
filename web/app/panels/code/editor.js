/* The text field for code: CodeMirror, dressed like the page. It lives in a
 * shadow root, where it may bring its own styles without our policy having to
 * allow styles in general. */
import * as cm from '../../../vendor/codemirror/codemirror.js';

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
const LOOK = cm.EditorView.theme({
  '&': { color: '#efe9dc', backgroundColor: '#0a100d', fontSize: '14px', borderRadius: '12px', height: '100%' },
  '&.cm-focused': { outline: '2px solid #f3c68a' },
  '.cm-scroller': { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', lineHeight: '1.55', borderRadius: '12px' },
  '.cm-content': { caretColor: '#f3c68a', padding: '10px 0' },
  '.cm-cursor': { borderLeftColor: '#f3c68a', borderLeftWidth: '2px' },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': { backgroundColor: '#35503f' },
  '.cm-activeLine': { backgroundColor: '#ffffff0a' },
  '.cm-gutters': { backgroundColor: '#0a100d', color: '#7d8f83', border: 'none', borderRadius: '12px 0 0 12px' },
  '.cm-activeLineGutter': { backgroundColor: '#ffffff0a', color: '#efe9dc' },
  '.cm-matchingBracket, &.cm-focused .cm-matchingBracket': { backgroundColor: '#f3c68a33', outline: '1px solid #f3c68a88' },
  '.cm-selectionMatch': { backgroundColor: '#f3c68a26' },
  '.cm-searchMatch': { backgroundColor: '#f3c68a55' },
  '.cm-searchMatch-selected': { backgroundColor: '#f3c68aaa', color: '#1b1206' },
  '.cm-panels': { backgroundColor: '#14201a', color: '#efe9dc', borderColor: '#24342b' },
  '.cm-panel.cm-search': { padding: '8px 34px 8px 8px', fontFamily: 'inherit' },
  '.cm-textfield': { backgroundColor: '#0d1511', border: '1px solid #6b7f72', borderRadius: '8px', padding: '7px 9px', color: 'inherit', fontSize: '16px' },
  '.cm-button': { backgroundImage: 'none', backgroundColor: '#1b2a22', border: '1px solid #24342b', borderRadius: '16px', padding: '7px 12px', color: 'inherit', fontSize: '14px' },
  '.cm-panel.cm-search [name=close]': { color: 'inherit', fontSize: '22px', padding: '4px 10px' },
  '.cm-tooltip': { backgroundColor: '#14201a', border: '1px solid #6b7f72', borderRadius: '8px', maxWidth: 'min(440px, 80vw)' },
  '.cm-tooltip-autocomplete > ul > li': { padding: '5px 8px' },
  '.cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]': { backgroundColor: '#35503f', color: '#fff' },
  '.cm-completionInfo': { padding: '7px 10px', fontFamily: 'Inter, system-ui, sans-serif' },
  '.cm-diagnostic': { padding: '6px 10px', fontFamily: 'Inter, system-ui, sans-serif' },
  '.cm-diagnostic-error': { borderLeft: '4px solid #ffb4a8' },
}, { dark: true });

/** Whom the editor talks to. Its state outlives it (see close), and the next one goes on with it. */
let hooks = {};
const quiet = cm.Annotation.define();

/** `box` gets the editor. `was` is what close() of the one before gave: then its text and undo are there again. `changed(text)` is called when a person changed the text,
 * not when the page did. `complete()` gives [{ label, detail, info, write(from, to) }] to choose from while typing.
 * `covered()` is how much of the window something else covers at the top. */
export function createEditor(box, { text, was, label, phrases, changed, complete, covered }) {
  hooks = { changed, complete, covered };
  const root = box.attachShadow({ mode: 'open' });
  const suggest = context => {
    const word = context.matchBefore(/[\w$]+/);
    if (!word || (word.from === word.to && !context.explicit) || /\.\s*$/.test(context.state.sliceDoc(Math.max(0, word.from - 2), word.from))) return null;
    return { from: word.from, validFor: /^[\w$]*$/, options: hooks.complete().map(({ write, ...o }) => ({ ...o, type: 'function', apply: (view, option, from, to) => write(from, to) })) };
  };
  const make = doc => cm.EditorState.create({ doc, extensions: [
    cm.lineNumbers(), cm.highlightActiveLineGutter(), cm.highlightSpecialChars(), cm.history(), cm.drawSelection(), cm.indentOnInput(), cm.bracketMatching(), cm.closeBrackets(),
    cm.highlightActiveLine(), cm.highlightSelectionMatches(), cm.search({ top: matchMedia('(min-width:1250px)').matches }), cm.lintGutter(), cm.javascript(), cm.syntaxHighlighting(COLOURS), LOOK, cm.autocompletion({ override: [suggest] }),
    cm.EditorView.scrollMargins.of(() => ({ top: hooks.covered() })), cm.EditorState.phrases.of(phrases), cm.EditorState.tabSize.of(2), cm.EditorView.lineWrapping,
    cm.EditorView.contentAttributes.of({ 'aria-label': label, spellcheck: 'false', autocorrect: 'off', autocapitalize: 'off' }),
    // Tab indents. Who has no mouse leaves the field with Escape, then Tab; the editor sees to that.
    cm.keymap.of([...cm.closeBracketsKeymap, ...cm.defaultKeymap, ...cm.searchKeymap, ...cm.historyKeymap, ...cm.completionKeymap, ...cm.lintKeymap, cm.indentWithTab]),
    cm.EditorView.updateListener.of(u => { if (u.docChanged && !u.transactions.some(tr => tr.annotation(quiet))) hooks.changed(u.state.doc.toString()); }),
  ] });
  const view = new cm.EditorView({ state: was ?? make(text), parent: root, root });
  // Escape closes what is open in the editor, or lets Tab out; it does not close the tool.
  box.addEventListener('keydown', e => { if (e.key === 'Escape') e.stopPropagation(); });
  const doc = () => view.state.doc;
  return {
    text: () => doc().toString(),
    /** Another text altogether: nothing of the one before can be undone into it. */
    open(next) { view.setState(make(next)); view.scrollDOM.scrollTop = 0; },
    /** Changes made by the page, one step for "undo". `silent`: `changed` does not hear of it. */
    change(changes, { silent = false, select } = {}) { view.dispatch({ changes, ...(select && { selection: { anchor: select.from, head: select.to }, scrollIntoView: true }), userEvent: 'input', annotations: silent ? quiet.of(true) : [] }); },
    selection: () => view.state.selection.main,
    /** Marks a mistake, { line, column, said }, or none. */
    mark(problem) {
      const at = problem && problem.line <= doc().lines ? doc().line(problem.line) : null;
      const from = at ? Math.min(at.to, at.from + Math.max(0, (problem.column ?? 1) - 1)) : 0, word = at ? view.state.wordAt(from) : null;
      view.dispatch(cm.setDiagnostics(view.state, at ? [{ from: word?.from ?? Math.max(at.from, Math.min(from, at.to - 1)), to: word?.to ?? Math.min(at.to, from + 1), severity: 'error', message: problem.said }] : []));
    },
    show(line) { const at = doc().line(Math.min(line, doc().lines)); view.dispatch({ selection: { anchor: at.from + /^\s*/.exec(at.text)[0].length }, effects: cm.EditorView.scrollIntoView(at.from, { y: 'center' }) }); view.focus(); },
    find: () => { cm.openSearchPanel(view); },
    undo: () => cm.undo(view), redo: () => cm.redo(view),
    can: () => ({ undo: cm.undoDepth(view.state) > 0, redo: cm.redoDepth(view.state) > 0 }),
    focus: () => view.focus(),
    /** Selects everything: the next thing typed or pasted takes its place. */
    all() { view.dispatch({ selection: { anchor: 0, head: doc().length } }); view.focus(); },
    /** Ends it, and gives what another one can go on with. */
    close() { const { state } = view; view.destroy(); return state; },
  };
}
