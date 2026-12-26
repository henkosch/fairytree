/* Shows written to one song, and the devices that play the music. See index.js. */
import { ALL, NEW_STATE, NOT_SIGNED_IN, OF_TREE, REFUSED, TREE, UNKNOWN_TREE, refused } from './answers.js';

const SHOW_ID = { type: 'string', minLength: 1, maxLength: 100, description: 'The name of its folder in `data/shows`.' };
const LISTENER = { type: 'string', pattern: '^[\\w-]{1,40}$', description: 'A name of its own, by which the device is known.' };
const DELAY = {
  type: 'number', minimum: -1, maximum: 5,
  description: 'So many seconds too late the sound comes out of its loudspeaker. It begins that much earlier.',
};
const VOLUME = {
  type: 'number', minimum: 0, maximum: 1,
  description: 'How loud it plays, 0 to 1 of what the device itself is set to.',
};
const NAME = {
  type: 'object',
  description: 'Its name in one or several languages.',
  properties: {
    en: { type: 'string', description: 'In English.' },
    hu: { type: 'string', description: 'In Hungarian.' },
    de: { type: 'string', description: 'In German.' },
  },
};
const json = schema => ({ 'application/json': { schema } });
const UNKNOWN = refused({
  'unknown light show': 'There is no folder with this name, or no `show.json` in it.',
  'unknown tree': 'There is no tree with the id in `tree`.',
});
const FLASHES = refused({ flashing: 'It flashes, and nothing may. `at_s` says in which second.' });
const IN_THE_WAY = refused({
  'changed meanwhile': 'somebody chose something else.',
  measuring: 'a measuring pattern is on.',
  beeping: 'the devices are just beeping.',
  'no players': 'no lights are played from here.',
});
const NO_FFMPEG = refused({ 'no ffmpeg': 'It has a film, or one of its effects moves to the song, and nothing here can read that.' });
const MISTAKE = {
  description: 'There is a mistake in its `show.json`. `place` says where, `what` says what it should be.',
  $ref: 'LightShowMistake#',
};

export const shared = [
  {
    $id: 'LightShow',
    type: 'object',
    description: 'A show written to one song.',
    required: ['id', 'name', 'seconds', 'music', 'mistake'],
    properties: {
      id: SHOW_ID,
      name: NAME,
      seconds: { type: ['number', 'null'], description: 'How long it is. `null` if it has a mistake.' },
      music: { type: 'boolean', description: 'It has a song.' },
      mistake: {
        anyOf: [
          {
            type: 'object',
            required: ['place', 'what'],
            properties: {
              place: { type: 'string', description: 'Where it is.' },
              what: { type: 'string', description: 'What is wrong there, in English.' },
            },
          },
          { type: 'null' },
        ],
        description: 'The first mistake in its `show.json`: where it is, and what is wrong there. It cannot be played until ' +
          'that is put right.',
      },
    },
    examples: [{ id: 'big-film', name: { en: 'The big film', hu: 'A nagyfilm' }, seconds: 92, music: true, mistake: null }],
  },
  {
    $id: 'LightShowMistake',
    type: 'object',
    description: 'What is wrong in a `show.json`.',
    required: ['error', 'place', 'what'],
    properties: {
      error: { type: 'string', description: 'Always this.', const: 'mistake' },
      place: { type: 'string', description: 'Where it is.' },
      what: { type: 'string', description: 'What is wrong there, in English.' },
    },
    examples: [{ error: 'mistake', place: 'scenes[2].effect', what: 'there is no effect "fiary"' }],
  },
  {
    $id: 'PlayedLightShow',
    type: 'object',
    description: 'The light show that covers what is on.',
    required: ['id', 'name', 'phase', 'seconds', 'at_s'],
    properties: {
      id: SHOW_ID,
      name: NAME,
      phase: {
        type: 'string',
        enum: ['making', 'loading', 'playing', 'paused'],
        description: 'Its pictures are being made for this tree, the devices are loading the song, it plays, or it stands still.',
      },
      seconds: { type: 'number', description: 'How long it is.' },
      at_s: {
        type: 'number', minimum: 0,
        description: 'At which second of it the tree is. Until its first picture is due, the one at which it begins.',
      },
    },
  },
  {
    $id: 'Beeping',
    type: 'object',
    description: 'Who beeps when, so that somebody can hear how late and how loud each of them is.',
    required: ['id', 'starts_s', 'turn_s', 'order', 'received_s', 'sent_s'],
    properties: {
      id: { type: 'string', description: 'Another one each time.' },
      starts_s: { type: 'number', description: 'The moment of the first beep, in seconds on the clock of the server.' },
      turn_s: { type: 'number', description: 'So long after each one comes the next.' },
      order: { type: 'array', description: 'The devices, in the order in which they beep. Each comes three times.', items: LISTENER },
      received_s: { type: 'number', description: 'When the question came, in seconds on the clock of the server.' },
      sent_s: { type: 'number', description: 'When the answer went: so whoever asks knows what time it is there.' },
    },
    examples: [{ id: 'b2d1', starts_s: 2114.5, turn_s: 1.5, order: ['kitchen', 'phone', 'kitchen', 'phone', 'kitchen', 'phone'], received_s: 2112.4, sent_s: 2112.5 }],
  },
];

export const requests = {
  'GET /api/light-shows': {
    operationId: 'listLightShows',
    tags: ['Light shows'],
    summary: 'All light shows there are',
    description: 'Each is a folder in `data/shows`, and is read anew every time. One with a mistake is there, too.',
    querystring: OF_TREE,
    response: {
      200: {
        description: 'In the order of their folders.',
        content: json({
          type: 'object', required: ['shows'], properties: { shows: { type: 'array', description: 'All there are.', items: { $ref: 'LightShow#' } } },
        }),
      },
      401: NOT_SIGNED_IN,
      404: UNKNOWN_TREE,
      default: REFUSED,
    },
  },
  'GET /api/light-shows/song': {
    operationId: 'getSong',
    tags: ['Light shows'],
    summary: 'The song of a light show',
    querystring: { type: 'object', required: ['id'], properties: { ...TREE, id: SHOW_ID } },
    response: {
      200: {
        description: 'The file as it is, or a part of it. The type is that of the file: an mp3 is `audio/mpeg`.',
        content: { 'audio/mpeg': { schema: { type: 'string', format: 'binary' } } },
      },
      400: refused({ id: 'It is missing, or no name of a folder.' }),
      401: NOT_SIGNED_IN,
      404: refused({
        'unknown light show': 'there is none with this name.',
        'no music': 'it has no song.',
        'unknown tree': 'there is no tree with the id in `tree`.',
      }),
      422: MISTAKE,
      default: REFUSED,
    },
  },
  'GET /api/light-shows/strip': {
    operationId: 'getStrip',
    tags: ['Light shows'],
    summary: 'A whole light show as one picture',
    description: 'For the tree in `tree`: the time from left to right, the tree from the bottom to the top, and in each ' +
      'spot the brightest colour that is seen there. If the pictures of the show are not made for this tree yet, that is ' +
      'done first, and may take a minute or two; one after the other, and whatever somebody plays goes before.',
    querystring: { type: 'object', required: ['id'], properties: { ...TREE, id: SHOW_ID } },
    response: {
      200: {
        description: '64 pixels high, and at most 1000 wide.',
        content: { 'image/png': { schema: { type: 'string', format: 'binary' } } },
      },
      400: refused({ id: 'It is missing, or no name of a folder.' }),
      401: NOT_SIGNED_IN,
      404: UNKNOWN,
      422: MISTAKE,
      501: NO_FFMPEG,
      default: REFUSED,
    },
  },
  'POST /api/light-shows/play': {
    operationId: 'playLightShow',
    tags: ['Light shows'],
    summary: 'Plays a light show',
    description: 'It covers what is on, which goes on below and is seen again afterwards. If its pictures are not made for ' +
      'this tree yet, that is done first, and may take a minute or two. Then the devices that play the music get up to 15 ' +
      'seconds to load it. The answer comes when it is known when the first picture is due: some seconds later. ' +
      'Meanwhile `light_show` in the state says how far it is. Whatever somebody chooses for the tree ends it. The show ' +
      'that is on already, playing or paused, goes on from `from_s` within half a second, on all its trees and with the music.',
    querystring: { type: 'object', properties: { ...TREE, ...ALL } },
    body: {
      type: 'object',
      required: ['id'],
      properties: {
        id: SHOW_ID,
        from_s: { type: 'number', minimum: 0, description: 'From this second of it on. Without it from the beginning.' },
        begins: {
          type: 'boolean',
          description: '`false`: only if it is still on. If somebody has chosen something else meanwhile, the answer is ' +
            '409 `changed meanwhile`. Without it the show is put on.',
        },
      },
      examples: [{ id: 'big-film' }],
    },
    response: {
      200: NEW_STATE,
      400: refused({ id: 'it is missing, or no name of a folder.', from_s: 'the show is not that long.' }),
      401: NOT_SIGNED_IN,
      403: FLASHES,
      404: UNKNOWN,
      409: IN_THE_WAY,
      422: MISTAKE,
      501: NO_FFMPEG,
      default: REFUSED,
    },
  },
  'POST /api/light-shows/still': {
    operationId: 'showStill',
    tags: ['Light shows'],
    summary: 'Puts one picture of a light show on the tree',
    description: 'For somebody who moves through a show: it stands still there, as after `pause`, and `play` goes on. It ' +
      'covers what is on, which melts into the picture, and whatever somebody chooses ends it. Send the next one when the ' +
      'answer is there, and no more of them than `fps` in the state. If the pictures of the show are not made for this ' +
      'tree yet, that is done first, and may take a minute or two. A show that is just being made ready to be played ' +
      'begins at that second instead.',
    querystring: { type: 'object', properties: { ...TREE, ...ALL } },
    body: {
      type: 'object',
      required: ['id', 'at_s'],
      properties: {
        id: SHOW_ID,
        at_s: { type: 'number', minimum: 0, description: 'The picture at this second of it.' },
        begins: {
          type: 'boolean',
          description: '`true`: puts the show on if it is not. Say so with the first picture only. Without it a show that is ' +
            'not on any more stays off, and the answer is 409 `changed meanwhile`: somebody has chosen something else.',
        },
      },
      examples: [{ id: 'big-film', at_s: 35.2, begins: true }],
    },
    response: {
      200: { description: 'It is on its way to the lights.', $ref: 'Ok#' },
      400: refused({ id: 'it is missing, or no name of a folder.', at_s: 'it is missing, or the show is not that long.' }),
      401: NOT_SIGNED_IN,
      403: FLASHES,
      404: UNKNOWN,
      409: IN_THE_WAY,
      422: MISTAKE,
      501: NO_FFMPEG,
      default: REFUSED,
    },
  },
  'POST /api/light-shows/pause': {
    operationId: 'pauseLightShow',
    tags: ['Light shows'],
    summary: 'Lets the light show stand still',
    description: 'On all its trees: they show one picture of it, and the music is silent. `play` goes on. After ten minutes ' +
      'it is over by itself. If none plays, nothing changes.',
    querystring: OF_TREE,
    body: { type: 'object', examples: [{}] },
    response: { 200: NEW_STATE, 401: NOT_SIGNED_IN, 404: UNKNOWN_TREE, default: REFUSED },
  },
  'POST /api/light-shows/stop': {
    operationId: 'stopLightShow',
    tags: ['Light shows'],
    summary: 'Ends the light show',
    description: 'On all trees, and the music with it. What was on is seen again. If none plays, nothing changes.',
    querystring: OF_TREE,
    body: { type: 'object', examples: [{}] },
    response: { 200: NEW_STATE, 401: NOT_SIGNED_IN, 404: UNKNOWN_TREE, default: REFUSED },
  },
  'POST /api/light-shows/listener': {
    operationId: 'listenToLightShows',
    tags: ['Light shows'],
    summary: 'A device says that it plays the music of light shows',
    description: 'Once, and again whenever something of it has changed. It is in the list for as long as it is there: that it ' +
      'says by way of `GET /api/stream`, with its `id` as `who`. There it also gets what it has to do (`light_show`).',
    querystring: OF_TREE,
    body: {
      type: 'object',
      required: ['id'],
      properties: {
        id: LISTENER,
        name: { type: 'string', minLength: 1, maxLength: 60, description: 'What people call it.' },
        ready: { type: ['string', 'null'], maxLength: 120, description: 'The key of the song that it has loaded, as the stream says it.' },
        delay_s: DELAY,
        volume: VOLUME,
        seen: {
          type: 'integer', minimum: 0,
          description: 'The number of the last change from elsewhere that it has taken over (`wanted` in the stream).'
            + ' Until then that counts, not what the device says.',
        },
      },
      examples: [{ id: 'kitchen', name: 'Kitchen', ready: null, delay_s: 0.12, volume: 1, seen: 0 }],
    },
    response: {
      200: { description: 'It is in the list. And what time it is on the server.', $ref: 'TimesHere#' },
      400: refused({ id: 'it is no name.', name: 'it is no name, or too long.', delay_s: 'it is no number in this range.', volume: 'it is no number in this range.' }),
      401: NOT_SIGNED_IN,
      404: UNKNOWN_TREE,
      429: refused({ 'too many': 'There are 32 already.' }),
      default: REFUSED,
    },
  },
  'POST /api/light-shows/listeners': {
    operationId: 'setListeners',
    tags: ['Light shows'],
    summary: 'Sets how late the loudspeakers of some devices are, and how loud they play',
    description: 'Each of them takes it over and remembers it. What is left out stays as it is. A device that is not there any more is left out.',
    querystring: OF_TREE,
    body: {
      type: 'object',
      required: ['listeners'],
      properties: {
        listeners: {
          type: 'array',
          description: 'For each device what changes.',
          maxItems: 32,
          items: { type: 'object', required: ['id'], properties: { id: LISTENER, delay_s: DELAY, volume: VOLUME } },
        },
      },
      examples: [{ listeners: [{ id: 'kitchen', delay_s: 0.18, volume: 0.6 }] }],
    },
    response: {
      200: { description: 'They are told.', $ref: 'Ok#' },
      400: refused({ listeners: 'it is no such list.' }),
      401: NOT_SIGNED_IN,
      404: UNKNOWN_TREE,
      default: REFUSED,
    },
  },
  'POST /api/light-shows/measure': {
    operationId: 'letDevicesBeep',
    tags: ['Light shows'],
    summary: 'Has the devices beep one after the other',
    description: 'Whoever asks listens with a microphone, works out how late and how loud each of them is, and sets ' +
      'that with `/api/light-shows/listeners`. The server itself hears nothing.',
    querystring: OF_TREE,
    body: { type: 'object', examples: [{}] },
    response: {
      200: { description: 'Who beeps when.', $ref: 'Beeping#' },
      401: NOT_SIGNED_IN,
      404: UNKNOWN_TREE,
      409: refused({
        playing: 'a light show is on.', busy: 'they are beeping already.', 'nobody listens': 'no device plays the music.',
      }),
      default: REFUSED,
    },
  },
};
