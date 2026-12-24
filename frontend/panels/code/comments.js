/* The comments of our lessons and examples in the language of the page. They are
 * written in English; the others are in locales/LANGUAGE/comments.js, by the English sentence.
 */
import { parse } from './syntax.js';

/** The comments of a text, each as one sentence: [{ from, to, said, indent, kind }]. Lines that follow each other
 * belong together. */
export function commentsOf(text, top = parse(text)) {
  const out = [];
  top.cursor().iterate(({ name, from, to }) => {
    if (name !== 'LineComment' && name !== 'BlockComment') return;
    const start = text.lastIndexOf('\n', from - 1) + 1;
    const indent = text.slice(start, from);
    const alone = !indent.trim();
    const last = out.at(-1);
    const said = text
      .slice(from, to)
      .replace(/^\/\*\*?|\*\/$/g, '')
      .replace(/^\s*(\/\/|\*(?!\/))/gm, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (
      name === 'LineComment' &&
      alone &&
      last?.kind === 'lines' &&
      last.indent === indent &&
      text.slice(last.to, start).trim() === '' &&
      !text.slice(last.to, start).slice(1).includes('\n')
    ) {
      last.to = to;
      last.said += ' ' + said;
      return;
    }
    const line = alone ? 'lines' : 'beside';
    out.push({ from, to, said, indent: alone ? indent : '', kind: name === 'BlockComment' ? 'block' : line });
  });
  return out;
}
const WIDTH = 78;
function wrapped(words, width) {
  const lines = [''];
  for (const word of words.split(' ')) {
    if (lines.at(-1) && lines.at(-1).length + word.length >= width) lines.push('');
    lines[lines.length - 1] += (lines.at(-1) ? ' ' : '') + word;
  }
  return lines;
}
/** The text with its comments in another language: `sentences` has them by the English ones. */
export function translated(text, sentences) {
  let out = text;
  for (const { from, to, said, indent, kind } of commentsOf(text).reverse()) {
    if (!Object.hasOwn(sentences, said)) continue;
    const lines = kind === 'beside' ? [sentences[said]] : wrapped(sentences[said], WIDTH - indent.length);
    out =
      out.slice(0, from) +
      (kind === 'block' ? `/** ${lines.join(`\n${indent} * `)} */` : lines.map(l => '// ' + l).join('\n' + indent)) +
      out.slice(to);
  }
  return out;
}
