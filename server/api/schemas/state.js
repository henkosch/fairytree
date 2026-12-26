/* What the tree is doing just now, and where its LEDs are. See index.js. */
import { RATES } from '../../../shared/frame-rate.js';
import { NOT_SIGNED_IN, OF_TREE, REFUSED, TREE_ID, UNKNOWN_TREE } from './answers.js';

export const shared = [
  {
    $id: 'State',
    type: 'object',
    description: 'Everything there is to know about one tree, and what it shares with the other trees of the ' +
      'home. Whoever changes something gets the new state as the answer. The page asks for it every three seconds.',
    required: [
      'version', 'page', 'set_up', 'measured', 'look', 'drawn', 'show', 'shown_s', 'live', 'received', 'light_show',
      'microphone', 'brightness', 'moment', 'unsaved', 'flashing', 'fps', 'rotate', 'group', 'next_s', 'by_timetable', 'by',
      'stopped',
      'timetable', 'strings', 'favourites', 'groups', 'profiles', 'recipes', 'effects', 'broken', 'marks', 'clips',
      'players', 'password', 'home_assistant',
    ],
    properties: {
      version: { type: 'string', description: 'The version of the program.' },
      page: {
        type: 'string',
        description: 'Another one when the files of the page have changed: an open page loads itself anew then.',
      },
      set_up: { type: 'boolean', description: 'False: no lights yet, it plays on simulated strings.' },
      measured: {
        type: 'boolean',
        description: 'Somebody measured where its LEDs are. Such a map is never given up for a sample.',
      },
      look: {
        anyOf: [{ $ref: 'Look#' }, { type: 'null' }],
        description: 'How the tree looks in the picture, as far as somebody said. `null`: nobody did.',
      },
      drawn: {
        type: 'string',
        description: 'Another one whenever the layout is another one, so the page asks for the layout again.',
      },
      show: { $ref: 'ShownShow#' },
      shown_s: {
        type: 'number',
        description: 'For how many seconds the show has been on. Better than `show.since`: the clocks of two ' +
          'devices rarely agree.',
        minimum: 0,
      },
      live: {
        type: 'boolean',
        description: 'A page sends pictures of code on trial, and they cover the show.',
      },
      received: { $ref: 'ReceivedPictures#' },
      light_show: {
        anyOf: [{ $ref: 'PlayedLightShow#' }, { type: 'null' }],
        description: 'A light show plays on this tree, or is being made ready for it. While it plays it covers the show.',
      },
      microphone: { $ref: 'Microphone#' },
      brightness: { type: 'integer', description: 'In percent.', minimum: 5, maximum: 100 },
      moment: {
        anyOf: [{ $ref: 'Moment#' }, { type: 'null' }],
        description: '`show` or `brightness` is only there for a moment, and then goes back to what was ' +
          '(`POST` `/api/moment`). `null`: they are not.',
      },
      unsaved: {
        type: 'array',
        description: 'What holds just now but could not be saved, because the disk is full or another program holds ' +
          'the file. After a restart it may be another one. It is tried again until it is saved. `show`: what is on, ' +
          'and its settings.',
        items: { type: 'string', enum: ['brightness', 'show'] },
      },
      flashing: { type: 'boolean', description: 'Whether anything may flash, in the whole home.' },
      fps: {
        type: 'integer',
        enum: RATES,
        description: 'The most pictures a second for the lights, in the whole home. What a string gets just now ' +
          'is in `strings`.',
      },
      rotate: { type: 'boolean', description: 'A group takes turns now, by hand or by the timetable.' },
      group: {
        type: 'string',
        description: 'The id of the group that takes turns; if none does, of the one that would.',
      },
      next_s: {
        type: ['integer', 'null'],
        description: 'Seconds until the next show, or until the next slot of the timetable. `null` when nothing ' +
          'takes turns, or there is no other show in the group. While a light show or another effect for a moment ' +
          'covers the show, its turn stands still.',
        minimum: 0,
      },
      by_timetable: { type: 'boolean', description: 'The timetable lets them take turns, and not somebody by hand.' },
      by: {
        type: 'string',
        enum: ['timetable', 'group', 'hand'],
        description: 'Who decided what is on, also that the lights are off: the timetable, somebody who has a group ' +
          'take turns, or somebody by hand. What covers it for a moment does not count.',
      },
      stopped: {
        type: ['string', 'null'],
        description: 'The id of a show that was taken off because it flashes. For two minutes, until somebody ' +
          'chooses another, or until flashing is allowed again.',
      },
      timetable: { $ref: 'Timetable#' },
      strings: {
        type: 'array',
        description: 'The strings of the tree. Empty if this server only shows pages (`players`).',
        items: { $ref: 'String#' },
      },
      favourites: {
        type: 'array',
        description: 'The shows of the first group. The same as `groups[0].shows`.',
        items: { type: 'string', description: 'The id of a show.' },
      },
      groups: {
        type: 'array',
        description: 'All groups. The first one is the favourites and cannot be removed.',
        items: { $ref: 'Group#' },
      },
      profiles: {
        type: 'array',
        description: "Effects saved with settings of one's own.",
        items: { $ref: 'Profile#' },
      },
      recipes: { type: 'array', description: 'Effects somebody made of layers.', items: { $ref: 'Recipe#' } },
      effects: {
        type: 'array',
        description: 'Effects somebody wrote as files in `data/effects`. The ones that come with the program are ' +
          'not listed.',
        items: { $ref: 'OwnEffect#' },
      },
      broken: {
        type: 'array',
        description: 'Files in `data/effects` that cannot be used.',
        items: { $ref: 'BrokenEffect#' },
      },
      marks: {
        type: 'array',
        description: 'Effects of the program that flash on a tree of this home, although they do not on others.',
        items: { type: 'string', description: 'The id of an effect.' },
      },
      clips: {
        type: 'object',
        description: 'Own shows that have a video: the id of the show, and when the video was made, in ' +
          'milliseconds since 1970. It is at `/own-clips/ID.mp4`, a still picture of it at `/own-clips/ID.jpg`.',
        additionalProperties: { type: 'integer' },
      },
      players: {
        type: 'boolean',
        description: 'False: this server only shows pages (`--no-players`), and no lights are played from here.',
      },
      password: { type: 'boolean', description: 'A password is set.' },
      home_assistant: {
        type: ['string', 'null'],
        enum: [null, 'only', 'open'],
        description: 'If the program runs as an app of Home Assistant: `only` (the page opens nowhere else, so a ' +
          'password is of no use) or `open` (at its port, too).',
      },
      tree: {
        type: 'string',
        description: 'The id of the tree this is about. Only in a home with several trees.',
        pattern: TREE_ID,
      },
      trees: { type: 'array', description: 'All trees. Only in a home with several.', items: { $ref: 'Tree#' } },
      saved: {
        type: 'string',
        description: 'The id of what was just made or changed. Only in the answers to `POST` `/api/group`, ' +
          '`/api/profile`, `/api/recipe` and `/api/tree`.',
      },
    },
    examples: [
      {
        version: '1.0.0',
        page: '22b5a47eb0',
        set_up: true,
        measured: false,
        look: { fir: 'spruce', height: 1.5 },
        drawn: '333f4e16',
        show: { id: 'candles', params: { count: 9 }, since: '2026-12-23T23:40:35.603Z', fade_s: 1 },
        shown_s: 754.2,
        live: false,
        received: { on: false, port: 5050, trouble: null, leds: 400, from: null, sent: null, shown: false, why: null },
        light_show: null,
        microphone: { device: null, sensitivity: 0.2, by: null, from: null, hears: false, devices: [], trouble: null },
        brightness: 40,
        moment: null,
        unsaved: [],
        rotate: false,
        group: 'favourites',
        next_s: null,
        by_timetable: false,
        by: 'hand',
        stopped: null,
        timetable: {
          on: true,
          slots: [
            {
              id: 's-1',
              days: [1, 2, 3, 4, 5, 6, 7],
              start: '22:00',
              play: { group: 'g-night' },
              every_min: 30,
              brightness: 40,
            },
          ],
          no_time: false,
          now: 's-1',
          by_hand: true,
          next: { id: 's-1', start: '22:00', day: 4, in_s: 76761 },
        },
        strings: [
          {
            name: 'Lower string',
            driver: 'govee',
            leds: 200,
            sharing: 1,
            points: 200,
            ok: true,
            detail: '',
            playing: true,
            fps: 30,
            late: 0,
            lost: 0,
            seen_s: 2,
          },
          {
            name: 'Upper string',
            driver: 'govee',
            leds: 200,
            sharing: 1,
            points: 200,
            ok: true,
            detail: '',
            playing: true,
            fps: 30,
            late: 0,
            lost: 0,
            seen_s: 2,
          },
        ],
        flashing: true,
        fps: 30,
        favourites: ['candles', 'aurora'],
        groups: [
          { id: 'favourites', name: '', shows: ['candles', 'aurora'] },
          { id: 'g-calm', name: '', shows: ['candles_drafty', 'flood'] },
          { id: 'g-night', name: '', shows: ['dragon', 'embers'] },
          { id: 'g-bmtvnfjp', name: 'Evening', shows: ['candles', 'aurora'] },
        ],
        profiles: [{ id: 'p-929n8flj', name: 'Few candles', effect: 'candles', params: { count: 9 }, flashes: false }],
        recipes: [
          {
            id: 'r-vqagb3px',
            name: 'My lake',
            mood: 'calm',
            layers: [{ block: 'rings', size: 1.5 }, { block: 'sparkle' }],
            flashes: false,
          },
        ],
        effects: [],
        broken: [],
        marks: [],
        players: true,
        password: false,
        home_assistant: null,
        clips: {},
      },
    ],
  },
  {
    $id: 'Moment',
    type: 'object',
    description: 'What is on only for a moment.',
    required: ['left_s', 'covers'],
    properties: {
      left_s: { type: 'integer', description: 'In so many seconds it is over.', minimum: 0 },
      covers: {
        type: 'boolean',
        description: 'It covers what is on with another show. Otherwise only the brightness is another one.',
      },
    },
    examples: [{ left_s: 12, covers: true }],
  },
  {
    $id: 'ShownShow',
    type: 'object',
    description: 'What is on, as it is seen. If nothing may flash, a show that nobody has checked yet is seen ' +
      'with the settings of its effect, or something else is in its place.',
    required: ['id', 'params', 'since', 'fade_s'],
    properties: {
      id: { type: ['string', 'null'], description: 'The id of the show. `null`: the lights are off.' },
      params: { $ref: 'Params#' },
      since: {
        type: 'string',
        description: 'When it began, by the clock of the server (ISO 8601).',
        format: 'date-time',
      },
      fade_s: { type: 'number', description: 'In how many seconds it blended in.', minimum: 0 },
    },
  },
  {
    $id: 'Params',
    type: 'object',
    description: 'Settings of an effect that differ from its usual ones, by name. Which there are depends on the ' +
      'effect: numbers, and colours as `[red, green, blue]` from 0 to 255. The only setting of `r-new` is ' +
      '`recipe`, the layers themselves.',
    additionalProperties: { anyOf: [{ type: 'number' }, { type: 'boolean' }, { type: 'array' }, { type: 'object' }] },
    examples: [{ count: 9 }],
  },
  {
    $id: 'WantedParams',
    type: 'object',
    description: 'Settings for an effect, by name, as `Params` has them. What the effect does not have, or what cannot be, ' +
      'is left out, and numbers are kept within their range.',
    additionalProperties: true,
    examples: [{ count: 9 }],
  },
  {
    $id: 'String',
    type: 'object',
    description: 'One string of lights, as it is just now.',
    required: ['name', 'driver', 'leds', 'sharing', 'points', 'ok', 'detail', 'playing', 'fps', 'late', 'lost', 'seen_s'],
    properties: {
      name: {
        type: 'string',
        description: 'What its owner calls it, empty if they did not say; then it is called by its number.',
      },
      driver: { type: 'string', description: 'The kind of lights: the id of a driver.' },
      leds: { type: 'integer', description: 'LEDs on the string.', minimum: 0 },
      sharing: {
        type: ['integer', 'null'],
        description:
          'So many LEDs next to each other always show one colour. 1 for nearly all lights: each LED has its own. Null: not known yet.',
        minimum: 1,
      },
      points: {
        type: 'integer',
        description: 'LEDs in the layout. If there are more or fewer on the string, what fits is played. 0 until ' +
          'its player has begun.',
        minimum: 0,
      },
      ok: { type: ['boolean', 'null'], description: 'The lights answer. `null`: not asked yet.' },
      detail: {
        type: 'string',
        description: 'Why the lights are not well, empty if they are. `no answer`; `port taken` (another program ' +
          'on this computer is using these lights); `another string` (something else answers at its address); ' +
          '`settings` (the driver cannot use the entry); `overlaps` (another string before it, on this tree or one ' +
          'before it, writes to the same part of the controller, so nobody plays on this one: only if the files were ' +
          "changed by hand, for the setup refuses that); or a driver's own words. With `ok: true` it says why " +
          'lights that answer are dark or faint: `taken over`, `switched off`, `turned down` (all three in their ' +
          'own app), `not shown` (they were told several times to show our pictures, and do not) or `no player` ' +
          '(the process that plays on them stops again and again; the log says why).',
      },
      playing: { type: 'boolean', description: 'It answers and gets pictures, or is switched off as it should be.' },
      fps: {
        type: 'integer',
        description: 'Pictures a second just now, 0 or 2 while the lights are off.',
        minimum: 0,
      },
      late: { type: 'integer', description: 'Pictures left out because they would have been late.', minimum: 0 },
      lost: { type: 'integer', description: 'Questions without an answer.', minimum: 0 },
      seen_s: {
        type: ['integer', 'null'],
        description: 'Seconds since the last answer. `null`: there was none.',
        minimum: 0,
      },
      unsure: {
        type: 'boolean',
        description: 'Only with lights that never answer, and then true: nobody can tell whether they shine.',
        const: true,
      },
    },
  },
  {
    $id: 'Layout',
    type: 'object',
    description: 'Where every LED is. One entry for each string, in their order.',
    required: ['strings'],
    properties: {
      strings: {
        type: 'array',
        description: 'The strings.',
        items: {
          type: 'object',
          description: 'One string.',
          required: ['points'],
          properties: {
            points: {
              type: 'array',
              description: 'In the order of the wire, from the controller on.',
              items: {
                type: 'array',
                description: 'An LED: `[x, y, z]`. `x` and `y` lie on the floor, `z` points up, in any unit.',
                items: { type: 'number' },
                minItems: 3,
                maxItems: 3,
              },
            },
            guessed: {
              type: 'boolean',
              description: 'Nobody measured this string: it was added to a measured tree later.',
              const: true,
            },
            of: {
              type: 'object',
              description: 'Whose LEDs these were, while no string is set up: what tells that string from others.',
              additionalProperties: { anyOf: [{ type: 'number' }, { type: 'string' }] },
            },
          },
        },
      },
      trunk: {
        type: 'array',
        description: 'Where the trunk is, `[x, y]`, if it is not in the middle of the LEDs.',
        items: { type: 'number' },
        minItems: 2,
        maxItems: 2,
      },
      wound: { $ref: 'Winding#' },
      guessed: {
        type: 'boolean',
        description: 'Nothing was measured: it was made of the answers about the winding, or of a sample.',
        const: true,
      },
    },
    examples: [
      {
        strings: [
          { points: [[0.105, 0.02, 0.98], [0.099, 0.045, 0.978], [0.09, 0.066, 0.975]] },
          { points: [[0.23, -0.01, 0.01], [0.22, 0.04, 0.012]] },
        ],
        wound: { turns: 9, from: 'top', stacked: true, clockwise: true },
        guessed: true,
      },
    ],
  },
  {
    $id: 'Winding',
    type: 'object',
    description: 'What the owner said about how the strings are wound.',
    properties: {
      turns: {
        type: 'number',
        description: 'How many times each string goes round; for stacked strings, all of them together.',
        minimum: 1,
        maximum: 60,
      },
      from: { type: 'string', enum: ['top', 'bottom'], description: 'Where the first LED is.' },
      clockwise: { type: 'boolean', description: 'The way round from the first LED on, seen from above.' },
      stacked: { type: 'boolean', description: 'One string above the other, instead of side by side.' },
      regular: { type: 'boolean', description: 'A perfect spiral, nothing left to chance.' },
      seed: { type: 'integer', description: 'Another number, another tree.', minimum: 1, maximum: 9999 },
    },
    examples: [{ turns: 9, from: 'top', stacked: true, clockwise: true }],
  },
];

export const requests = {
  'GET /api/state': {
    operationId: 'getState',
    tags: ['State'],
    summary: 'Tells everything about the tree',
    querystring: OF_TREE,
    response: {
      200: { description: 'The state.', $ref: 'State#' },
      401: NOT_SIGNED_IN,
      404: UNKNOWN_TREE,
      default: REFUSED,
    },
  },
  'GET /api/layout': {
    operationId: 'getLayout',
    tags: ['State'],
    summary: 'Tells where every LED is',
    description: 'The layout on which the tree is played: the stored one, with a place for every string, or one ' +
      'made for the strings there are. `drawn` in the state says when it is another one.',
    querystring: OF_TREE,
    response: {
      200: {
        description: 'The layout. `null`: the living-room tree that comes with the program ' +
          '(`shared/trees/living_room.js`).',
        anyOf: [{ $ref: 'Layout#' }, { type: 'null' }],
        examples: [
          {
            strings: [
              { points: [[0.105, 0.02, 0.98], [0.099, 0.045, 0.978], [0.09, 0.066, 0.975]] },
              { points: [[0.23, -0.01, 0.01], [0.22, 0.04, 0.012]] },
            ],
            wound: { turns: 9, from: 'top', stacked: true, clockwise: true },
            guessed: true,
          },
          null,
        ],
      },
      401: NOT_SIGNED_IN,
      404: UNKNOWN_TREE,
      default: REFUSED,
    },
  },
};
