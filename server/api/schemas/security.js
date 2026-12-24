/* The password of the page. See index.js. */
import { SHORTEST } from '../../../shared/password.js';
import { NOT_SAVED, NOT_SIGNED_IN, OF_TREE, REFUSED, UNKNOWN_TREE, refused } from './answers.js';

const PAGE = { 'text/html': { schema: { type: 'string' } } };
const SIGNED_IN = {
  type: 'string',
  description: 'Signs this browser in; without a password (`null`) it takes the cookie away. `Secure` is added if the ' +
    'browser came over https, through a proxy.',
  examples: ['tree=1829605240.EXAMPLE; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000'],
};
const SIGNED_OUT = {
  type: 'string',
  description: 'Takes the cookie away.',
  examples: ['tree=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0'],
};
const TO_THE_PAGE = {
  description: 'Signed in, or there is no password: on to the page.',
  type: 'null',
  headers: {
    Location: { type: 'string', description: 'Relative, so it works behind a proxy.', examples: ['./'] },
    'Set-Cookie': SIGNED_IN,
  },
};
const NO_SIGN_IN = {
  description: 'The settings cannot be read, so nobody can sign in. The page says how to repair that.',
  content: PAGE,
};

export const requests = {
  'POST /api/password': {
    operationId: 'setPassword',
    tags: ['Security'],
    summary: 'Sets the password of the page, or takes it away',
    description: 'Signs out everybody but who asked. All answers of `/api/stream` end.',
    querystring: OF_TREE,
    body: {
      type: 'object',
      refusal: `at least ${SHORTEST} characters, or null for none`,
      required: ['password'],
      properties: { password: { type: ['string', 'null'], description: '`null` for none.', minLength: SHORTEST } },
      examples: [{ password: 'a sample password' }],
    },
    response: {
      200: { description: 'The new state of the tree.', headers: { 'Set-Cookie': SIGNED_IN }, $ref: 'State#' },
      400: refused({ 'at least 8 characters, or null for none': 'It is neither.' }),
      401: NOT_SIGNED_IN,
      404: UNKNOWN_TREE,
      507: NOT_SAVED,
      default: REFUSED,
    },
  },
  'POST /api/sign-out': {
    operationId: 'signOut',
    tags: ['Security'],
    summary: 'Signs this browser out',
    response: {
      200: { description: 'The cookie is taken away.', headers: { 'Set-Cookie': SIGNED_OUT }, $ref: 'Ok#' },
      401: NOT_SIGNED_IN,
      default: REFUSED,
    },
  },
  'GET /sign-in': {
    operationId: 'showSignIn',
    tags: ['Security'],
    summary: 'Shows the page that asks for the password',
    description: 'The same page comes in place of every other one as long as nobody has signed in.',
    security: [],
    response: {
      303: TO_THE_PAGE,
      401: { description: 'The page with the form.', content: PAGE },
      503: NO_SIGN_IN,
      default: REFUSED,
    },
  },
  'POST /sign-in': {
    operationId: 'signIn',
    tags: ['Security'],
    summary: 'Signs a browser in for a year',
    security: [],
    body: {
      content: {
        'application/x-www-form-urlencoded': {
          schema: {
            type: 'object',
            required: ['password'],
            properties: { password: { type: 'string', description: 'The password of the page.' } },
            examples: [{ password: 'a sample password' }],
          },
        },
      },
    },
    response: {
      303: TO_THE_PAGE,
      401: {
        description: 'It is wrong: the page with the form again.',
        content: PAGE,
      },
      429: {
        description: 'Too many wrong ones from this address, and it has to wait, up to a minute. The page says ' +
          'how long.',
        content: PAGE,
      },
      503: NO_SIGN_IN,
      default: REFUSED,
    },
  },
};
