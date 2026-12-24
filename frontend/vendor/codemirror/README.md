# CodeMirror 6

The editor of the effect editor (`frontend/panels/code/editor.js`), by Marijn Haverbeke and others, MIT licence: `LICENSE`. The page loads it only when somebody opens that tool.

`codemirror.js` is one file made of these packages, unchanged, and what they need (`@codemirror/streamparser`, `@lezer/common`, `@lezer/lr`, `@marijn/find-cluster-break`, `crelt`, `style-mod`, `w3c-keyname`, all by the same author and under the same licence):

- @codemirror/autocomplete 6.20.4
- @codemirror/commands 6.11.2
- @codemirror/lang-javascript 6.2.5
- @codemirror/language 6.13.1
- @codemirror/lint 6.9.8
- @codemirror/search 6.7.3
- @codemirror/state 6.7.6
- @codemirror/view 6.44.4
- @lezer/highlight 1.2.5
- @lezer/javascript 1.5.8

To make it again, in an empty folder:

    npm install --ignore-scripts @codemirror/autocomplete@6.20.4 @codemirror/commands@6.11.2 @codemirror/lang-javascript@6.2.5 @codemirror/language@6.13.1 @codemirror/lint@6.9.8 @codemirror/search@6.7.3 @codemirror/state@6.7.6 @codemirror/streamparser@6.0.0 @codemirror/view@6.44.4 @lezer/common@1.5.7 @lezer/highlight@1.2.5 @lezer/javascript@1.5.8 @lezer/lr@1.4.14 @marijn/find-cluster-break@1.0.4 crelt@1.0.7 esbuild@0.28.2 style-mod@4.1.5 w3c-keyname@2.2.8
    npx esbuild entry.js --bundle --minify --format=esm --target=es2022 --legal-comments=none --charset=utf8 --outfile=codemirror.js

with this `entry.js`:

```js
export { Annotation, EditorState, StateEffect, StateField } from '@codemirror/state';
export { Decoration, EditorView, ViewPlugin, WidgetType, drawSelection, highlightActiveLine, highlightActiveLineGutter, highlightSpecialChars, hoverTooltip, keymap, lineNumbers, showTooltip, tooltips } from '@codemirror/view';
export { defaultKeymap, history, historyKeymap, indentWithTab, redo, redoDepth, undo, undoDepth } from '@codemirror/commands';
export { HighlightStyle, bracketMatching, indentOnInput, syntaxHighlighting, syntaxTree } from '@codemirror/language';
export { javascript, javascriptLanguage } from '@codemirror/lang-javascript';
export { autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap, completionStatus, snippet, startCompletion } from '@codemirror/autocomplete';
export { highlightSelectionMatches, openSearchPanel, search, searchKeymap } from '@codemirror/search';
export { lintGutter, lintKeymap, setDiagnostics } from '@codemirror/lint';
export { tags } from '@lezer/highlight';
```
