/* What Chrome, Firefox and Safari say about the same mistake, for problems.test.js:
 * [what it is (a key of code.wrong), what is named in it, their messages]. */
export const MISTAKES = [
  ['unknown', 'foo', ['foo is not defined', "Can't find variable: foo"]],
  ['not_imported', 'glow', ['glow is not defined', "Can't find variable: glow"]],
  [
    'of_nothing',
    'x',
    [
      "Cannot read properties of undefined (reading 'x')",
      'can\'t access property "x", L.a is undefined',
      "undefined is not an object (evaluating 'L.a.x')",
    ],
  ],
  ['no_function', 'foo', ['foo is not a function', "foo is not a function. (In 'foo()', 'foo' is undefined)"]],
  [
    'no_export_named',
    'glwo',
    [
      "The requested module 'blob:null/1' does not provide an export named 'glwo'",
      "The requested module 'blob:null/1' doesn't provide an export named: 'glwo'",
      "Importing binding name 'glwo' is not found.",
    ],
  ],
  [
    'twice',
    'a',
    [
      "Identifier 'a' has already been declared",
      'redeclaration of const a',
      "Cannot declare a const variable twice: 'a'.",
    ],
  ],
  [
    'constant',
    '',
    [
      'Assignment to constant variable.',
      "invalid assignment to const 'a'",
      'Attempted to assign to readonly property.',
    ],
  ],
  ['deep', '', ['Maximum call stack size exceeded', 'too much recursion', 'Maximum call stack size exceeded.']],
  ['end', '', ['Unexpected end of input', 'missing } after function body']],
  ['bracket', '', ['missing ) after argument list', "Unexpected token ')'"]],
  ['text', '', ['Invalid or unexpected token', "'' string literal contains an unescaped line break", 'Unexpected EOF']],
  [
    'token',
    '',
    [
      "Unexpected token ']'",
      "Unexpected identifier 'b'",
      "expected expression, got ']'",
      "Unexpected token ']'. Expected an expression.",
    ],
  ],
];
