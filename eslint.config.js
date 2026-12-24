/* Few rules: those that find mistakes, and two for the eye. No formatter, for it
 * would pull the formulas of the effects apart. Run it with `npm run lint`. It
 * is only for whoever develops: an installation leaves it out (npm ci --omit=dev). */
const named = names => Object.fromEntries(names.split(/\s+/).map(name => [name, 'readonly']));

const EVERYWHERE = named('setImmediate WebSocket atob btoa console performance setTimeout clearTimeout setInterval clearInterval queueMicrotask structuredClone URL URLSearchParams TextEncoder TextDecoder AbortController AbortSignal fetch');
const NODE = named('process Buffer');
const BROWSER = named(`window self document location history navigator localStorage sessionStorage matchMedia getComputedStyle getSelection
  requestAnimationFrame cancelAnimationFrame addEventListener removeEventListener dispatchEvent postMessage innerWidth innerHeight devicePixelRatio scrollTo
  Blob File FileReader Image Worker MessageChannel MediaRecorder Event CustomEvent FocusEvent ResizeObserver IntersectionObserver MutationObserver
  HTMLElement Element Node DOMException crypto CSS onmessage isSecureContext AudioContext AudioWorkletNode CompressionStream DecompressionStream Response parent onerror confirm alert`);

const RULES = {
  'no-undef': 'error',
  'no-unused-vars': ['error', { args: 'after-used', caughtErrors: 'none', ignoreRestSiblings: true }],
  'no-shadow': ['error', { builtinGlobals: false }],
  'no-redeclare': 'error',
  'no-dupe-keys': 'error',
  'no-unreachable': 'error',
  'no-fallthrough': 'error',
  'no-self-assign': 'error',
  'no-const-assign': 'error',
  'no-import-assign': 'error',
  'no-loss-of-precision': 'error',
  'use-isnan': 'error',
  'valid-typeof': 'error',
  eqeqeq: 'error',
  'no-void': ['error', { allowAsStatement: true }],
  'prefer-const': ['error', { destructuring: 'all' }],
  'no-nested-ternary': 'error',
  'max-statements-per-line': ['error', { max: 1 }],
};

const NO_UNDEFINED = [
  "Identifier[name='undefined']",
  "BinaryExpression[left.operator='typeof'] > Literal[value='undefined']",
].map(selector => ({
  selector,
  message: 'Give it a default in the destructuring, or use shared/given.js; our own nothing is null.',
}));

export default [
  { ignores: ['frontend/vendor/**', 'data/**', 'node_modules/**', '.packages-*/**'] },
  { files: ['**/*.js'], languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: { ...EVERYWHERE } }, rules: RULES },
  // What may be left out is the business of shared/given.js. The tests may ask whether something is not there.
  { files: ['**/*.js'], ignores: ['shared/given.js', 'tests/**'], rules: { 'no-restricted-syntax': ['error', ...NO_UNDEFINED] } },
  { files: ['server.js', 'packaging/**', 'server/**', 'player/**', 'shared/node/**', 'tools/**', 'tests/**', 'eslint.config.js'], languageOptions: { globals: { ...NODE } } },
  { files: ['frontend/**', 'landing/**', 'tests/**', 'tools/**'], languageOptions: { globals: { ...BROWSER } } },
];
