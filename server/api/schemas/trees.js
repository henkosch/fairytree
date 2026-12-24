/* Several trees in one home, and how each of them looks. See index.js. */
import { KINDS, SIZES } from '../../../shared/trees/look.js';
import { READY } from '../../../shared/trees/ready.js';
import {
  NEW_STATE, NOT_SAVED, NOT_SIGNED_IN, OF_TREE, REFUSED,
  STATE_AND_ID, TREE_ID, UNKNOWN_TREE, refused,
} from './answers.js';

export const shared = [
  {
    $id: 'Tree',
    type: 'object',
    description: 'One of several trees, for a list of them.',
    required: ['id', 'name', 'real', 'timetable'],
    properties: {
      id: { type: 'string', description: 'The first tree is `1`.', pattern: TREE_ID },
      name: { type: 'string', description: 'Empty if nobody gave it one.' },
      strings: { type: 'integer', description: 'How many strings were set up.', minimum: 0 },
      leds: { type: 'integer', description: 'How many LEDs these have together.', minimum: 0 },
      real: { type: 'boolean', description: 'It has lights that are not simulated.' },
      timetable: { type: 'boolean', description: 'It has a timetable, switched on or not.' },
      failed: {
        type: 'boolean',
        description: 'It could not be opened; the log says why. Then `strings` and `leds` are missing.',
        const: true,
      },
    },
  },
  {
    $id: 'Look',
    type: 'object',
    description: "How the tree looks in everybody's picture. What nobody said is missing.",
    properties: {
      fir: { type: 'string', enum: KINDS, description: 'The kind of tree. `none`: the lights alone.' },
      baubles: { type: 'boolean', description: 'With baubles.' },
      table: { type: 'boolean', description: 'It stands on a table, as a small one may.' },
      height: {
        type: 'number',
        description: 'Metres from the lowest LED to the highest.',
        minimum: SIZES.height[0],
        maximum: SIZES.height[1],
      },
      width: {
        type: 'number',
        description: 'At the bottom, for a height of 1. Only a tree that was not measured gets wider by it.',
        minimum: SIZES.width[0],
        maximum: SIZES.width[1],
      },
    },
    examples: [{ fir: 'spruce', baubles: true, table: false, height: 1.5, width: 0.46 }],
  },
  {
    $id: 'TreeChoice',
    type: 'object',
    description: 'A sample tree. Numbers are kept within their range.',
    properties: {
      tree: {
        type: ['string', 'null'],
        enum: [...Object.keys(READY), 'own', null],
        description: 'One of the ready ones, or `own` for one made of the settings in `own`.',
      },
      own: {
        type: ['object', 'null'],
        description: 'With `tree: own`.',
        properties: {
          strings: { type: 'integer', description: '1 to 8.' },
          leds: { type: 'integer', description: 'On each string, 20 to 500.' },
          turns: { type: 'number', description: '1 to 30.' },
          width: { type: 'number', description: '0.2 to 1, for a height of 1.' },
          height: { type: 'number', description: '0.5 to 1.7 metres.' },
          from: { type: 'string', enum: ['top', 'bottom'], description: 'Where the first LED is.' },
          clockwise: { type: 'boolean', description: 'Seen from above.' },
          stacked: { type: 'boolean', description: 'One string above the other.' },
          regular: { type: 'boolean', description: 'A perfect spiral.' },
          seed: { type: 'integer', description: '1 to 9999.' },
        },
      },
      fir: {
        type: ['string', 'null'],
        enum: [...KINDS, null],
        description: 'Another kind of tree than the sample has.',
      },
      baubles: { type: 'boolean', description: 'Usually true.' },
      table: { type: ['boolean', 'null'], description: 'Whether it stands on a table. `null`: as the sample does.' },
    },
    examples: [{ tree: 'slim', baubles: true }],
  },
];

export const requests = {
  'POST /api/tree': {
    operationId: 'saveTree',
    tags: ['Trees'],
    summary: 'Adds a tree, gives one another name, or makes a sample of it',
    description: 'Without `id` a new tree; at most ten. The state in the answer is not that of the new tree, but ' +
      'of the one in `?tree`.',
    querystring: OF_TREE,
    body: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Of the tree that is changed.', pattern: TREE_ID, refusal: 'unknown tree' },
        name: { type: 'string', description: 'At most 60 letters are kept.' },
        sample: { $ref: 'TreeChoice#' },
      },
      examples: [{ name: 'Balcony', sample: { tree: 'slim' } }],
    },
    response: {
      200: STATE_AND_ID,
      400: refused({ 'unknown tree': 'There is no tree with this `id`.' }),
      401: NOT_SIGNED_IN,
      404: UNKNOWN_TREE,
      409: refused({
        'too many trees': 'there are ten.',
        'it has strings, or was measured': 'only an empty tree can become a sample.',
      }),
      500: refused({ failed: 'It could not be opened; the log says why.' }),
      507: NOT_SAVED,
      default: REFUSED,
    },
  },
  'POST /api/tree/remove': {
    operationId: 'removeTree',
    tags: ['Trees'],
    summary: 'Removes a tree',
    description: 'Its lights are given back (docs/contracts/player.md). Its folder stays. The first tree cannot be removed.',
    body: {
      type: 'object',
      refusal: 'unknown tree',
      required: ['id'],
      properties: { id: { type: 'string', description: 'Its id.', pattern: TREE_ID } },
      examples: [{ id: '2' }],
    },
    response: {
      200: { description: 'The state of the first tree.', $ref: 'State#' },
      400: refused({ 'unknown tree': 'There is no such tree, or it is the first one.' }),
      401: NOT_SIGNED_IN,
      507: NOT_SAVED,
      default: REFUSED,
    },
  },
  'POST /api/look': {
    operationId: 'setLook',
    tags: ['Trees'],
    summary: "Says how the tree looks in everybody's picture",
    description: 'Any of these, at least one. Numbers are kept within their range.',
    querystring: OF_TREE,
    body: {
      type: 'object',
      refusal: 'look',
      properties: {
        fir: { type: 'string', enum: KINDS, description: 'The kind of tree.' },
        baubles: { type: 'boolean', description: 'With baubles.' },
        table: { type: 'boolean', description: 'On a table.' },
        height: { type: 'number', description: 'Metres, 0.5 to 1.7.' },
        width: { type: 'number', description: 'For a height of 1, 0.2 to 1.' },
      },
      examples: [{ fir: 'spruce', height: 1.5 }],
    },
    response: {
      200: NEW_STATE,
      400: refused({ look: 'Nothing of it makes sense.' }),
      401: NOT_SIGNED_IN,
      404: UNKNOWN_TREE,
      507: NOT_SAVED,
      default: REFUSED,
    },
  },
};
