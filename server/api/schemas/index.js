/* The web API as schemas: what every request takes and what it is answered. docs/api/openapi.json is made of them
 * (`npm run api-docs`), and the tests compare them with what the server answers.
 *
 * They have the form of Fastify's route schemas: `querystring`, `headers`, `body`, and `response` by status;
 * `description` and `examples` are for people. JSON Schema 2020-12, only with words that Ajv takes in its strict
 * mode. A schema that is used in several places has an `$id`, and is meant with `$ref: 'State#'`.
 *
 * The server checks what comes in with them (api/schema-validation.js). What does not fit is refused with 400 and the
 * word of the field, or of the whole body: its `refusal`, or without one just its name.
 */
import * as answers from './answers.js';
import * as state from './state.js';
import * as playing from './playing.js';
import * as ownShows from './own-shows.js';
import * as timetable from './timetable.js';
import * as setup from './setup.js';
import * as trees from './trees.js';
import * as scan from './scan.js';
import * as music from './music.js';
import * as lightShows from './light-shows.js';
import * as eventChannel from './event-channel.js';
import * as live from './live.js';
import * as homeAssistant from './home-assistant.js';
import * as settingsFile from './settings-file.js';
import * as security from './security.js';
import * as service from './service.js';

const PARTS = [
  answers, state, playing, ownShows, timetable, setup, trees, scan, music, eventChannel, live, lightShows, homeAssistant, settingsFile, security, service,
];
/** Those with an `$id`. */
export const shared = PARTS.flatMap(part => part.shared ?? []);
/** Every request, { 'GET /api/state': its schema }, in the order in which they are shown. */
export const requests = Object.assign({}, ...PARTS.map(part => part.requests));

const DOCS = 'https://github.com/henkosch/fairytree/blob/main/docs';
const DESCRIPTION = `The server of Magic Fairy Tree plays light effects on the strings of a real Christmas tree. Its page is a \
remote control that uses only the requests described here. Scripts can use the same.

**To begin with:** \`GET /api/state\` tells everything about the tree, \`POST /api/show\` puts a show on, \
\`POST /api/lights\` switches the lights. Nearly every \`POST\` answers with the new state.

**The rules**

- A body is JSON with \`Content-Type: application/json\`, at most 100 kB, unless it says otherwise. No body is the \
same as \`{}\`. What a request does not know in it is left out without a word.
- A home can have several trees. \`?tree=ID\` says which one is meant; without it the first.
- If a password is set, everything but \`/api/health\` needs the cookie that \`POST /sign-in\` gives.
- Requests come from the page of the server itself or from a program. Those of other websites are refused, and there \
is no CORS.
- Names that end in \`_s\` are seconds. Brightness is in percent.

**What is refused** is answered with a status of 400 or more and \`{ "error": "..." }\`. Any request can get:

| Status | When |
|---|---|
| 400 | The body is no JSON object, or the address or the host name is none. Something in it is not what the schema \
says: then it is one of the words named with the request, or the name of the field |
| 403 | Asked from another website, under a name that is not known here, or past Home Assistant |
| 404 | \`unknown\`: there is no such request. \`unknown tree\`: no such tree |
| 405 | Neither \`GET\` nor \`POST\` |
| 409 | \`changed meanwhile\`: all settings were restored from a file while the request was under way, and what it \
changed is gone |
| 411 | A body without its length |
| 413 | The body is too large |
| 415 | The body is not sent as JSON |
| 500 | \`failed\`: a mistake in the program; the log has more |
| 503 | The settings cannot be read, and so nobody knows whether there is a password |

**Not a public promise yet:** page and server come together, and the requests change with them. The reasons, and in \
which order things happen, are in [the contracts](${DOCS}/contracts), above all in [http.md](${DOCS}/contracts/http.md).`;

const TAGS = {
  State: 'What the tree is doing just now.',
  Playing: 'Choosing what is on, and how bright.',
  'Groups and own shows': "Favourites and other groups, effects with settings of one's own, and effects made of layers.",
  Timetable: 'What is on at which time of the week.',
  Setup: 'Which lights hang on the tree.',
  Trees: 'Several trees in one home, and how each of them looks.',
  Scan: `Measuring with the videos of a phone where every LED is. How it works: [scanning.md](${DOCS}/scanning.md).`,
  'Music and other programs': 'What effects that move to sound follow, and pictures of light programs such as xLights ' +
    'and LedFx.',
  'Event channel': 'Whatever the server tells a page by itself, topic by topic, and which pages are there: ' +
    `[http.md](${DOCS}/contracts/http.md#what-comes-by-itself).`,
  'Live pictures': 'Pictures from a page to the lights. In which order, and why: ' +
    `[code.md](${DOCS}/contracts/code.md).`,
  'Light shows': 'Shows written to one song, and the devices that play the music. How one is written: ' +
    `[light-shows.md](${DOCS}/contracts/light-shows.md).`,
  'Home Assistant': `The connection by way of an MQTT broker. What is said there: [mqtt.md](${DOCS}/contracts/mqtt.md).`,
  'Saving and restoring': `Everything that is set, as one file: [settings-file.md](${DOCS}/contracts/settings-file.md).`,
  Security: 'The password of the page.',
  Service: 'For whoever looks after the program.',
};

/** What the document says besides the requests. `version` is that of the program. */
export const aboutApi = version => ({
  openapi: '3.1.0',
  info: {
    title: 'Magic Fairy Tree: the web API',
    version,
    summary: 'What the page asks of the server, and any other program may ask as well.',
    description: DESCRIPTION,
    license: { name: 'MIT', identifier: 'MIT' },
  },
  externalDocs: { description: 'How the program is built', url: `${DOCS}/architecture.md` },
  servers: [
    { url: '/', description: 'Where this page comes from: npm run api-docs hands the requests on to a running server' },
    { url: 'http://localhost:8765', description: 'A server on this computer, for programs' },
  ],
  // Without a password nobody needs the cookie.
  security: [{}, { cookie: [] }],
  tags: Object.entries(TAGS).map(([name, description]) => ({ name, description })),
  components: {
    securitySchemes: {
      cookie: {
        type: 'apiKey', in: 'cookie', name: 'tree',
        description: 'Only if a password is set. `POST /sign-in` gives the cookie, for a year. Another password makes ' +
          'all of them worthless. By way of Home Assistant nobody needs it.',
      },
    },
  },
});
