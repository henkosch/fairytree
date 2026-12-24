/* Measuring with the videos of a phone where every LED is. See index.js. */
import { NOT_SAVED, NOT_SIGNED_IN, OF_TREE, REFUSED, TREE, UNKNOWN_TREE, refused } from './answers.js';

/** Everything but the map and the sending of a video is answered with this. */
const NEW_SCAN = { description: 'How far the scan is now.', $ref: 'Scan#' };

export const shared = [
  {
    $id: 'Scan',
    type: 'object',
    description: 'How far the scan is.',
    required: [
      'ffmpeg', 'system', 'leds', 'wound', 'cycle_s', 'pattern', 'before', 'videos', 'solving', 'unsolved', 'map',
      'next',
    ],
    properties: {
      ffmpeg: {
        type: ['boolean', 'null'],
        description: 'False: ffmpeg is missing, and without it no video can be read. `null`: nobody has looked yet.',
      },
      system: {
        type: 'string',
        description: 'The system of the server as Node calls it, such as `linux` or `win32`: so the page can say ' +
          'how to install ffmpeg.',
      },
      leds: { type: 'array', description: 'LEDs on each string.', items: { type: 'integer', minimum: 0 } },
      wound: {
        anyOf: [{ $ref: 'Winding#' }, { type: 'null' }],
        description: 'What the owner said when setting up the lights.',
      },
      cycle_s: { type: 'number', description: 'How many seconds the pattern takes.' },
      pattern: { type: 'boolean', description: 'The blinking pattern is on.' },
      before: { type: 'boolean', description: 'There is a layout to go back to.' },
      videos: { type: 'array', description: 'At most 12.', items: { $ref: 'ScanVideo#' }, maxItems: 12 },
      solving: {
        type: ['number', 'null'],
        description: 'While the map is worked out: how far that is.',
        minimum: 0,
        maximum: 1,
      },
      unsolved: {
        type: ['string', 'null'],
        enum: [null, 'few', 'failed'],
        description: 'No map came out of these videos: too few lights were read, or it failed. An earlier map stays.',
      },
      map: {
        anyOf: [{ $ref: 'ScanMap#' }, { type: 'null' }],
        description: 'What came out of the videos. `null`: nothing yet.',
      },
      next: {
        type: 'string',
        enum: ['front', 'left', 'right', 'between', 'enough'],
        description: 'Where to film from next.',
      },
    },
    examples: [
      {
        ffmpeg: true,
        system: 'linux',
        leds: [200, 200],
        wound: { from: 'top' },
        cycle_s: 6,
        pattern: false,
        before: true,
        videos: [
          {
            id: 'my0rzzj80',
            name: 'tree.mp4',
            size: 100000,
            state: 'sending',
            have: 1000,
            progress: 0,
            read: 0,
            problem: null,
          },
        ],
        solving: null,
        unsolved: null,
        map: null,
        next: 'front',
      },
    ],
  },
  {
    $id: 'ScanVideo',
    type: 'object',
    description: 'A video of the blinking pattern. It is deleted as soon as it is read.',
    required: ['id', 'name', 'size', 'state', 'have', 'progress', 'read', 'problem'],
    properties: {
      id: { type: 'string', description: 'Its id.' },
      name: { type: 'string', description: 'What the phone calls it.', maxLength: 100 },
      size: { type: 'integer', description: 'In bytes, when all of it is there.', minimum: 1, maximum: 1000000000 },
      state: {
        type: 'string',
        enum: ['sending', 'waiting', 'reading', 'ready', 'failed'],
        description: 'How far it is.',
      },
      have: { type: 'integer', description: 'How many bytes are there.', minimum: 0 },
      progress: { type: 'number', description: 'How far the reading is.', minimum: 0, maximum: 1 },
      read: { type: 'integer', description: 'How many LEDs were read from it.', minimum: 0 },
      problem: {
        type: ['string', 'null'],
        enum: [
          null,
          'shaky',
          'bright_room',
          'too_bright',
          'too_close',
          'too_far',
          'short',
          'few',
          'other_lights',
          'no_lights',
          'no_video',
          'no_space',
          'failed',
        ],
        description: 'What was wrong with it. `too_bright`: the lights are white blobs. `other_lights`: the ' +
          'strings have changed since.',
      },
    },
  },
  {
    $id: 'ScanMap',
    type: 'object',
    description: 'How good the map is.',
    required: ['id', 'old', 'used', 'poor', 'mirror', 'well', 'once', 'guessed', 'turns', 'clockwise'],
    properties: {
      id: { type: 'string', description: 'Another one for every map.' },
      old: { type: 'boolean', description: 'A better one is on its way.' },
      used: { type: 'boolean', description: 'It is on the tree.' },
      poor: { type: 'boolean', description: 'The videos do not fit together: only a rough guess.' },
      mirror: {
        type: ['string', 'null'],
        enum: [null, 'ask', 'told'],
        description: '`ask`: it may as well be its own mirror image, and somebody has to look. `told`: somebody ' +
          'said which one it is.',
      },
      well: { type: 'integer', description: 'LEDs seen from two directions or more.', minimum: 0 },
      once: { type: 'integer', description: 'From one.', minimum: 0 },
      guessed: { type: 'integer', description: 'From none.', minimum: 0 },
      turns: { type: 'number', description: 'How many times the strings go round.' },
      clockwise: { type: 'boolean', description: 'Seen from above.' },
    },
  },
  {
    $id: 'ScanResult',
    type: 'object',
    description: 'The map itself.',
    required: ['layout', 'seen', 'sides'],
    properties: {
      layout: { $ref: 'Layout#' },
      seen: {
        type: 'array',
        description: 'From how many directions each LED was seen, string after string.',
        items: { type: 'integer', minimum: 0 },
      },
      sides: {
        type: 'array',
        description: 'The angles from which the videos were taken, in radians. `null` for one that did not help.',
        items: { type: ['number', 'null'] },
      },
    },
    examples: [
      { layout: { strings: [{ points: [[1.2, 0.3, 0.1], [1.1, 0.5, 0.2]] }] }, seen: [3, 2], sides: [0.79, 1.57] },
    ],
  },
  {
    $id: 'VideoTransfer',
    type: 'object',
    description: 'How to send the video.',
    required: ['id', 'have', 'piece'],
    properties: {
      id: { type: 'string', description: 'Belongs to every piece that follows.' },
      have: {
        type: 'integer',
        description: 'How many bytes are there already: more than 0 if the same video stopped halfway.',
        minimum: 0,
      },
      piece: { type: 'integer', description: 'The most bytes to send at once.' },
    },
    examples: [{ id: 'my0rzzj80', have: 0, piece: 16000000 }],
  },
  {
    $id: 'RefusedPiece',
    type: 'object',
    description: 'A piece of a video that was not taken.',
    required: ['error'],
    properties: {
      error: {
        type: 'string',
        description: '`unknown` (no such video), `busy` (the piece before is still arriving; it is given up ' +
          'now), `at` (that is not where the file ends), `too_large`, `no_video`, `no_space` or `not_saved`.',
      },
      have: { type: 'integer', description: 'How many bytes are there: go on from here.', minimum: 0 },
    },
    examples: [{ error: 'at', have: 1000 }],
  },
  {
    $id: 'Marks',
    type: 'array',
    description: 'For each string the LEDs that are right in front, one for each turn.',
    items: { type: 'array', description: 'The LEDs of one string, from 0.', items: { type: 'integer', minimum: 0 } },
    examples: [[[5, 30, 60, 100], [4, 40, 80, 120]]],
  },
];

export const requests = {
  'GET /api/scan/state': {
    operationId: 'getScan',
    tags: ['Scan'],
    summary: 'Tells how far the scan is',
    description: 'Videos are read, and the map is worked out, without being asked for. Asking changes nothing.',
    querystring: OF_TREE,
    response: {
      200: { description: 'How far it is.', $ref: 'Scan#' },
      401: NOT_SIGNED_IN,
      404: UNKNOWN_TREE,
      default: REFUSED,
    },
  },
  'GET /api/scan/map': {
    operationId: 'getScanMap',
    tags: ['Scan'],
    summary: 'Gets the map that came out of the videos',
    querystring: OF_TREE,
    response: {
      200: { description: 'The last map.', $ref: 'ScanResult#' },
      401: NOT_SIGNED_IN,
      404: refused({ unknown: 'there is no map yet.', 'unknown tree': 'there is no such tree.' }),
      default: REFUSED,
    },
  },
  'POST /api/scan/pattern': {
    operationId: 'setScanPattern',
    tags: ['Scan'],
    summary: 'Shows the blinking pattern that is filmed, or ends it',
    description: 'When it ends, what was on before comes back; by itself after 45 minutes. If the layout is not ' +
      'for the strings there are, one made for them takes its place.',
    querystring: OF_TREE,
    body: {
      type: 'object',
      required: ['on'],
      properties: {
        on: { type: 'boolean', description: 'Whether it blinks.' },
        dim: { type: 'boolean', description: 'Darker, for a camera that is dazzled.' },
      },
      examples: [{ on: true }],
    },
    response: { 200: NEW_SCAN, 401: NOT_SIGNED_IN, 404: UNKNOWN_TREE, 507: NOT_SAVED, default: REFUSED },
  },
  'POST /api/scan/video': {
    operationId: 'announceVideo',
    tags: ['Scan'],
    summary: 'Announces a video',
    description: 'The same name and size again, while a video is not complete, goes on with that one.',
    querystring: OF_TREE,
    body: {
      type: 'object',
      refusal: 'no_video',
      required: ['name', 'size'],
      properties: {
        name: { type: 'string', description: 'What the phone calls it. 100 letters are kept.' },
        size: { type: 'integer', description: 'In bytes, at most 1 GB.', minimum: 1 },
      },
      examples: [{ name: 'tree.mp4', size: 100000 }],
    },
    response: {
      200: { description: 'Its pieces can be sent now.', $ref: 'VideoTransfer#' },
      400: refused({ no_video: 'It has no size.' }),
      401: NOT_SIGNED_IN,
      404: UNKNOWN_TREE,
      409: refused({ too_many: 'There are twelve already.' }),
      413: refused({ too_large: 'It is larger than 1 GB.' }),
      507: refused({ no_space: 'It does not fit on the disk of the server.' }),
      default: REFUSED,
    },
  },
  'POST /api/scan/upload': {
    operationId: 'sendVideoPiece',
    tags: ['Scan'],
    summary: 'Sends a piece of a video',
    description: 'One after the other. When the last one is there, the video is read by itself.',
    querystring: {
      type: 'object',
      required: ['id', 'at'],
      properties: {
        ...TREE,
        id: { type: 'string', description: 'Of the video.', examples: ['my0rzzj80'] },
        at: {
          type: 'integer',
          minimum: 0,
          description: 'The number of the first byte of this piece: how many bytes are there already.',
          examples: [0],
        },
      },
    },
    body: {
      description: 'The bytes, at most 16 MB. The request has to say their number (`Content-Length`).',
      content: { 'application/octet-stream': { schema: { type: 'string', format: 'binary' } } },
    },
    response: {
      200: {
        description: 'It was taken.',
        type: 'object',
        required: ['have'],
        properties: { have: { type: 'integer', description: 'How many bytes are there now.', minimum: 0 } },
        examples: [{ have: 1000 }],
      },
      401: NOT_SIGNED_IN,
      404: {
        description: 'There is no such video, or it is complete; or there is no such tree.',
        $ref: 'RefusedPiece#',
        examples: [{ error: 'unknown', have: 0 }, { error: 'unknown tree' }],
      },
      409: { description: 'Go on from `have`.', $ref: 'RefusedPiece#' },
      413: {
        description: 'More than 16 MB, more than was announced, or nothing.',
        $ref: 'RefusedPiece#',
        examples: [{ error: 'too_large', have: 1000 }],
      },
      415: {
        description: 'This is no video. It is gone.',
        $ref: 'RefusedPiece#',
        examples: [{ error: 'no_video', have: 1000 }],
      },
      500: {
        description: 'It could not be saved. What arrived is kept.',
        $ref: 'RefusedPiece#',
        examples: [{ error: 'not_saved', have: 1000 }],
      },
      507: {
        description: 'The disk of the server is full. What arrived is kept.',
        $ref: 'RefusedPiece#',
        examples: [{ error: 'no_space', have: 1000 }],
      },
      default: REFUSED,
    },
  },
  'POST /api/scan/remove': {
    operationId: 'removeVideos',
    tags: ['Scan'],
    summary: 'Deletes a video, or all of them, with what was read from it',
    description: 'One that is not there is no error.',
    querystring: OF_TREE,
    body: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Of the video.' },
        all: { type: 'boolean', description: 'All of them.' },
      },
      examples: [{ all: true }],
    },
    response: { 200: NEW_SCAN, 401: NOT_SIGNED_IN, 404: UNKNOWN_TREE, default: REFUSED },
  },
  'POST /api/scan/settle': {
    operationId: 'tellDirection',
    tags: ['Scan'],
    summary: 'Says which way round the strings go',
    description: 'Tells a map from its mirror image, if `map.mirror` is `ask`; again to correct it. It is kept ' +
      'with the layout.',
    querystring: OF_TREE,
    body: {
      type: 'object',
      required: ['clockwise'],
      properties: { clockwise: { type: 'boolean', description: 'Seen from above.' } },
      examples: [{ clockwise: true }],
    },
    response: { 200: NEW_SCAN, 401: NOT_SIGNED_IN, 404: UNKNOWN_TREE, 507: NOT_SAVED, default: REFUSED },
  },
  'POST /api/scan/use': {
    operationId: 'useScanMap',
    tags: ['Scan'],
    summary: 'Puts the map on the tree',
    description: 'Without a map nothing happens, and that is no error.',
    querystring: OF_TREE,
    response: { 200: NEW_SCAN, 401: NOT_SIGNED_IN, 404: UNKNOWN_TREE, 507: NOT_SAVED, default: REFUSED },
  },
  'POST /api/scan/back': {
    operationId: 'takeBackLayout',
    tags: ['Scan'],
    summary: 'Goes back to the layout before',
    description: 'A second time: forth again. If there is none, nothing happens.',
    querystring: OF_TREE,
    response: { 200: NEW_SCAN, 401: NOT_SIGNED_IN, 404: UNKNOWN_TREE, 507: NOT_SAVED, default: REFUSED },
  },
  'POST /api/scan/point': {
    operationId: 'showMark',
    tags: ['Scan'],
    summary: 'Marking by hand: shows one bright LED, and the marks so far',
    description: 'A string or an LED that is not there shows nothing, and is no error.',
    querystring: OF_TREE,
    body: {
      type: 'object',
      required: ['string', 'at'],
      properties: {
        string: { type: 'integer', description: 'The number of the string, here from **1**.', minimum: 1 },
        at: { type: 'integer', description: 'The number of the LED, from 0.', minimum: 0 },
        marks: { $ref: 'Marks#' },
      },
      examples: [{ string: 1, at: 30, marks: [[5], []] }],
    },
    response: { 200: NEW_SCAN, 401: NOT_SIGNED_IN, 404: UNKNOWN_TREE, 507: NOT_SAVED, default: REFUSED },
  },
  'POST /api/scan/by_hand': {
    operationId: 'useMarks',
    tags: ['Scan'],
    summary: 'Marking by hand: makes the layout from the marks',
    querystring: OF_TREE,
    body: {
      type: 'object',
      refusal: 'marks',
      required: ['strings'],
      properties: {
        strings: { $ref: 'Marks#' },
        clockwise: { type: 'boolean', description: 'Seen from above. Usually false.' },
        stacked: { type: 'boolean', description: 'One string above the other. Usually false.' },
        width: {
          type: 'number',
          description: 'At the bottom, for a height of 1. Usually 0.46, and kept within 0.2 to 1.5.',
        },
      },
      examples: [{ strings: [[5, 30, 60, 100], [4, 40, 80, 120]], clockwise: true, stacked: true, width: 0.5 }],
    },
    response: {
      200: NEW_SCAN,
      400: refused({ marks: 'It is not one list for each string, or a string has fewer than two marks.' }),
      401: NOT_SIGNED_IN,
      404: UNKNOWN_TREE,
      507: NOT_SAVED,
      default: REFUSED,
    },
  },
};
