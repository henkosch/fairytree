/* Pictures from a page to the lights, and from the lights to a page. See index.js. */
import { TOPICS } from '../../../shared/event-messages.js';
import { USUAL_RATE } from '../../../shared/frame-rate.js';
import { NOT_SIGNED_IN, OF_TREE, REFUSED, TREE, UNKNOWN_TREE, refused } from './answers.js';

const ANY_TOPIC = Object.keys(TOPICS).join('|');
/** What a page calls itself. It proves nothing. */
const WHO = { type: 'string', pattern: '^[\\w-]{1,40}$', refusal: 'who is no name' };

export const shared = [
  {
    $id: 'TimesHere',
    type: 'object',
    description: 'What time it was on the clock of the server, in seconds. Whoever knows when it asked, and when it got ' +
      'the answer, knows how far its own clock is from that.',
    required: ['received_s', 'sent_s'],
    properties: {
      received_s: { type: 'number', description: 'When the request came.' },
      sent_s: { type: 'number', description: 'When this answer went.' },
    },
    examples: [{ received_s: 2114.501, sent_s: 2114.5012 }],
  },
  {
    $id: 'LiveSession',
    type: 'object',
    description: 'From now on this page, and no other, may send pictures.',
    required: ['token', 'leds', 'lead_s'],
    properties: {
      token: { type: 'string', description: 'Belongs to every request that follows.' },
      leds: {
        type: 'array',
        description: 'How many LEDs each string has in the layout. A picture is three bytes for each of them.',
        items: { type: 'integer', minimum: 0 },
      },
      lead_s: {
        type: 'number',
        description: 'How many seconds before its time a picture should come.',
        minimum: 0,
      },
    },
    examples: [{ token: '1529b318-81a7-4168-83a4-c2223d9eacc5', leds: [200, 200], lead_s: 0.8 }],
  },
  {
    $id: 'DuePicture',
    type: 'object',
    description: 'The pictures were taken.',
    required: ['due'],
    properties: {
      due: {
        type: 'number',
        description: 'The number of the picture that is due now, with a fraction, below 0 before the first.',
      },
    },
    examples: [{ due: -24.66 }],
  },
  {
    $id: 'LiveOver',
    type: 'object',
    description: 'This page may not send any more.',
    required: ['error', 'why'],
    properties: {
      error: { type: 'string', description: 'Always this.', const: 'over' },
      why: {
        type: 'string',
        enum: ['chosen', 'lights', 'measuring', 'setup', 'flashing', 'silent', 'stopped', 'long', 'unknown'],
        description: 'In this order: somebody chose a show, a group or the timetable, or switched the lights on; ' +
          'the lights went off; a measuring pattern is on; the setup changed something; the pictures flashed and ' +
          'nothing may; none came for three seconds; the page stopped by itself; twelve hours are over. ' +
          '`unknown`: this token is not the last one that was given out, or the server has started again.',
      },
    },
    examples: [{ error: 'over', why: 'stopped' }],
  },
  {
    $id: 'TooEarly',
    type: 'object',
    description: 'These pictures come more than three seconds before their time.',
    required: ['error', 'due'],
    properties: {
      error: { type: 'string', description: 'Always this.', const: 'too early' },
      due: { type: 'number', description: 'The number of the picture that is due now.' },
    },
    examples: [{ error: 'too early', due: -20.16 }],
  },
];

export const requests = {
  'POST /api/live/begin': {
    operationId: 'beginPictures',
    tags: ['Live pictures'],
    summary: 'Asks to send pictures to the tree',
    description: 'One page at a time. They cover the show, which goes on below. If the pictures before are still ' +
      'fading out, the answer waits for that. It ends by itself when nothing has come for three seconds.',
    querystring: OF_TREE,
    body: { type: 'object', examples: [{}] },
    response: {
      200: { description: 'Pictures may come now.', $ref: 'LiveSession#' },
      401: NOT_SIGNED_IN,
      404: UNKNOWN_TREE,
      409: refused({
        busy: 'another page sends some.',
        measuring: 'a measuring pattern is on.',
        'no players': 'no lights are played from here.',
      }),
      410: {
        description: 'Somebody chose something else while it waited.',
        $ref: 'LiveOver#',
        examples: [{ error: 'over', why: 'chosen' }],
      },
      default: REFUSED,
    },
  },
  'POST /api/live/pictures': {
    operationId: 'sendPictures',
    tags: ['Live pictures'],
    summary: 'Sends pictures to the tree',
    description: '30 of them are shown in a second. They come ahead of their time (`lead_s`), but not more than ' +
      'three seconds.',
    querystring: {
      type: 'object',
      refusal: 'pictures',
      required: ['from'],
      properties: {
        ...TREE,
        from: {
          type: 'integer',
          minimum: 0,
          description: 'The number of the first picture, 0 at the beginning. What came before is left out.',
          examples: [0],
        },
      },
    },
    headers: {
      type: 'object',
      required: ['Live-Token'],
      properties: {
        'Live-Token': {
          type: 'string',
          description: 'What `/api/live/begin` answered.',
          examples: ['1529b318-81a7-4168-83a4-c2223d9eacc5'],
        },
      },
    },
    body: {
      description: '1 to 30 pictures one after the other, at most 450 kB. A picture is red, green and blue of ' +
        'every LED, a byte each, string after string. The type has to be just `application/octet-stream`.',
      content: { 'application/octet-stream': { schema: { type: 'string', format: 'binary' } } },
    },
    response: {
      200: { description: 'They were taken.', $ref: 'DuePicture#' },
      400: refused({
        pictures: 'these are no whole pictures, too many of them, or `from` does not fit.',
        'Live-Token': 'it is missing.',
      }),
      401: NOT_SIGNED_IN,
      403: refused({ flashing: 'They flash, and nothing may. That is the end.' }),
      404: UNKNOWN_TREE,
      410: { description: 'It is over.', $ref: 'LiveOver#' },
      415: refused({ 'send the bytes of the pictures': 'It has another type.' }),
      429: { description: 'Too early: send them again later.', $ref: 'TooEarly#' },
      default: REFUSED,
    },
  },
  'POST /api/live/stop': {
    operationId: 'stopPictures',
    tags: ['Live pictures'],
    summary: 'Ends the pictures of this page',
    description: 'The show comes back softly. Another token than that of the page that sends is no error and ' +
      'changes nothing.',
    querystring: OF_TREE,
    body: {
      type: 'object',
      required: ['token'],
      properties: { token: { type: 'string', description: 'What `/api/live/begin` answered.' } },
      examples: [{ token: '1529b318-81a7-4168-83a4-c2223d9eacc5' }],
    },
    response: {
      200: { description: 'It is over.', $ref: 'Ok#' },
      401: NOT_SIGNED_IN,
      404: UNKNOWN_TREE,
      default: REFUSED,
    },
  },
  'POST /api/stream/here': {
    operationId: 'sayHere',
    tags: ['Live pictures'],
    summary: 'Says that a page is still there',
    description: 'For a page that has said in `GET /api/stream` who it is. It answers so what comes to it there, every ' +
      'four seconds or so. It is gone if it has not answered for 30 seconds, or has had no connection for ten.',
    querystring: OF_TREE,
    body: {
      type: 'object',
      required: ['who'],
      properties: {
        who: { ...WHO, description: 'The name it has given there.' },
        over: { type: 'boolean', description: '`true`: it goes, and that counts at once.' },
      },
      examples: [{ who: 'b2d1' }],
    },
    response: {
      200: { description: 'The server knows, and says what time it is.', $ref: 'TimesHere#' },
      400: refused({ 'who is no name': 'It has other characters than letters, digits, `-` and `_`, or more than 40; or it is missing.' }),
      401: NOT_SIGNED_IN,
      404: UNKNOWN_TREE,
      429: refused({ 'too many': 'There are 64 already.' }),
      default: REFUSED,
    },
  },
  'GET /api/stream': {
    operationId: 'watch',
    tags: ['Live pictures'],
    summary: 'Gets what happens on the lights and at the microphones, as it happens',
    description: '`pictures` are those of other light programs or of a light show that cover the show, as the lights get ' +
      'them. `heard` is what the effect on the tree moves to, if a microphone listens for it. `sound` is what the ' +
      'microphone devices in the home say, whichever tree is meant. `light_show` is which light show plays, and which ' +
      'devices play its music. Ask for all you want at once: a browser has only six connections to a server.\n\n' +
      '**The answer goes on for a minute**, and its length is not said: messages come whenever there is something, and ' +
      'at least every four seconds. Whoever wants more begins the next one before that. So "Try it out" waits for a ' +
      'minute, but with `one`.\n\n' +
      'A message, little-endian:\n\n' +
      '| Byte | Type | What |\n' +
      '|---|---|---|\n' +
      '| 0 | uint32 | what it is: 0 nothing new, but the way is open; 1 a picture; 2 the end, the show comes back, or ' +
      'nothing covers it; 3 the sound; 4 what is heard; 5 a light show |\n' +
      '| 4 | uint32 | how many bytes come after the first 16 |\n' +
      '| 8 | float64 | when it was made, in seconds on the clock of the server |\n' +
      '| 16 | bytes | of a picture: red, green and blue of every LED, string after string. Of the end: two ' +
      'float32, for how many seconds the last picture stands still, and in how many it fades. Of the sound: JSON, a ' +
      'list of `{ id, name, ours, address, bands }`, one for each device that has spoken since the last message, ' +
      '`bands` being 16 numbers from 0 to 255. Of what is heard: JSON, the last pieces of it as in ' +
      '`POST /api/sound`, in the seconds of the server; an empty list when nobody listens any more. Of a light show: JSON, `{ show, listeners, measuring }`, ' +
      'as in [light-shows.md](https://github.com/henkosch/fairytree/blob/main/docs/contracts/light-shows.md#what-the-devices-are-told) |\n\n' +
      'When a page asks, and what it does on a slow way: ' +
      '[http.md](https://github.com/henkosch/fairytree/blob/main/docs/contracts/http.md#what-comes-by-itself).',
    querystring: {
      type: 'object',
      required: ['what'],
      properties: {
        ...TREE,
        what: {
          type: 'string',
          pattern: `^(${ANY_TOPIC})(,(${ANY_TOPIC}))*$`,
          description: 'What is wanted, one of them or several.',
          refusal: `what is one or more of ${Object.keys(TOPICS).join(', ')}`,
          examples: ['pictures', 'heard,sound'],
        },
        fps: {
          type: 'number',
          minimum: 1,
          maximum: USUAL_RATE,
          default: USUAL_RATE,
          refusal: `fps is 1 to ${USUAL_RATE}`,
          description: 'So many messages of each kind a second at most. Of the sound there are never more than 20.',
        },
        one: {
          type: 'string',
          description: 'Only the newest messages, as a whole answer. It counts if it is there at all, whatever ' +
            'its value.',
        },
        who: {
          ...WHO,
          description: 'Who asks, by a name that nobody else has. Only needed if somebody must know whether this page is ' +
            'still there; then it also has to answer: `POST /api/stream/here`.',
          examples: ['b2d1'],
        },
      },
    },
    response: {
      200: {
        description: 'Messages, one after the other; a piece of the answer may hold a part of one, or several.',
        content: { 'application/octet-stream': { schema: { type: 'string', format: 'binary' } } },
      },
      400: refused({
        'fps is 1 to 30': 'It is not.',
        'what is one or more of pictures, heard, sound, light_show': 'It is something else, or missing.',
        'who is no name': 'It has other characters than letters, digits, `-` and `_`, or more than 40.',
      }),
      401: NOT_SIGNED_IN,
      404: UNKNOWN_TREE,
      409: refused({ 'no players': 'The lights are not played from here, so nobody listens to the devices.' }),
      429: refused({ 'too many': 'There are 32 such answers already.' }),
      default: REFUSED,
    },
  },
};
