/* Choosing what is on, and how bright. See index.js. */
import { RATES } from '../../../shared/frame-rate.js';
import { LONGEST_S } from '../../playback/moment.js';
import { ALL, NEW_STATE, NOT_SAVED, NOT_SIGNED_IN, OF_TREE, REFUSED, TREE, UNKNOWN_TREE, refused } from './answers.js';

const BRIGHTNESS = {
  type: 'integer', description: 'In percent.', minimum: 5, maximum: 100, refusal: 'brightness is 5 to 100',
};

export const requests = {
  'POST /api/show': {
    operationId: 'playShow',
    tags: ['Playing'],
    summary: 'Puts a show on, tunes the one that is on, or turns the lights off',
    description: 'The same `id` again changes the settings where the effect is now, without starting it over: ' +
      'that is tuning. If nothing may flash, the show is checked first, which may take some seconds.\n\n' +
      'Which ids there are: those of the effects that come with the program are in their files in `effects` ' +
      '(`candles`, `aurora`), and no request lists them; those of what somebody made are in the state.',
    querystring: { type: 'object', properties: { ...TREE, ...ALL } },
    body: {
      type: 'object',
      required: ['id'],
      properties: {
        id: {
          type: ['string', 'null'],
          refusal: 'unknown effect',
          description: 'The id of an effect, a profile or a recipe. `null`: lights off.',
        },
        params: {
          description: "Only what differs from the show's own settings. What the effect does not have is left " +
            'out, and numbers are kept within their range.',
          $ref: 'WantedParams#',
        },
        go_on: {
          type: 'boolean',
          description: 'A group that takes turns goes on after a full turn, also one of the timetable. Otherwise ' +
            'the timetable waits for its next slot when somebody chooses.',
        },
      },
      examples: [{ id: 'candles', params: { count: 9 } }, { id: null }],
    },
    response: {
      200: NEW_STATE,
      400: refused({
        'unknown effect': 'there is no such show.',
        params: 'these are no settings.',
        'broken settings': 'the effect cannot be checked with these settings.',
      }),
      401: NOT_SIGNED_IN,
      403: refused({ flashing: 'It flashes, and nothing may.' }),
      404: UNKNOWN_TREE,
      default: REFUSED,
    },
  },
  'POST /api/moment': {
    operationId: 'playForAMoment',
    tags: ['Playing'],
    summary: 'Plays a show, or sets another brightness, for some seconds, and then goes back',
    description: 'Afterwards everything is as it was: the show with its settings, the brightness, a group that takes ' +
      'turns, the timetable, or lights that are off. Whoever chooses something meanwhile gets it for good. A second ' +
      'moment lies over the first.\n\nWithout an `id` it is what is on; if the lights are off, what was on last.',
    querystring: { type: 'object', properties: { ...TREE, ...ALL } },
    body: {
      type: 'object',
      required: ['seconds'],
      properties: {
        id: { type: 'string', description: 'The id of an effect, a profile or a recipe.', refusal: 'unknown effect' },
        params: { description: "Only what differs from the show's own settings.", $ref: 'WantedParams#' },
        brightness: BRIGHTNESS,
        seconds: {
          type: 'integer',
          description: 'For so long. 0: back now, and the rest does not count.',
          minimum: 0,
          maximum: LONGEST_S,
          refusal: `seconds is 1 to ${LONGEST_S}, or 0`,
        },
      },
      examples: [{ id: 'disco', brightness: 100, seconds: 20 }, { brightness: 10, seconds: 3600 }, { seconds: 0 }],
    },
    response: {
      200: NEW_STATE,
      400: refused({
        'unknown effect': 'there is no such show.',
        params: 'these are no settings.',
        'broken settings': 'the effect cannot be checked with these settings.',
        'brightness is 5 to 100': 'it is no whole number in this range.',
        'seconds is 1 to 3600, or 0': 'it is no whole number in this range.',
      }),
      401: NOT_SIGNED_IN,
      403: refused({ flashing: 'It flashes, and nothing may.' }),
      404: UNKNOWN_TREE,
      409: refused({ measuring: 'The tree is being measured just now.' }),
      default: REFUSED,
    },
  },
  'POST /api/lights': {
    operationId: 'setLights',
    tags: ['Playing'],
    summary: 'Switches the lights, sets the brightness and what holds for all shows',
    description: 'Any of these, at least one.',
    querystring: { type: 'object', properties: { ...TREE, ...ALL } },
    body: {
      type: 'object',
      properties: {
        on: { type: 'boolean', description: '`true` brings back what was on.' },
        brightness: BRIGHTNESS,
        flashing: {
          type: 'boolean',
          description: 'For the whole home. `false`: nothing that flashes is played, whoever asks for it.',
        },
        fps: {
          type: 'integer',
          enum: RATES,
          refusal: `fps is one of ${RATES.join(', ')}`,
          description: 'For the whole home: the most pictures a second that any string gets.',
        },
      },
      examples: [{ on: true, brightness: 70 }],
    },
    response: {
      200: NEW_STATE,
      400: refused({
        'brightness is 5 to 100': 'it is no whole number in this range.',
        'fps is one of 10, 15, 20, 25, 30': 'it is another one.',
      }),
      401: NOT_SIGNED_IN,
      404: UNKNOWN_TREE,
      507: NOT_SAVED,
      default: REFUSED,
    },
  },
  'POST /api/rotate': {
    operationId: 'takeTurns',
    tags: ['Playing'],
    summary: 'Lets the shows of a group take turns, or ends that',
    description: 'Every 2.5 minutes another one of the group, never one of the last few.',
    querystring: OF_TREE,
    body: {
      type: 'object',
      required: ['on'],
      properties: {
        on: { type: 'boolean', description: 'Whether they take turns.' },
        group: {
          type: 'string', description: 'The id of the group. Without it the favourites.', refusal: 'unknown group',
        },
      },
      examples: [{ on: true, group: 'favourites' }],
    },
    response: {
      200: NEW_STATE,
      400: refused({ 'unknown group': 'There is no such group.' }),
      401: NOT_SIGNED_IN,
      404: UNKNOWN_TREE,
      507: NOT_SAVED,
      default: REFUSED,
    },
  },
  'POST /api/next': {
    operationId: 'nextShow',
    tags: ['Playing'],
    summary: 'Goes on to the next show of the group that takes turns',
    description: 'At once, and it gets a full turn. If no group takes turns nothing happens, and that is no error.',
    querystring: OF_TREE,
    response: { 200: NEW_STATE, 401: NOT_SIGNED_IN, 404: UNKNOWN_TREE, default: REFUSED },
  },
};
