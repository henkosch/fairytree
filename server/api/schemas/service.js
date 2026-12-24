/* For whoever looks after the program. See index.js. */
import { NOT_SIGNED_IN, REFUSED } from './answers.js';

export const shared = [
  {
    $id: 'Health',
    type: 'object',
    description: 'Whether the settings can be read.',
    required: ['ok'],
    properties: { ok: { type: 'boolean', description: 'It is well.' } },
  },
];

export const requests = {
  'GET /api/health': {
    operationId: 'getHealth',
    tags: ['Service'],
    summary: 'Tells whether the program is well',
    description: 'It needs no password and says nothing about the tree: for Docker. As an app of Home Assistant ' +
      'that is not opened to the home network this is all that others on the same computer get.',
    security: [],
    response: {
      200: { description: 'It is well.', $ref: 'Health#', examples: [{ ok: true }] },
      503: { description: 'The settings cannot be read.', $ref: 'Health#', examples: [{ ok: false }] },
    },
  },
  'GET /api/log': {
    operationId: 'getLog',
    tags: ['Service'],
    summary: 'Gets the recent log, for a bug report',
    response: {
      200: {
        description: 'Lines of text. Addresses and ids of devices are not in it.',
        content: {
          'text/plain': {
            schema: {
              type: 'string',
              examples: [
                
                'version 1.0.0, Node v24.18.0, Linux 6.6.31 aarch64\n\n2026-12-24 00:40:35 show candles\n2026-12-24 00:40:35 [string 1] playing candles\n',
              ],
            },
          },
        },
      },
      401: NOT_SIGNED_IN,
      default: REFUSED,
    },
  },
};
