/* The connection by way of an MQTT broker. See index.js. */
import { LANGUAGES } from '../../home-assistant/names.js';
import { NOWHERE, SHORT, DEAF } from '../../home-assistant/mqtt/client.js';
import { WHY } from '../../home-assistant/mqtt/connection.js';
import { NOT_SAVED, NOT_SIGNED_IN, REFUSED, refused } from './answers.js';

export const shared = [
  {
    $id: 'HomeAssistant',
    type: 'object',
    description: 'The connection to an MQTT broker, by which Home Assistant knows the trees.',
    required: [
      'on', 'automatic', 'can_be_automatic', 'address', 'port', 'tls', 'name', 'language', 'has_password', 'connected',
      'why', 'topics',
    ],
    properties: {
      on: { type: 'boolean', description: 'It is switched on.' },
      automatic: {
        type: 'boolean',
        description: 'Home Assistant itself says where its broker is and lets us in. Then nothing of the address ' +
          'up to the name is used.',
      },
      can_be_automatic: {
        type: 'boolean',
        description: 'That is possible: the program runs as an app of Home Assistant.',
      },
      address: { type: 'string', description: 'Of the broker. Empty until somebody gives one.' },
      port: { type: 'integer', description: 'Of the broker.', minimum: 1, maximum: 65535 },
      tls: { type: 'boolean', description: 'Encrypted.' },
      name: { type: 'string', description: 'With which we sign in there. Empty: without one.', maxLength: 200 },
      language: { type: 'string', enum: LANGUAGES, description: 'In which the shows are called there.' },
      has_password: {
        type: 'boolean',
        description: 'There is a password for the broker. The password itself is never told.',
      },
      connected: { type: 'boolean', description: 'The connection is there.' },
      why: {
        type: ['string', 'null'],
        enum: [null, ...Object.values(WHY), NOWHERE, SHORT, DEAF],
        description: 'Why there is no connection. `null` if there is one, or nobody knows yet. `nobody`: nobody ' +
          'answers at that address. `no_broker`: a computer does, but nothing is at that port. `strange`: ' +
          'something is there that is no broker. `nowhere`: Home Assistant knows of no broker. `short`: it ends ' +
          'at once, again and again. `deaf` comes with `connected`: the broker does not let us read.',
      },
      topics: { type: 'string', description: 'What all topics of this home begin with.' },
    },
    examples: [
      {
        on: true,
        automatic: false,
        can_be_automatic: false,
        address: '192.0.2.20',
        port: 1883,
        tls: false,
        name: 'tree',
        language: 'en',
        has_password: true,
        connected: true,
        why: null,
        topics: 'magic-fairy-tree/8a125cd9',
      },
    ],
  },
];

export const requests = {
  'GET /api/mqtt': {
    operationId: 'getHomeAssistant',
    tags: ['Home Assistant'],
    summary: 'Tells how the connection to the broker is',
    response: {
      200: { description: 'The connection.', $ref: 'HomeAssistant#' },
      401: NOT_SIGNED_IN,
      default: REFUSED,
    },
  },
  'POST /api/mqtt': {
    operationId: 'setHomeAssistant',
    tags: ['Home Assistant'],
    summary: 'Changes the connection to the broker, or switches it',
    description: 'Any of these. The answer comes before the connection is there: ask again for `connected` and `why`.',
    body: {
      type: 'object',
      properties: {
        on: { type: 'boolean', description: 'Whether to connect.' },
        automatic: { type: 'boolean', description: 'Only as an app of Home Assistant.' },
        address: {
          type: 'string',
          description: 'Of the broker: an IP address or a name. Needed to switch it on, unless it is automatic.',
          pattern: '^[\\w.:-]{0,100}$',
        },
        port: { type: 'integer', description: 'Usually 1883.', minimum: 1, maximum: 65535 },
        tls: { type: 'boolean', description: 'Encrypted.' },
        name: { type: 'string', description: 'With which to sign in there.', maxLength: 200 },
        password: {
          type: ['string', 'null'],
          description: 'Of the broker. `null` takes it away. With another `address`, `port` or `tls` it has to ' +
            'be given again.',
          maxLength: 200,
        },
        language: { type: 'string', enum: LANGUAGES, description: 'In which the shows are called there.' },
      },
      examples: [{ on: true, address: '192.0.2.20', name: 'tree', password: 'example' }],
    },
    response: {
      200: { description: 'The connection.', $ref: 'HomeAssistant#' },
      400: refused({
        port: 'this setting cannot be that. The word is the name of the setting, such as `address` or `name`.',
        'password again': 'with another `address`, `port` or `tls` the password has to be given again.',
      }),
      401: NOT_SIGNED_IN,
      409: refused({
        'the lights are not played from here': 'the server was started with `--no-players`, or is still starting.',
      }),
      507: NOT_SAVED,
      default: REFUSED,
    },
  },
};
