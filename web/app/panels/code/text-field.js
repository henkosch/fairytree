/* The text field for code: CodeMirror, dressed like the page. It lives in a
 * shadow root, where it may bring its own styles without our policy having to
 * allow styles in general. */
import * as cm from '../../../vendor/codemirror/codemirror.js';
import { ALL, NAMES } from './lists.js';
import { argumentNames } from './meaning.js';
import { importing } from './source.js';
import { swatches } from './swatches.js';
import { COLOURS, LOOK } from './text-field-look.js';

/** Whom the field talks to. Its state outlives it (see close), and the next one goes on with it. */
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
 *   covered()                   how much of the window something else covers at the top
 *   stands({ top, bottom })     where in the window the line with the cursor is, after cursor() */
export function createTextField(box, { text, was, label, colourLabel, phrases, ...calls }) {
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
        swatches(colourLabel),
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
            u.view.requestMeasure({
              key: 'stands',
              read: view => view.coordsAtPos(view.state.selection.main.head),
              write: at => at && hooks.stands(at),
            });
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
