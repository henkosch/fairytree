/* The event channel: what comes to a page by itself, and how the page says that it is still there. See index.js. */
import { TOPICS } from '../../../shared/event-messages.js';
import { USUAL_RATE } from '../../../shared/frame-rate.js';
import { NOT_SIGNED_IN, OF_TREE, PAGE_ID, REFUSED, TREE, UNKNOWN_TREE, refused } from './answers.js';

const ANY_TOPIC = Object.keys(TOPICS).join('|');
const NO_TOPIC = `what is one or more of ${Object.keys(TOPICS).join(', ')}`, NO_RATE = `fps is 1 to ${USUAL_RATE}`, NO_NAME = 'who is no name';
const WHO = { type: 'string', pattern: PAGE_ID, refusal: NO_NAME };

export const shared = [
  {
    $id: 'TimesHere',
    type: 'object',
    description: 'What time it is on the clock of the server, in seconds. Whoever knows when it asked, and when it got ' +
      'the answer, knows how far its own clock is from that.',
    required: ['received_s', 'sent_s'],
    properties: {
      received_s: { type: 'number', description: 'When the request came.' },
      sent_s: { type: 'number', description: 'When this answer went.' },
    },
    examples: [{ received_s: 2114.501, sent_s: 2114.5012 }],
  },
];

export const requests = {
  'POST /api/stream/here': {
    operationId: 'sayHere',
    tags: ['Event channel'],
    summary: 'Says that a page is still there',
    description: 'For a page that has said in `GET /api/stream` who it is. It answers so what comes to it there, every ' +
      'four seconds or so. It is gone if it has not answered for 30 seconds, or has had no connection for ten. Without ' +
      '`who` it only says what time it is on the server.',
    querystring: OF_TREE,
    body: {
      type: 'object',
      properties: {
        who: { ...WHO, description: 'The name it has given there.' },
        over: { type: 'boolean', description: '`true`: it goes, and that counts at once.' },
      },
      examples: [{ who: 'b2d1' }],
    },
    response: {
      200: { description: 'The server knows, and says what time it is.', $ref: 'TimesHere#' },
      400: refused({ [NO_NAME]: 'It has other characters than letters, digits, `-` and `_`, or more than 40.' }),
      401: NOT_SIGNED_IN,
      404: UNKNOWN_TREE,
      429: refused({ 'too many': 'There are 64 already.' }),
      default: REFUSED,
    },
  },
  'GET /api/stream': {
    operationId: 'watch',
    tags: ['Event channel'],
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
          refusal: NO_TOPIC,
          examples: ['pictures', 'heard,sound'],
        },
        fps: {
          type: 'number',
          minimum: 1,
          maximum: USUAL_RATE,
          default: USUAL_RATE,
          refusal: NO_RATE,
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
        [NO_RATE]: 'It is not.',
        [NO_TOPIC]: 'It is something else, or missing.',
        [NO_NAME]: 'It has other characters than letters, digits, `-` and `_`, or more than 40.',
      }),
      401: NOT_SIGNED_IN,
      404: UNKNOWN_TREE,
      409: refused({ 'no players': 'The lights are not played from here, so nobody listens to the devices.' }),
      429: refused({ 'too many': 'There are 32 such answers already.' }),
      default: REFUSED,
    },
  },
};
