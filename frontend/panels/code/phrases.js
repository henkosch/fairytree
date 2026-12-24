/* What the editor of others (frontend/vendor/codemirror) says by itself, in our words. */
export const PHRASES = [
  'Find',
  'Replace',
  'next',
  'previous',
  'all',
  'match case',
  'regexp',
  'by word',
  'replace',
  'replace all',
  'close',
  'current match',
  'on line',
  'replaced $ matches',
  'replaced match on line $',
  'Completions',
  'Diagnostics',
  'No diagnostics',
  'Control character',
];
/** The name of a phrase in shared/locales, code.js: "replaced $ matches" is `replaced_matches`. */
export const keyOf = phrase =>
  phrase
    .replace(/ \$|\$ /g, '')
    .replace(/\W/g, '_')
    .toLowerCase();
/** As the editor wants them: phrase -> translation. */
export const phrasesIn = t => Object.fromEntries(PHRASES.map(phrase => [phrase, t(`code.editor.${keyOf(phrase)}`)]));
