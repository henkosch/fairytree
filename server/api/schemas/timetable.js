/* What is on at which time of the week. See index.js. */
import { NEW_STATE, NOT_SAVED, NOT_SIGNED_IN, OF_TREE, REFUSED, TREE_ID, UNKNOWN_TREE, refused } from './answers.js';

const CLOCK = '^([01][0-9]|2[0-3]):[0-5][0-9]$';

export const shared = [
  {
    $id: 'Timetable',
    type: 'object',
    description: 'What is on at which time of the week.',
    required: ['on', 'slots', 'no_time', 'now', 'by_hand', 'next'],
    properties: {
      on: { type: 'boolean', description: 'It counts.' },
      slots: {
        type: 'array',
        description: 'In the order of their start.',
        items: { $ref: 'TimetableSlot#' },
        maxItems: 100,
      },
      no_time: {
        type: 'boolean',
        description: 'The clock of the computer is not to be believed yet: the timetable waits.',
      },
      now: { type: ['string', 'null'], description: 'The id of the slot of this moment.' },
      by_hand: { type: 'boolean', description: 'Somebody chose something else since the slot began.' },
      next: {
        anyOf: [
          {
            type: 'object',
            required: ['id', 'start', 'day', 'in_s'],
            properties: {
              id: { type: 'string', description: 'Its id.' },
              start: { type: 'string', description: 'Its start.', pattern: CLOCK },
              day: { type: 'integer', description: 'The day of the week, Monday is 1.', minimum: 1, maximum: 7 },
              in_s: { type: 'integer', description: 'In how many seconds.' },
            },
          },
          { type: 'null' },
        ],
        description: 'The slot that comes next.',
      },
    },
  },
  {
    $id: 'TimetableSlot',
    type: 'object',
    description: 'From its start on this is on, until the next slot starts, however many days that is.',
    required: ['id', 'days', 'start', 'play', 'every_min', 'brightness'],
    properties: {
      id: { type: 'string', description: 'Its id.', minLength: 1, maxLength: 100 },
      days: {
        type: 'array',
        description: 'The days on which it starts. Monday is 1.',
        items: { type: 'integer', minimum: 1, maximum: 7 },
        minItems: 1,
      },
      start: { type: 'string', description: 'Local time of the server.', pattern: CLOCK },
      play: {
        anyOf: [{ $ref: 'PlayGroup#' }, { $ref: 'PlayShow#' }, { type: 'null' }],
        description: 'What the slot plays. `null`: the lights are off.',
      },
      every_min: {
        type: 'integer',
        description: 'How often a group changes, in minutes. 0: one of it, all the time.',
        minimum: 0,
        maximum: 1440,
      },
      brightness: { type: 'integer', description: 'In percent.', minimum: 5, maximum: 100 },
    },
    examples: [
      {
        id: 's-1',
        days: [1, 2, 3, 4, 5, 6, 7],
        start: '22:00',
        play: { group: 'g-night' },
        every_min: 30,
        brightness: 40,
      },
    ],
  },
  {
    $id: 'WantedSlot',
    type: 'object',
    description: 'A slot to be added or changed. What is left out has its usual value, also when it had another ' +
      'one before.',
    required: ['days', 'start'],
    properties: {
      id: {
        type: 'string',
        description: 'Of the slot that is changed. Without it, or with a new one, a slot is added.',
        minLength: 1,
        maxLength: 100,
      },
      days: {
        type: 'array',
        description: 'The days on which it starts. Monday is 1.',
        items: { type: 'integer', minimum: 1, maximum: 7 },
        minItems: 1,
      },
      start: { type: 'string', description: 'Local time of the server.', pattern: CLOCK },
      play: {
        anyOf: [{ $ref: 'PlayGroup#' }, { $ref: 'PlayShow#' }, { type: 'null' }],
        description: 'What it plays. `null`, and also if it is left out: the lights go off.',
      },
      every_min: {
        type: 'integer',
        description: 'How often a group changes, in minutes. 0: one of it, all the time. Usually 3.',
        minimum: 0,
        maximum: 1440,
      },
      brightness: { type: 'integer', description: 'In percent. Usually 100.', minimum: 5, maximum: 100 },
    },
    examples: [{ days: [6, 7], start: '16:30', play: { show: 'candles' }, brightness: 80 }],
  },
  {
    $id: 'PlayGroup',
    type: 'object',
    description: 'A group takes turns.',
    required: ['group'],
    properties: { group: { type: 'string', description: 'The id of the group.', minLength: 1, maxLength: 100 } },
  },
  {
    $id: 'PlayShow',
    type: 'object',
    description: 'One show is on.',
    required: ['show'],
    properties: { show: { type: 'string', description: 'The id of the show.', minLength: 1, maxLength: 100 } },
  },
  {
    $id: 'SlotConflict',
    type: 'object',
    description: 'Somebody else has changed this slot since `was`.',
    required: ['error', 'now'],
    properties: {
      error: { type: 'string', description: 'Always this.', const: 'changed meanwhile' },
      now: {
        anyOf: [{ $ref: 'TimetableSlot#' }, { type: 'null' }],
        description: 'How the slot is now. `null`: it is gone.',
      },
    },
    examples: [
      {
        error: 'changed meanwhile',
        now: {
          id: 's-1',
          days: [1, 2, 3, 4, 5, 6, 7],
          start: '22:00',
          play: { group: 'g-night' },
          every_min: 30,
          brightness: 40,
        },
      },
    ],
  },
];

export const requests = {
  'POST /api/timetable': {
    operationId: 'changeTimetable',
    tags: ['Timetable'],
    summary: 'Changes the timetable, or goes back to it',
    description: 'Any of these. The slot of this moment starts at once if it is another one now.\n\n' +
      'Two people may be at the same slot: `was` is the slot as it was when it was opened. If it is another one ' +
      'by now, or gone, the answer is 409. If it is already as asked for, all is well. Without `was` nobody ' +
      'compares.',
    querystring: OF_TREE,
    body: {
      type: 'object',
      refusal: 'these times make no sense',
      properties: {
        on: { type: 'boolean', description: 'Whether it counts.' },
        slot: { $ref: 'WantedSlot#' },
        remove: { type: 'string', description: 'The id of a slot to be taken away.' },
        was: { $ref: 'TimetableSlot#' },
        slots: {
          type: 'array',
          description: 'All slots, in place of those there are. Only for the first ones: it undoes what others ' +
            'have changed.',
          items: { $ref: 'WantedSlot#' },
          maxItems: 100,
        },
        copy: {
          type: 'string',
          description: 'The id of another tree: its slots take the place of those here.',
          pattern: TREE_ID,
        },
        follow: {
          type: 'boolean',
          description: '`true`: back to the timetable, after somebody chose something else.',
        },
      },
      examples: [
        {
          on: true,
          slot: {
            id: 's-1',
            days: [1, 2, 3, 4, 5, 6, 7],
            start: '22:00',
            play: { group: 'g-night' },
            every_min: 30,
            brightness: 40,
          },
        },
        {
          slot: {
            id: 's-1',
            days: [1, 2, 3, 4, 5, 6, 7],
            start: '21:00',
            play: { group: 'g-night' },
            every_min: 30,
            brightness: 40,
          },
          was: {
            id: 's-1',
            days: [1, 2, 3, 4, 5, 6, 7],
            start: '22:00',
            play: { group: 'g-night' },
            every_min: 30,
            brightness: 40,
          },
        },
        { remove: 's-1' },
        { follow: true },
      ],
    },
    response: {
      200: NEW_STATE,
      400: refused({
        'these times make no sense': 'Something in a slot is out of its range, two have the same `id`, there are ' +
          'more than 100, or there is no tree to copy from.',
      }),
      401: NOT_SIGNED_IN,
      404: UNKNOWN_TREE,
      409: { description: 'Somebody else was faster.', $ref: 'SlotConflict#' },
      507: NOT_SAVED,
      default: REFUSED,
    },
  },
};
