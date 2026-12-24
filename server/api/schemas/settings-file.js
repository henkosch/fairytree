/* All settings as one file: saving it, looking into one, and going back to it. What the file is for, and why it is as it
 * is: docs/contracts/settings-file.md. See index.js. */
import { RATES } from '../../../shared/frame-rate.js';
import { LANGUAGES } from '../../home-assistant/names.js';
import { FORMAT, PROGRAM } from '../../backup/settings-check.js';
import { NOT_SAVED, NOT_SIGNED_IN, REFUSED, TREE_ID } from './answers.js';

const YES_OR_NO = { type: 'boolean' };
const ONE_TREE = {
  type: 'object',
  description: 'One tree. What was never set is left out, and has its usual value after restoring.',
  required: ['id'],
  properties: {
    id: { type: 'string', description: 'The first tree, `1`, is always there.', pattern: TREE_ID },
    name: { type: 'string', description: 'If somebody gave it one.', maxLength: 100 },
    brightness: { type: 'integer', description: 'In percent.', minimum: 5, maximum: 100 },
    receive: {
      type: 'object',
      description: 'Whether other light programs may play on it.',
      properties: {
        on: { ...YES_OR_NO, description: 'They may.' },
        port: { type: 'integer', description: 'Where they are heard.', minimum: 1024, maximum: 65535 },
      },
    },
    microphone: {
      type: 'object',
      description: 'Which separate microphone device it follows.',
      properties: {
        sensitivity: { type: 'number', description: '0 is the usual one.', minimum: -1, maximum: 1 },
        device: { type: ['string', 'null'], description: 'The device it follows. `null`: whichever there is.' },
      },
    },
    turns: {
      type: 'object',
      description: 'The group that takes turns.',
      properties: {
        on: { ...YES_OR_NO, description: 'It does.' },
        group: { type: 'string', description: 'Its id.' },
      },
    },
    timetable: {
      type: 'object',
      description: 'What is on at which time of the week.',
      required: ['on', 'slots'],
      properties: {
        on: { ...YES_OR_NO, description: 'It counts.' },
        slots: { type: 'array', description: 'All of them.', items: { $ref: 'TimetableSlot#' }, maxItems: 100 },
      },
    },
    look: { $ref: 'Look#' },
    strings: { type: 'array', description: 'What hangs on it.', items: { $ref: 'SetupEntry#' }, maxItems: 50 },
    layout: { $ref: 'Layout#' },
    layout_before: {
      anyOf: [{ $ref: 'Layout#' }, { type: 'null' }],
      description: 'The layout one can go back to. `null` is the ready-made tree.',
    },
  },
};

export const shared = [
  {
    $id: 'SettingsFile',
    type: 'object',
    description: 'Everything somebody has set up. Not in it are the password, the connection to Home Assistant, videos, ' +
      'and what is on just now.',
    required: ['program', 'format', 'saved', 'trees'],
    properties: {
      program: { type: 'string', const: PROGRAM, description: 'So that no other file is taken for one.' },
      format: {
        type: 'integer',
        description: `Now ${FORMAT}. A higher number: only a newer version of the program understands it.`,
        minimum: 1,
      },
      version: { type: 'string', description: 'Of the program that wrote it.' },
      saved: { type: 'string', description: 'When (ISO 8601).', format: 'date-time' },
      home: {
        type: 'object',
        description: 'What holds for all trees.',
        properties: {
          flashing: { ...YES_OR_NO, description: 'Whether anything may flash.' },
          fps: { type: 'integer', enum: RATES, description: 'The most pictures a second for the lights.' },
          home_assistant_language: {
            type: 'string', enum: LANGUAGES, description: 'In which the shows are called there.',
          },
        },
      },
      trees: { type: 'array', description: 'All trees.', items: ONE_TREE, minItems: 1, maxItems: 10 },
      groups: { type: 'array', description: 'All groups.', items: { $ref: 'Group#' }, maxItems: 200 },
      profiles: {
        type: 'array',
        description: 'Without `flashes`: that is found out anew.',
        items: { $ref: 'Profile#' },
        maxItems: 200,
      },
      recipes: { type: 'array', description: 'Without `flashes`, too.', items: { $ref: 'Recipe#' }, maxItems: 200 },
      effects: {
        type: 'object',
        description: 'The files of `data/effects`: the text of each, by its name.',
        additionalProperties: { type: 'string' },
      },
    },
    examples: [
      {
        program: PROGRAM,
        format: FORMAT,
        version: '1.0.0',
        saved: '2026-12-23T17:00:00.000Z',
        home: { flashing: true, fps: 30 },
        trees: [
          {
            id: '1',
            brightness: 60,
            strings: [
              { name: 'Lower string', driver: 'govee', address: '192.0.2.10', id: '11:22:33:44:55:66', leds: 200 },
            ],
          },
        ],
        profiles: [{ id: 'p-929n8flj', name: 'Few candles', effect: 'candles', params: { count: 9 } }],
        recipes: [],
        effects: {},
      },
    ],
  },
  {
    $id: 'AboutSettings',
    type: 'object',
    description: 'What is in a file with settings: when it was saved, and how many of each.',
    required: ['saved', 'version', 'trees', 'strings', 'leds', 'slots', 'groups', 'profiles', 'recipes', 'effects'],
    properties: {
      saved: { type: 'string', description: 'When (ISO 8601).', format: 'date-time' },
      version: { type: 'string', description: 'Of the program that wrote it. May be empty.' },
      trees: { type: 'integer', description: 'Trees.', minimum: 1 },
      strings: { type: 'integer', description: 'Strings on all of them.', minimum: 0 },
      leds: { type: 'integer', description: 'LEDs on all of these.', minimum: 0 },
      slots: { type: 'integer', description: 'Slots in all timetables.', minimum: 0 },
      groups: { type: 'integer', description: 'Groups with a name that somebody gave them.', minimum: 0 },
      profiles: { type: 'integer', description: 'Profiles.', minimum: 0 },
      recipes: { type: 'integer', description: 'Effects made of layers.', minimum: 0 },
      effects: { type: 'integer', description: 'Effects that somebody wrote.', minimum: 0 },
      no_way_back: {
        anyOf: [{ $ref: 'WrongPart#' }, { type: 'null' }],
        description: 'Only when a file is looked into: why the present settings could not be restored afterwards. ' +
          '`null`: they could.',
      },
    },
    examples: [
      {
        saved: '2026-12-23T17:00:00.000Z', version: '1.0.0',
        trees: 1, strings: 2, leds: 400, slots: 3, groups: 1, profiles: 2, recipes: 1, effects: 0,
        no_way_back: null,
      },
    ],
  },
  {
    $id: 'WrongPart',
    type: 'object',
    description: 'The part of the settings that cannot be used.',
    required: ['part', 'reason'],
    properties: {
      part: {
        type: 'string',
        enum: [
          'file', 'home', 'trees', 'brightness', 'receive', 'music', 'groups', 'timetable', 'look', 'strings', 'layout',
          'profiles', 'recipes', 'effects',
        ],
        description: 'Which one. The page has a text for each.',
      },
      reason: { type: 'string', description: 'What is wrong with it, in English.' },
      tree: { type: 'string', description: 'The id of the tree it is about.', pattern: TREE_ID },
      name: { type: 'string', description: 'The name of that tree, if it has one.' },
    },
  },
  {
    $id: 'RefusedSettings',
    type: 'object',
    description: 'Why settings cannot be saved or restored.',
    required: ['error'],
    properties: {
      error: {
        type: 'string',
        enum: ['not ours', 'newer', 'part', 'cannot be saved'],
        description: '`not ours`: it is another file. `newer`: a newer version of the program wrote it. `part`: one ' +
          'part of it cannot be that. `cannot be saved`: the present settings have such a part, so they could not be restored.',
      },
      version: { type: 'string', description: 'With `newer`: the one that wrote it.' },
      part: { type: 'string', description: 'As in `WrongPart`, and so are the rest.' },
      reason: { type: 'string', description: 'What is wrong with it, in English.' },
      tree: { type: 'string', description: 'The id of the tree it is about.', pattern: TREE_ID },
      name: { type: 'string', description: 'The name of that tree, if it has one.' },
    },
    examples: [{ error: 'part', part: 'brightness', reason: 'it is 5 to 100', tree: '2', name: 'Balcony' }],
  },
];

const TAGS = ['Saving and restoring'];
const NOT_ONE_OF_OURS = { description: 'The file cannot be used, and why.', $ref: 'RefusedSettings#' };
const FILE = { $ref: 'SettingsFile#' };
const NOW = 'All settings are those of the file, and all strings play.';
/** What restoring can be refused with, each word with the reason for it. */
const NOT_NOW = '`the lights are not played from here`: the server was started with `--no-players`. `busy`: others are ' +
  'just being restored. `measuring`: a measuring pattern is on.';

export const requests = {
  'GET /api/settings-backup': {
    operationId: 'saveSettings',
    tags: TAGS,
    summary: 'Gives everything that is set as one file',
    description: 'It is checked before, so nobody finds out that it is of no use when they need it.',
    response: {
      200: { description: 'The file.', ...FILE },
      401: NOT_SIGNED_IN,
      409: { description: 'Such a file could not be restored.', $ref: 'RefusedSettings#' },
      default: REFUSED,
    },
  },
  'POST /api/settings-backup/check': {
    operationId: 'checkSettings',
    tags: TAGS,
    summary: 'Tells what is in such a file, and whether it can be used',
    description: 'Nothing is changed. The body may have 10 MB.',
    body: FILE,
    response: {
      200: { description: 'What is in it.', $ref: 'AboutSettings#' },
      400: NOT_ONE_OF_OURS,
      401: NOT_SIGNED_IN,
      default: REFUSED,
    },
  },
  'POST /api/settings-backup/restore': {
    operationId: 'restoreSettings',
    tags: TAGS,
    summary: 'Goes back to the settings in such a file',
    description: 'They take the place of everything that is set, in one step. Lights that are off stay off. The body may ' +
      'have 10 MB.',
    body: FILE,
    response: {
      200: { description: NOW, $ref: 'AboutSettings#' },
      400: NOT_ONE_OF_OURS,
      401: NOT_SIGNED_IN,
      409: { description: NOT_NOW, $ref: 'Error#', examples: [{ error: 'measuring' }] },
      507: NOT_SAVED,
      default: REFUSED,
    },
  },
  'GET /api/settings-backup/before': {
    operationId: 'getSettingsBefore',
    tags: TAGS,
    summary: 'Tells what was set before the last time settings were restored',
    response: {
      200: {
        description: 'What was in it. `null`: there is nothing, or it could not be restored.',
        anyOf: [{ $ref: 'AboutSettings#' }, { type: 'null' }],
        examples: [null],
      },
      401: NOT_SIGNED_IN,
      default: REFUSED,
    },
  },
  'POST /api/settings-backup/undo': {
    operationId: 'undoSettings',
    tags: TAGS,
    summary: 'Goes back to what was set before',
    description: 'What is set now takes its place, so this can be undone, too. Somebody else may restore settings at the ' +
      'same time: `saved` says what is meant.',
    body: {
      type: 'object',
      required: ['saved'],
      properties: {
        saved: {
          type: 'string',
          description: 'That of `GET /api/settings-backup/before`, as somebody was shown it.',
        },
      },
      examples: [{ saved: '2026-12-23T17:00:00.000Z' }],
    },
    response: {
      200: { description: NOW, $ref: 'AboutSettings#' },
      400: NOT_ONE_OF_OURS,
      401: NOT_SIGNED_IN,
      409: {
        description: `\`nothing to undo\`: nothing was restored yet. \`changed meanwhile\`: other settings were restored since ` +
          `then, so it is something else that could be undone. ${NOT_NOW}`,
        $ref: 'Error#',
        examples: [{ error: 'changed meanwhile' }],
      },
      507: NOT_SAVED,
      default: REFUSED,
    },
  },
};
