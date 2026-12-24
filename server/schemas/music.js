/* Following a separate microphone device, and pictures of other light programs. See index.js. */
import { MUSIC_EFFECTS } from '../../effects/music/index.js';
import { NEW_STATE, NOT_SAVED, NOT_SIGNED_IN, OF_TREE, REFUSED, UNKNOWN_TREE, refused } from './answers.js';

const MUSIC_IDS = MUSIC_EFFECTS.map(({ id }) => id);

export const shared = [
  {
    $id: 'MusicMode',
    type: 'object',
    description: 'Whether the tree follows a separate microphone device by itself, and what comes of it.',
    required: [
      'on', 'effect', 'sensitivity', 'device', 'devices', 'trouble', 'from', 'hears', 'shown', 'why', 'ended',
    ],
    properties: {
      on: { type: 'boolean', description: 'It follows one.' },
      effect: { type: 'string', enum: MUSIC_IDS, description: 'The effect that follows the music.' },
      sensitivity: { type: 'number', description: '0 is the usual one.', minimum: -1, maximum: 1 },
      device: {
        type: ['string', 'null'],
        description: 'The id of the device it follows. `null`: whichever there is.',
      },
      devices: {
        type: 'array',
        description: 'Those that were heard in the last ten minutes, while some tree listens.',
        items: { $ref: 'MicrophoneDevice#' },
        maxItems: 8,
      },
      trouble: {
        type: ['string', 'null'],
        enum: [null, 'port taken', 'flood', 'failed'],
        description: 'Why nothing can be heard, as in `received`.',
      },
      from: { type: ['string', 'null'], description: 'The address of the device that is followed just now.' },
      hears: { type: 'boolean', description: 'The device hears something, music or not.' },
      shown: { type: 'boolean', description: 'The effect for music covers the show.' },
      why: {
        type: ['string', 'null'],
        enum: [null, 'lights', 'measuring', 'code', 'page', 'program', 'moment'],
        description: 'Why it does not, although a device is there: the lights are off, a measuring pattern is ' +
          'on, somebody else sends pictures (code on trial, a page to music, another light program), or another ' +
          'show is there for a moment.',
      },
      ended: {
        type: ['string', 'null'],
        enum: [null, 'chosen'],
        description: '`chosen`: somebody chose an effect, and that switched it off.',
      },
    },
  },
  {
    $id: 'MicrophoneDevice',
    type: 'object',
    description: 'A device with a microphone that says what it hears.',
    required: ['id', 'name', 'ours', 'address', 'speaks'],
    properties: {
      id: { type: 'string', description: 'Its name, or without one its address.' },
      name: {
        type: ['string', 'null'],
        description: 'Six letters and digits. `null` if it says none: WLED does not.',
      },
      ours: { type: 'boolean', description: 'It runs the firmware of this project.' },
      address: { type: 'string', description: 'Its IP address.' },
      speaks: { type: 'boolean', description: 'It speaks just now.' },
    },
  },
  {
    $id: 'ReceivedPictures',
    type: 'object',
    description: 'Pictures of other light programs, such as xLights and LedFx.',
    required: ['on', 'port', 'leds', 'trouble', 'from', 'sent', 'shown', 'why'],
    properties: {
      on: { type: 'boolean', description: 'They may play on this tree.' },
      port: {
        type: 'integer',
        description: 'The UDP port at which this tree hears them (DDP).',
        minimum: 1024,
        maximum: 65535,
      },
      leds: { type: 'integer', description: 'How many LEDs the other program has to have.', minimum: 0 },
      trouble: {
        type: ['string', 'null'],
        enum: [null, 'port taken', 'flood', 'failed'],
        description: 'Why nothing can be heard: another program has the port, far too much came (a pause of some ' +
          'seconds), or it failed.',
      },
      from: { type: ['string', 'null'], description: 'The address of the program that sends just now.' },
      sent: {
        anyOf: [
          {
            type: 'object',
            required: ['first', 'leds'],
            properties: {
              first: { type: 'integer', description: 'The number of its first LED, from 0.', minimum: 0 },
              leds: { type: 'integer', description: 'How many there are up to its last.', minimum: 0 },
            },
          },
          { type: 'null' },
        ],
        description: 'Which LEDs it sends.',
      },
      shown: { type: 'boolean', description: 'Its pictures cover the show.' },
      why: {
        type: ['string', 'null'],
        enum: [null, 'chosen', 'flashing', 'lights', 'code', 'measuring', 'moment'],
        description: 'Why they do not, although it sends: somebody chose a show, they flash and nothing may, the ' +
          'lights are off, a page tries code on the tree, a measuring pattern is on, or another show is there for a ' +
          'moment.',
      },
    },
  },
];

export const requests = {
  'POST /api/music': {
    operationId: 'followMusic',
    tags: ['Music and other programs'],
    summary: 'Lets the tree follow a separate microphone device',
    description: 'Any of these. While it is on, the server listens at a UDP port. For whoever chooses a show it ' +
      'switches itself off.',
    querystring: OF_TREE,
    body: {
      type: 'object',
      properties: {
        on: { type: 'boolean', description: 'Whether it follows one.' },
        effect: {
          type: 'string', enum: MUSIC_IDS, description: 'The effect that follows the music.', refusal: 'unknown effect',
        },
        sensitivity: {
          type: 'number', description: '0 is the usual one.', minimum: -1, maximum: 1, refusal: 'sensitivity is -1 to 1',
        },
        device: {
          type: ['string', 'null'],
          description: 'The name or the IPv4 address of the device it follows. `null`: whichever there is.',
        },
      },
      examples: [{ on: true, effect: 'ripples', sensitivity: 0.2 }],
    },
    response: {
      200: NEW_STATE,
      400: refused({
        on: 'it is neither true nor false.',
        'unknown effect': 'it is none that follows music.',
        'sensitivity is -1 to 1': 'it is not.',
        device: 'it is no name of a device and no address.',
      }),
      401: NOT_SIGNED_IN,
      404: UNKNOWN_TREE,
      507: NOT_SAVED,
      default: REFUSED,
    },
  },
  'POST /api/received': {
    operationId: 'receivePictures',
    tags: ['Music and other programs'],
    summary: 'Lets other light programs play on the tree',
    description: 'Any of these. While it is on, the server listens at the UDP port (DDP).',
    querystring: OF_TREE,
    body: {
      type: 'object',
      properties: {
        on: { type: 'boolean', description: 'Whether they may.' },
        port: { type: 'integer', description: 'At which port this tree hears them.', minimum: 1024, maximum: 65535 },
        resume: {
          type: 'boolean',
          description: '`true`: the one that sends plays again, although somebody chose a show.',
        },
      },
      examples: [{ on: true, port: 4048 }],
    },
    response: {
      200: NEW_STATE,
      400: refused({ on: 'it is neither true nor false.', port: 'it is no number in this range.' }),
      401: NOT_SIGNED_IN,
      404: UNKNOWN_TREE,
      507: NOT_SAVED,
      default: REFUSED,
    },
  },
};
