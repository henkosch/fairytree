/* What many requests have in common: the tree they are about, and the answers that come again and again. */

export const TREE_ID = '^[1-9][0-9]{0,3}$';
/** An IP address or a name, as trees/string-entries.js takes it. */
export const ADDRESS = '^[\\w.:-]{1,100}$';
/** What a page calls itself. It proves nothing. */
export const PAGE_ID = '^[\\w-]{1,40}$';

// ------------------------------------------------------------ which tree
export const TREE = {
  tree: {
    type: 'string',
    pattern: TREE_ID,
    default: '1',
    description: 'The id of the tree that is meant. Without it the first one.',
  },
};
export const ALL = {
  all: {
    type: 'string',
    description: 'All trees do it, in step; the answer is still about the one in `tree`. It counts if it is there at ' +
      'all, whatever its value: `all=false`, too.',
  },
};
/** The usual question behind the address. */
export const OF_TREE = { type: 'object', properties: TREE };

// ------------------------------------------------------------ the answers
export const shared = [
  {
    $id: 'Error',
    type: 'object',
    description: 'What every refused request is answered with. `error` is a word or a short sentence in English, for ' +
      'programs and for the log; the page has its own texts for people.',
    required: ['error'],
    properties: { error: { type: 'string', description: 'What was wrong.' } },
    examples: [{ error: 'unknown effect' }],
  },
  {
    $id: 'Ok',
    type: 'object',
    description: 'It was done, and there is nothing more to say.',
    required: ['ok'],
    properties: { ok: { type: 'boolean', description: 'Always true.', const: true } },
    examples: [{ ok: true }],
  },
];

export const NEW_STATE = { description: 'The new state of the tree.', $ref: 'State#' };
export const STATE_AND_ID = { description: 'The new state of the tree, with the id in `saved`.', $ref: 'State#' };

/** A refusal with one of these words, each with the reason for it: { 'unknown effect': 'there is no such show.' } */
export function refused(words) {
  const all = Object.entries(words), [[only, why]] = all;
  const description = all.length === 1
    ? `${why} (\`${only}\`)`
    : all.map(([word, reason]) => `\`${word}\`: ${reason}`).join(' ');
  return { description, $ref: 'Error#', examples: Object.keys(words).map(error => ({ error })) };
}
export const NOT_SIGNED_IN = refused({ 'sign in first': 'A password is set, and this is no valid cookie.' });
export const UNKNOWN_TREE = refused({ 'unknown tree': 'There is no tree with the id in `tree`.' });
export const NOT_SAVED = refused({
  'not saved': 'It could not be kept, because the disk is full or another program holds the file. Then everything is as ' +
    'before, but for a darker brightness and "never flash", which hold until the next start; `unsaved` in the state says ' +
    'so of the brightness.',
});
/** Any other status. */
export const REFUSED = {
  description: 'What can happen to any request: see "What is refused" at the top.',
  $ref: 'Error#',
  examples: [{ error: 'asked from another website' }],
};
