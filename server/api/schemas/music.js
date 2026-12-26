/* What a tree hears, for the effects that move to sound, and pictures of other light programs. See index.js. */
import { ALL, NEW_STATE, NOT_SAVED, NOT_SIGNED_IN, OF_TREE, REFUSED, TREE, UNKNOWN_TREE, refused } from './answers.js';

const loudness = description => ({ type: 'number', description, minimum: 0, maximum: 1 });

export const shared = [
  {
    $id: 'Microphone',
    type: 'object',
    description: 'What the effects that move to sound follow on this tree. If nobody listens, they have a made-up rhythm.',
    required: ['device', 'sensitivity', 'by', 'from', 'hears', 'devices', 'trouble'],
    properties: {
      device: {
        type: ['string', 'null'],
        description: 'The id of the separate microphone device it follows. `null`: whichever there is.',
      },
      sensitivity: { type: 'number', description: 'For that device. 0 is the usual one.', minimum: -1, maximum: 1 },
      by: {
        type: ['string', 'null'],
        enum: [null, 'device', 'page'],
        description: 'What it follows just now: a device, or the microphone of a phone or computer that has the page ' +
          'open. `null`: none of them, or the effect that is on does not move to sound.',
      },
      from: { type: ['string', 'null'], description: 'The address of the device that speaks.' },
      hears: { type: 'boolean', description: 'The device hears something, music or not.' },
      devices: {
        type: 'array',
        description: 'Those that were heard in the last ten minutes, while somebody listens.',
        items: { $ref: 'MicrophoneDevice#' },
        maxItems: 8,
      },
      trouble: {
        type: ['string', 'null'],
        enum: [null, 'port taken', 'flood', 'failed'],
        description: 'Why nothing can be heard, as in `received`.',
      },
    },
  },
  {
    $id: 'SoundPiece',
    type: 'object',
    description: 'A short bit of sound: how loud it is, in the measure of the room, and the last beat. Never sound itself.',
    required: ['at', 'level', 'bass', 'middle', 'treble', 'swell', 'pitches', 'flow', 'beat'],
    properties: {
      at: { type: 'number', description: 'When that was, in seconds on the clock of whoever sends it.' },
      level: loudness('How loud it is.'),
      bass: loudness('The same for the deep notes.'),
      middle: loudness('For the middle ones.'),
      treble: loudness('For the high ones.'),
      swell: loudness('How loud the song is, slowly.'),
      pitches: {
        type: 'array',
        description: 'From the deepest pitch to the highest.',
        items: loudness('How loud it is.'),
        minItems: 6,
        maxItems: 6,
      },
      flow: { type: 'number', description: 'Seconds since it began that count only as much as it was loud.' },
      beat: {
        description: 'The last beat by then, or `null`.',
        anyOf: [
          {
            type: 'object',
            required: ['number', 'at', 'strength', 'high'],
            properties: {
              number: { type: 'integer', description: 'Counts them.' },
              at: { type: 'number', description: 'When it was struck.' },
              strength: loudness('How strong it is beside the others.'),
              high: loudness('0 is a deep drum, 1 a rattle.'),
            },
          },
          { type: 'null' },
        ],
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
        enum: [null, 'chosen', 'flashing', 'lights', 'code', 'measuring', 'moment', 'light show'],
        description: 'Why they do not, although it sends: somebody chose a show, they flash and nothing may, the ' +
          'lights are off, a page tries code on the tree, a measuring pattern is on, another show is there for a ' +
          'moment, or a light show plays.',
      },
    },
  },
];

export const requests = {
  'POST /api/microphone': {
    operationId: 'chooseMicrophone',
    tags: ['Music and other programs'],
    summary: 'Which separate microphone device the tree follows',
    description: 'Any of these. The server listens at a UDP port while an effect is on that moves to sound.',
    querystring: OF_TREE,
    body: {
      type: 'object',
      properties: {
        device: {
          type: ['string', 'null'],
          description: 'The name or the IPv4 address of the device. `null`: whichever there is.',
        },
        sensitivity: {
          type: 'number', description: '0 is the usual one.', minimum: -1, maximum: 1, refusal: 'sensitivity is -1 to 1',
        },
      },
      examples: [{ device: null, sensitivity: 0.2 }],
    },
    response: {
      200: NEW_STATE,
      400: refused({
        'sensitivity is -1 to 1': 'it is not.',
        device: 'it is no name of a device and no address.',
      }),
      401: NOT_SIGNED_IN,
      404: UNKNOWN_TREE,
      507: NOT_SAVED,
      default: REFUSED,
    },
  },
  'POST /api/sound': {
    operationId: 'sendSound',
    tags: ['Music and other programs'],
    summary: 'Tells the tree what the microphone of a page hears',
    description: 'Some thirty times a second, for as long as the page listens. One page at a time: another one is heard ' +
      'when nothing has come for a second and a half. No sound is sent, only how loud it is.',
    querystring: { type: 'object', properties: { ...TREE, ...ALL } },
    body: {
      type: 'object',
      required: ['listener'],
      properties: {
        listener: { type: 'string', description: 'A name of its own, by which the page is known.', pattern: '^[\\w-]{1,40}$' },
        made_s: { type: 'number', description: 'When this was sent, on the clock that the pieces have.' },
        pieces: {
          type: 'array',
          description: 'What was heard since the last time, in order.',
          items: { $ref: 'SoundPiece#' },
          minItems: 1,
          maxItems: 64,
        },
        over: { type: 'boolean', description: '`true`, and nothing else: it does not listen any more.' },
      },
      examples: [
        {
          listener: '1529b318-81a7-4168-83a4-c2223d9eacc5',
          made_s: 754.21,
          pieces: [
            {
              at: 754.2, level: 0.6, bass: 0.7, middle: 0.3, treble: 0.2, swell: 0.5,
              pitches: [0.7, 0.5, 0.3, 0.2, 0.2, 0.1], flow: 31.5, beat: { number: 71, at: 754.18, strength: 0.8, high: 0.1 },
            },
          ],
        },
      ],
    },
    response: {
      200: {
        description: 'It was heard.',
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['by'],
              properties: {
                by: {
                  type: ['string', 'null'],
                  enum: [null, 'page', 'other page', 'device'],
                  description: 'Whom the tree follows: this page, another one, or its microphone device. `null`: nobody, for the ' +
                    'effect that is on does not move to sound.',
                },
              },
              examples: [{ by: 'page' }],
            },
          },
        },
      },
      400: refused({
        listener: 'It is no name.',
        pieces: 'They are no pieces of sound, or too many.',
      }),
      401: NOT_SIGNED_IN,
      404: UNKNOWN_TREE,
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
