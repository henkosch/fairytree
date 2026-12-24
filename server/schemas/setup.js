/* Which lights hang on the tree. See index.js. */
import { ADDRESS, NOT_SAVED, NOT_SIGNED_IN, OF_TREE, REFUSED, TREE_ID, UNKNOWN_TREE, refused } from './answers.js';

/** The word for it, and why (refused in answers.js). */
const NOT_PLAYED = {
  'the lights are not played from here': 'the server was started with `--no-players`, or is still starting.',
};

export const shared = [
  {
    $id: 'Setup',
    type: 'object',
    description: 'What was set up, and what there is to set up lights with.',
    required: ['revision', 'strings', 'drivers', 'wound', 'measured', 'unmeasured'],
    properties: {
      revision: {
        type: 'string',
        description: 'Names this very state of the strings and the layout. Whoever saves sends it back, so ' +
          'nobody undoes the changes of others without knowing.',
      },
      strings: {
        type: 'array',
        description: 'The strings in their order. Empty before the first setup.',
        items: { $ref: 'SetupEntry#' },
        maxItems: 50,
      },
      drivers: {
        type: 'array',
        description: 'The kinds of lights that can be used on this computer.',
        items: { $ref: 'Driver#' },
      },
      wound: {
        anyOf: [{ $ref: 'Winding#' }, { type: 'null' }],
        description: 'The answers about the winding. `null`: nobody was asked.',
      },
      measured: { type: 'boolean', description: 'The layout was measured.' },
      unmeasured: {
        type: 'array',
        description: 'The numbers of the strings, from 0, that were not measured although the others were.',
        items: { type: 'integer', minimum: 0 },
      },
    },
    examples: [
      {
        revision: '1-my0rzpq0-1-2-333f4e16a4a1',
        strings: [
          { name: 'Lower string', driver: 'govee', address: '192.0.2.10', id: '11:22:33:44:55:66', leds: 200 },
          { name: 'Upper string', driver: 'govee', address: '192.0.2.11', id: '11:22:33:44:55:77', leds: 200 },
        ],
        drivers: [
          {
            id: 'govee',
            name: 'Govee',
            settings: [
              { key: 'address', label: 'IP address', required: true },
              { key: 'id', label: 'Device id' },
              { key: 'leds', label: 'Number of LEDs', required: true },
            ],
            silent: false,
            expert: false,
            help: {
              en: [
                'Open the Govee Home app and tap your lights.', 'Tap the gear in the top right corner.',
                'Switch on “LAN Control”. If it is not there, first update the lights in the app; some kinds do not have it at all.',
                'Wait half a minute, then search again.',
              ],
            },
          },
        ],
        wound: { turns: 9, from: 'top', stacked: true, clockwise: true },
        measured: false,
        unmeasured: [],
      },
    ],
  },
  {
    $id: 'SetupEntry',
    type: 'object',
    description: 'One string as it is kept. Besides these it has what its driver asks for (`settings` of the ' +
      'driver), such as `universe`.',
    required: ['name', 'driver'],
    properties: {
      name: { type: 'string', description: 'What its owner calls it. May be empty.', maxLength: 60 },
      driver: { type: 'string', description: 'The id of a driver.' },
      address: {
        type: 'string',
        description: 'Its IP address or name in the home network. A string that is lost is looked for by its `id`, and this follows.',
        pattern: ADDRESS,
      },
      id: { type: 'string', description: 'What the lights call themselves.', maxLength: 200 },
      leds: { type: 'integer', description: 'How many LEDs it has.', minimum: 1, maximum: 2000 },
      raw: {
        type: 'boolean',
        description: 'It gets its colours without any correction, for measuring the LEDs.',
        const: true,
      },
    },
    additionalProperties: { anyOf: [{ type: 'number' }, { type: 'string' }] },
    examples: [
      { name: 'Lower string', driver: 'govee', address: '192.0.2.10', id: '11:22:33:44:55:66', leds: 200 },
    ],
  },
  {
    $id: 'WantedEntry',
    type: 'object',
    description: 'One string to be set up. Besides these it has what its driver asks for. Whatever else is in it ' +
      'is left out.',
    required: ['driver'],
    properties: {
      driver: { type: 'string', description: 'The id of a driver.' },
      name: { type: 'string', description: 'What its owner calls it. At most 60 letters are kept.' },
      address: { type: 'string', description: 'Its IP address or name in the home network.', pattern: ADDRESS },
      id: { type: 'string', description: 'What the lights call themselves.', maxLength: 200 },
      leds: { type: 'integer', description: 'How many LEDs it has.', minimum: 1, maximum: 2000 },
      raw: { type: 'boolean', description: 'No correction of the colours.' },
      move: {
        type: 'boolean',
        description: 'Takes the string from the other tree on which it hangs. Without it that is refused with ' +
          '`elsewhere`.',
      },
    },
    additionalProperties: true,
    examples: [
      { name: 'Lower string', driver: 'govee', address: '192.0.2.10', id: '11:22:33:44:55:66', leds: 200 },
    ],
  },
  {
    $id: 'Driver',
    type: 'object',
    description: 'One kind of lights.',
    required: ['id', 'name', 'settings', 'help', 'silent', 'expert'],
    properties: {
      id: { type: 'string', description: 'Its id.' },
      name: { $ref: 'Label#' },
      settings: {
        type: 'array',
        description: 'What has to be known of a string of this kind.',
        items: { $ref: 'DriverSetting#' },
      },
      help: {
        type: 'object',
        description: 'What to do so that the lights can be found: the steps, by language.',
        additionalProperties: { type: 'array', items: { type: 'string' } },
      },
      silent: { type: 'boolean', description: 'These lights never answer: nobody can wait for them.' },
      expert: { type: 'boolean', description: 'One has to know something of the protocol. These come last.' },
      missing: {
        description: 'What this computer lacks for these lights. Missing if it lacks nothing.',
        $ref: 'Texts#',
      },
    },
  },
  {
    $id: 'DriverSetting',
    type: 'object',
    description: 'One question about a string.',
    required: ['key', 'label'],
    properties: {
      key: { type: 'string', description: 'Its name in the entry.' },
      label: { $ref: 'Label#' },
      required: { type: 'boolean', description: 'It cannot be left empty.' },
      from: { type: 'integer', description: 'A whole number, at least this.' },
      to: { type: 'integer', description: 'And at most this.' },
      choices: {
        type: 'array',
        description: 'It is one of these.',
        items: { anyOf: [{ type: 'string' }, { type: 'number' }] },
      },
      preset: { description: 'What it is if nothing is said.', anyOf: [{ type: 'string' }, { type: 'number' }] },
      note: { $ref: 'Label#' },
      rare: { type: 'boolean', description: 'Nearly nobody needs it.' },
    },
  },
  {
    $id: 'Label',
    description: 'A text, or one for each language. English is always there.',
    anyOf: [{ type: 'string' }, { $ref: 'Texts#' }],
    examples: ['Number of LEDs'],
  },
  {
    $id: 'FoundLights',
    type: 'object',
    description: 'Lights on the network.',
    required: ['found', 'port_taken'],
    properties: {
      found: {
        type: 'array',
        description: 'Those that answered.',
        items: {
          type: 'object',
          description: 'One string. Besides these it has other settings that the lights told, such as `universe`.',
          required: ['driver', 'address'],
          properties: {
            driver: { type: 'string', description: 'The driver that found it.' },
            id: { type: 'string', description: 'What the lights call themselves.' },
            name: { type: 'string', description: 'What they are called.' },
            address: { type: 'string', description: 'Where they are.' },
            leds: { type: ['integer', 'null'], description: 'How many LEDs. `null` if the lights do not say.' },
            tree: {
              type: 'string',
              description: 'The id of the other tree on which it hangs already.',
              pattern: TREE_ID,
            },
          },
          additionalProperties: { anyOf: [{ type: 'number' }, { type: 'string' }, { type: 'null' }] },
        },
      },
      port_taken: {
        type: 'boolean',
        description: 'Another program on this computer gets the answers of some lights.',
      },
    },
    examples: [
      {
        found: [
          { driver: 'govee', id: '11:22:33:44:55:66', name: 'Govee H80C4', address: '192.0.2.10', leds: 200 },
        ],
        port_taken: false,
      },
    ],
  },
  {
    $id: 'LightMaps',
    type: 'object',
    description: 'Which strings know themselves where their LEDs are. Strings count from 0.',
    required: ['known', 'flat'],
    properties: {
      known: { type: 'array', description: 'Those that do.', items: { type: 'integer', minimum: 0 } },
      flat: {
        type: 'array',
        description: 'Those that were only measured from one side, which does not help.',
        items: { type: 'integer', minimum: 0 },
      },
    },
    examples: [{ known: [0], flat: [1] }],
  },
  {
    $id: 'RefusedString',
    type: 'object',
    description: 'What was wrong with the strings.',
    required: ['error'],
    properties: {
      error: {
        type: 'string',
        enum: ['string', 'strings', 'too many LEDs'],
        description: '`string`: one of them cannot be used, see the rest. `strings`: this is no list, or more ' +
          'than 50. `too many LEDs`: more than 5000 together.',
      },
      string: {
        type: 'integer',
        description: 'The number of the string, from 0. Only if a list was sent.',
        minimum: 0,
      },
      key: {
        type: ['string', 'null'],
        description: 'The setting that is wrong; or `twice` (it is in the list twice), `overlaps` (another ' +
          'string writes to the same part of the controller), `elsewhere` (it hangs on another tree). `null` if ' +
          'the driver did not say.',
      },
      reason: { type: 'string', description: 'What is wrong, in English.' },
      tree: {
        type: 'string',
        description: 'With `elsewhere`, and with `overlaps` if the other string is not in the list: the id of ' +
          'that tree.',
        pattern: TREE_ID,
      },
    },
    examples: [{ error: 'string', string: 1, key: 'twice', reason: 'it is in the list twice' }],
  },
  {
    $id: 'SetupConflict',
    type: 'object',
    description: 'It does not fit what there is.',
    required: ['error'],
    properties: {
      error: {
        type: 'string',
        enum: ['changed meanwhile', 'measured', 'no map', 'no answer', 'the lights are not played from here'],
        description: '`changed meanwhile`: the strings or the layout are others since that `revision`. ' +
          '`measured`: it would replace a layout that somebody measured, so it takes `anew: true`. `no map`: no ' +
          'lights know where they are. `no answer`: the string does not answer. The last one: the server was ' +
          'started with `--no-players`, or is still starting.',
      },
      now: { description: 'What there is, with `changed meanwhile` and `measured`.', $ref: 'Setup#' },
    },
    examples: [{ error: 'the lights are not played from here' }],
  },
];

export const requests = {
  'GET /api/setup': {
    operationId: 'getSetup',
    tags: ['Setup'],
    summary: 'Tells which lights were set up, and which kinds there are',
    querystring: OF_TREE,
    response: {
      200: { description: 'The setup.', $ref: 'Setup#' },
      401: NOT_SIGNED_IN,
      404: UNKNOWN_TREE,
      default: REFUSED,
    },
  },
  'POST /api/setup': {
    operationId: 'saveSetup',
    tags: ['Setup'],
    summary: 'Puts strings on the tree',
    description: 'All strings, in their order, in place of those there are. The answer comes when they play. ' +
      'With `wound` the layout is made anew from it, without it every string keeps its LEDs where they are.',
    querystring: OF_TREE,
    body: {
      type: 'object',
      required: ['revision', 'strings'],
      properties: {
        revision: { type: 'string', description: 'As the last answer said it.' },
        strings: {
          type: 'array',
          description: 'An empty list takes all lights off.',
          items: { $ref: 'WantedEntry#' },
          maxItems: 50,
        },
        wound: { $ref: 'Winding#' },
        anew: {
          type: 'boolean',
          description: 'Replaces also a layout that somebody measured, which takes ten minutes.',
        },
      },
      examples: [
        {
          revision: '1-my0rzpq0-0-0-74234e98afe7',
          strings: [
            { name: 'Lower string', driver: 'govee', address: '192.0.2.10', id: '11:22:33:44:55:66', leds: 200 },
          ],
          wound: { turns: 9, from: 'top', stacked: true, clockwise: true },
        },
      ],
    },
    response: {
      200: { description: 'The setup as it is now.', $ref: 'Setup#' },
      400: { description: 'One of the strings cannot be used, or all together cannot.', $ref: 'RefusedString#' },
      401: NOT_SIGNED_IN,
      404: UNKNOWN_TREE,
      409: {
        description: 'Somebody else was faster, a measured layout would be lost, or no lights are played from here.',
        $ref: 'SetupConflict#',
      },
      507: NOT_SAVED,
      default: REFUSED,
    },
  },
  'GET /api/setup/maps': {
    operationId: 'getLightMaps',
    tags: ['Setup'],
    summary: 'Asks the lights whether they know where their LEDs are',
    description: 'Some do, if somebody measured them with the app of the lights. It may take some seconds.',
    querystring: OF_TREE,
    response: {
      200: { description: 'Which ones know it.', $ref: 'LightMaps#' },
      401: NOT_SIGNED_IN,
      404: UNKNOWN_TREE,
      409: refused(NOT_PLAYED),
      default: REFUSED,
    },
  },
  'POST /api/setup/maps': {
    operationId: 'useLightMaps',
    tags: ['Setup'],
    summary: 'Puts the LEDs where the lights say they are',
    description: 'For all strings that are `known`; the others stay where they are.',
    querystring: OF_TREE,
    body: {
      type: 'object',
      required: ['revision'],
      properties: {
        revision: { type: 'string', description: 'As the last answer of `/api/setup` said it.' },
        anew: { type: 'boolean', description: 'Replaces also what somebody measured.' },
      },
      examples: [{ revision: '1-my0rzpq0-1-2-333f4e16a4a1' }],
    },
    response: {
      200: { description: 'The setup as it is now.', $ref: 'Setup#' },
      401: NOT_SIGNED_IN,
      404: UNKNOWN_TREE,
      409: {
        description: 'Somebody else was faster, a measured layout would be lost, or there is nothing to take.',
        $ref: 'SetupConflict#',
      },
      507: NOT_SAVED,
      default: REFUSED,
    },
  },
  'POST /api/setup/search': {
    operationId: 'searchLights',
    tags: ['Setup'],
    summary: 'Looks for lights on the network',
    description: 'Everywhere, which takes three seconds, or only at one address.',
    querystring: OF_TREE,
    body: {
      type: 'object',
      properties: {
        address: { type: 'string', description: 'An IP address, or the name of a device.', pattern: ADDRESS },
      },
      examples: [{}, { address: '192.0.2.10' }],
    },
    response: {
      200: { description: 'What was found.', $ref: 'FoundLights#' },
      400: refused({ address: 'There is nothing with this address or name, or it is not in a home network.' }),
      401: NOT_SIGNED_IN,
      404: UNKNOWN_TREE,
      409: refused(NOT_PLAYED),
      default: REFUSED,
    },
  },
  'POST /api/setup/blink': {
    operationId: 'blinkString',
    tags: ['Setup'],
    summary: 'Lets a string blink for four seconds, so its owner sees which one it is',
    description: 'Also one that was not saved yet.',
    querystring: OF_TREE,
    body: {
      $ref: 'WantedEntry#',
      examples: [
        { name: 'Lower string', driver: 'govee', address: '192.0.2.10', id: '11:22:33:44:55:66', leds: 200 },
      ],
    },
    response: {
      200: { description: 'It blinks.', $ref: 'Ok#' },
      400: {
        description: 'The entry cannot be used.',
        $ref: 'RefusedString#',
        examples: [{ error: 'string', key: 'address', reason: 'address is missing' }],
      },
      401: NOT_SIGNED_IN,
      404: UNKNOWN_TREE,
      409: refused({
        'no answer': 'the string does not answer.',
        ...NOT_PLAYED,
      }),
      default: REFUSED,
    },
  },
};
