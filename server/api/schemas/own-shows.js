/* What somebody made: groups, profiles, recipes, effects of their own. See index.js. */
import { BLOCKS } from '../../../effects/engine/blocks/index.js';
import { BLENDS, LIMITS, MOODS } from '../../../effects/engine/recipes/recipe.js';
import {
  NEW_STATE, NOT_SAVED, NOT_SIGNED_IN, OF_TREE, REFUSED,
  STATE_AND_ID, UNKNOWN_TREE, refused,
} from './answers.js';

const BLOCK_IDS = BLOCKS.map(({ id }) => id);

export const shared = [
  {
    $id: 'Group',
    type: 'object',
    description: 'Shows that belong together and can take turns.',
    required: ['id', 'name', 'shows'],
    properties: {
      id: { type: 'string', description: '`favourites` for the first one.' },
      name: {
        type: 'string',
        description: 'Empty for `favourites`, `g-calm`, `g-party` and `g-night`, which come with the program, ' +
          'until somebody gives them a name: the page has a text for each.',
        maxLength: 60,
      },
      shows: {
        type: 'array',
        description: 'Its shows. An id may mean nothing any more: whoever plays the group leaves it out.',
        items: { type: 'string', description: 'The id of a show.' },
      },
    },
    examples: [{ id: 'g-bmtvnfjp', name: 'Evening', shows: ['candles', 'aurora'] }],
  },
  {
    $id: 'Profile',
    type: 'object',
    description: "An effect with settings of one's own, under a name of its own.",
    required: ['id', 'name', 'effect', 'params'],
    properties: {
      id: { type: 'string', description: 'Begins with `p-`.' },
      name: { type: 'string', description: 'What it is called.', maxLength: 60 },
      effect: { type: 'string', description: 'The id of the effect it is made of.' },
      params: { $ref: 'Params#' },
      flashes: {
        type: 'boolean',
        description: 'Whether it flashes. Missing until that was measured, which begins by itself and takes some ' +
          'seconds.',
      },
    },
    examples: [{ id: 'p-929n8flj', name: 'Few candles', effect: 'candles', params: { count: 9 }, flashes: false }],
  },
  {
    $id: 'Recipe',
    type: 'object',
    description: 'An effect made of layers: data, not a program.',
    required: ['id', 'name', 'layers'],
    properties: {
      id: { type: 'string', description: 'Begins with `r-`.' },
      name: { type: 'string', description: 'What it is called.', maxLength: 60 },
      mood: { type: 'string', enum: MOODS, description: '`night` keeps everything dim.' },
      layers: {
        type: 'array',
        description: 'The first one lies at the bottom.',
        items: { $ref: 'Layer#' },
        minItems: 1,
        maxItems: LIMITS.layers,
      },
      flashes: { type: 'boolean', description: 'Whether it flashes. Missing until that was measured.' },
    },
    examples: [
      {
        id: 'r-vqagb3px',
        name: 'My lake',
        mood: 'calm',
        layers: [{ block: 'rings', size: 1.5 }, { block: 'sparkle' }],
        flashes: false,
      },
    ],
  },
  {
    $id: 'Layer',
    type: 'object',
    description: 'One layer of a recipe. Besides these every block has settings of its own, with a name, a range ' +
      'and a usual value: the table is in ' +
      '[AGENTS.md](https://github.com/henkosch/fairytree/blob/main/AGENTS.md#a-recipe). What has its usual ' +
      'value is left out.',
    required: ['block'],
    properties: {
      block: { type: 'string', enum: BLOCK_IDS, description: 'What it paints. Only one layer may be a `beat`.' },
      blend: {
        type: 'string',
        enum: BLENDS,
        description: 'How it meets the layers below: its light is added, it hides them where it shines, it is a ' +
          'coloured glass in front of them, or they show only where it shines. The usual one depends on the block.',
      },
      strength: { type: 'number', description: 'How strong it is.', minimum: 0, maximum: 1 },
      seed: {
        type: 'integer',
        description: 'Another number arranges the same another way.',
        minimum: 1,
        maximum: 9999,
      },
      hidden: { type: 'boolean', description: 'It is kept, but not drawn.' },
      colors: {
        type: 'array',
        description: 'Its colours.',
        items: { type: 'string', description: 'A colour.', pattern: '^#[0-9a-fA-F]{6}$' },
        minItems: 1,
        maxItems: 6,
      },
    },
    additionalProperties: { anyOf: [{ type: 'number' }, { type: 'string' }] },
  },
  {
    $id: 'OwnEffect',
    type: 'object',
    description: 'An effect somebody wrote as a file in `data/effects`. It was tried and works.',
    required: ['id', 'file', 'version', 'defaults', 'titles', 'stories', 'flashes'],
    properties: {
      id: { type: 'string', description: '`own-` and the name of the file.' },
      file: { type: 'string', description: 'The name of the file.' },
      version: {
        type: 'string',
        description: 'Another one whenever the file is another one. The text that was tried is at ' +
          '`/own-effects/VERSION/FILE`.',
      },
      mood: { type: 'string', enum: MOODS, description: 'If the file says one.' },
      sound: { type: 'boolean', description: 'Whether it moves to sound.' },
      defaults: { description: 'Its settings with their usual values.', $ref: 'Params#' },
      titles: { description: 'What it is called.', $ref: 'Texts#' },
      stories: { description: 'What its card tells.', $ref: 'Texts#' },
      flashes: { type: 'boolean', description: 'Whether it flashes on any tree of this home.' },
    },
    examples: [
      {
        id: 'own-snow',
        file: 'snow.js',
        version: '3f2a9c01b7',
        mood: 'calm',
        sound: false,
        defaults: { pace: 2 },
        titles: { en: 'Snow' },
        stories: {},
        flashes: false,
      },
    ],
  },
  {
    $id: 'BrokenEffect',
    type: 'object',
    description: 'A file in `data/effects` that cannot be used, or an effect that made a mistake on the tree.',
    required: ['file', 'message'],
    properties: {
      file: { type: 'string', description: 'The name of the file.' },
      line: { type: 'integer', description: 'Where the mistake is, if that is known.', minimum: 1 },
      message: { type: 'string', description: 'What is wrong, in English.' },
      reason: {
        type: 'string',
        description: 'The key of our own text about it (`shared/locales/LANGUAGE/own.js`). Missing if JavaScript ' +
          'itself says what is wrong.',
      },
      values: { type: 'object', description: 'What belongs into that text.', additionalProperties: true },
      playing: { type: 'boolean', description: 'It made the mistake while it was playing.', const: true },
    },
    examples: [{ file: 'rain.js', line: 12, message: 'drop is not defined' }],
  },
  {
    $id: 'Texts',
    type: 'object',
    description: 'A text in one or several languages, by the two letters of the language.',
    additionalProperties: { type: 'string' },
    examples: [{ en: 'Snow', hu: 'Hó' }],
  },
];

export const requests = {
  'POST /api/favourite': {
    operationId: 'starShow',
    tags: ['Groups and own shows'],
    summary: 'Puts a show into a group or takes it out',
    querystring: OF_TREE,
    body: {
      type: 'object',
      refusal: 'unknown effect or group',
      required: ['id', 'on'],
      properties: {
        id: { type: 'string', description: 'The id of the show.', maxLength: 100 },
        on: { type: 'boolean', description: '`true`: into the group.' },
        group: { type: 'string', description: 'The id of the group. Without it the favourites.' },
      },
      examples: [{ id: 'candles', on: true }],
    },
    response: {
      200: NEW_STATE,
      400: refused({ 'unknown effect or group': 'There is no such show or group.' }),
      401: NOT_SIGNED_IN,
      404: UNKNOWN_TREE,
      507: NOT_SAVED,
      default: REFUSED,
    },
  },
  'POST /api/group': {
    operationId: 'saveGroup',
    tags: ['Groups and own shows'],
    summary: 'Makes a group, or changes one',
    description: 'Without `id` a new one, and then it needs a name. Otherwise what is given is changed. At most 200.',
    querystring: OF_TREE,
    body: {
      type: 'object',
      refusal: 'a group needs a name and known shows',
      properties: {
        id: { type: 'string', description: 'Of the group that is changed.' },
        name: { type: 'string', description: 'At most 60 letters are kept.' },
        shows: {
          type: 'array',
          description: 'All its shows, in place of those before.',
          items: { type: 'string', description: 'The id of a show.', maxLength: 100 },
        },
      },
      examples: [{ name: 'Evening', shows: ['candles', 'aurora'] }],
    },
    response: {
      200: STATE_AND_ID,
      400: refused({
        'a group needs a name and known shows': 'One of these is missing, there is no group with this `id`, or ' +
          'there are too many.',
      }),
      401: NOT_SIGNED_IN,
      404: UNKNOWN_TREE,
      507: NOT_SAVED,
      default: REFUSED,
    },
  },
  'POST /api/profile': {
    operationId: 'saveProfile',
    tags: ['Groups and own shows'],
    summary: "Saves an effect with settings of one's own, or changes such a profile",
    description: 'Without `id` a new one, and then it needs a name and an effect. Otherwise what is given is ' +
      'changed. If the tree shows just this, it goes on as the profile. At most 200.',
    querystring: OF_TREE,
    body: {
      type: 'object',
      refusal: 'a profile needs a name and a known effect',
      properties: {
        id: { type: 'string', description: 'Of the profile that is changed.' },
        name: { type: 'string', description: 'At most 60 letters are kept.' },
        effect: {
          type: 'string',
          description: 'The id of the effect. Of a profile that is there it cannot be changed: then this is left out.',
        },
        params: {
          description: "What differs from the effect's own settings: all of it, in place of what was there before.",
          $ref: 'WantedParams#',
        },
      },
      examples: [{ name: 'Few candles', effect: 'candles', params: { count: 9 } }],
    },
    response: {
      200: STATE_AND_ID,
      400: refused({
        'a profile needs a name and a known effect': 'One of these is missing, there is no profile with this `id`, ' +
          'or there are too many.',
      }),
      401: NOT_SIGNED_IN,
      404: UNKNOWN_TREE,
      507: NOT_SAVED,
      default: REFUSED,
    },
  },
  'POST /api/recipe': {
    operationId: 'saveRecipe',
    tags: ['Groups and own shows'],
    summary: 'Saves an effect made of layers',
    description: 'With the `id` of an own recipe the whole recipe takes the place of that one. Without it, or ' +
      'with an `id` that nobody knows, it is a new one. If the tree shows just these layers, it goes on as the ' +
      'recipe. At most 200.',
    querystring: OF_TREE,
    body: {
      type: 'object',
      refusal: 'not a good recipe',
      required: ['name', 'layers'],
      properties: {
        id: { type: 'string', description: 'Of the recipe that is replaced.' },
        name: { type: 'string', description: '1 to 60 letters.' },
        mood: { type: 'string', enum: MOODS, description: '`night` keeps everything dim.' },
        layers: {
          type: 'array',
          description: 'The first one lies at the bottom.',
          items: { $ref: 'Layer#' },
          minItems: 1,
          maxItems: LIMITS.layers,
        },
        flashes: { type: 'boolean', description: 'Is left out: it is measured here.' },
      },
      additionalProperties: false,
      examples: [{ name: 'My lake', mood: 'calm', layers: [{ block: 'rings', size: 1.5 }, { block: 'sparkle' }] }],
    },
    response: {
      200: STATE_AND_ID,
      400: refused({
        'not a good recipe': 'Something in it is unknown or out of its range, or there are too many. What it is, ' +
          'only the page says: it checks first, with `checkRecipe` in `effects/engine/recipes/recipe.js`.',
      }),
      401: NOT_SIGNED_IN,
      404: UNKNOWN_TREE,
      507: NOT_SAVED,
      default: REFUSED,
    },
  },
  'POST /api/remove': {
    operationId: 'removeOwn',
    tags: ['Groups and own shows'],
    summary: 'Removes a profile, a recipe or a group',
    description: 'A profile or recipe also goes from all groups. If it is on just now, the picture stays: a ' +
      'profile goes on as its effect with the same settings, a recipe as `r-new`. The favourites cannot be ' +
      'removed.',
    querystring: OF_TREE,
    body: {
      type: 'object',
      refusal: 'nothing to remove',
      required: ['id'],
      properties: { id: { type: 'string', description: 'Its id.' } },
      examples: [{ id: 'p-929n8flj' }],
    },
    response: {
      200: NEW_STATE,
      400: refused({ 'nothing to remove': 'There is no such thing.' }),
      401: NOT_SIGNED_IN,
      404: UNKNOWN_TREE,
      507: NOT_SAVED,
      default: REFUSED,
    },
  },
  'POST /api/clip': {
    operationId: 'sendClip',
    tags: ['Groups and own shows'],
    summary: 'Sends the video for the card of an own show',
    description: 'The server makes it small (ffmpeg), which takes some seconds; what comes after 20 seconds is ' +
      'left out. It is then at `/own-clips/ID.mp4`, with a still picture at `/own-clips/ID.jpg`. The video of a ' +
      'profile goes when the profile gets other settings.',
    querystring: {
      type: 'object',
      required: ['id'],
      properties: {
        id: {
          type: 'string',
          refusal: 'unknown effect',
          pattern: '^[\\w-]+$',
          description: 'The id of an own show. Videos of effects that come with the program are only taken if ' +
            'the server was started with `--film`.',
          examples: ['p-929n8flj'],
        },
      },
    },
    body: {
      description: 'The video, at most 50 MB. What it is, its first bytes say, whatever its type.',
      content: {
        'video/webm': { schema: { type: 'string', format: 'binary' } },
        'video/mp4': { schema: { type: 'string', format: 'binary' } },
      },
    },
    response: {
      200: { description: 'It is there.', $ref: 'Ok#' },
      400: refused({ 'unknown effect': 'There is no such show.' }),
      401: NOT_SIGNED_IN,
      403: refused({ 'start the server with --film for that': 'It is an effect that comes with the program.' }),
      409: refused({
        busy: 'Three videos are being received or made already: send it again later.',
        'changed meanwhile': 'The show has other settings now, or is gone.',
      }),
      415: refused({ 'send a webm or mp4 video': 'It is neither.' }),
      500: refused({ 'could not convert': 'ffmpeg failed, or the disk is full; the log says why.' }),
      501: refused({ 'no ffmpeg': 'It is not installed on the computer of the server.' }),
      507: refused({ 'no space': 'The disk of the computer is nearly full.' }),
      default: REFUSED,
    },
  },
};
