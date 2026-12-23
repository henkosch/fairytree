/* A program as the editor's parser reads it, also while it is half typed: a tree of
 * nodes, each { name, from, to, parent, firstChild, nextSibling }. The parser is
 * large, so it is fetched only when somebody opens the editor.
 */
let javascript = null;
/** Fetches the parser. Without it nothing that reads programs works. */
export async function loadParser() {
  ({ javascriptLanguage: javascript } = await import('../../../vendor/codemirror/codemirror.js'));
}
/** The top of the tree. */
export const parse = text => javascript.parser.parse(text).topNode;
export function children(node) {
  const out = [];
  for (let child = node?.firstChild; child; child = child.nextSibling) out.push(child);
  return out;
}
/** The node, and everything in it. */
export function* all(node) {
  yield node;
  for (const child of children(node)) yield* all(child);
}
export const textOf = (text, node) => text.slice(node.from, node.to);
export const lineOf = (text, node) => text.slice(0, node.from).split('\n').length;
/** { line, column }, both from 1, as browsers count them. */
export const positionOf = (text, node) => ({
  line: lineOf(text, node),
  column: node.from - text.lastIndexOf('\n', node.from - 1),
});
