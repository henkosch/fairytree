# Server

Decides what plays and when, keeps all settings in the data folder, and answers the page, Home Assistant and other programs.

**Begin** with `main.js`, which `server.js` in the folder above starts: it opens the home and the web server.

| Folder | What is in it | Look first at |
|---|---|---|
| `api` | the web server: every request comes in here, who may ask, the password and the sign-in page. `routes` has a file for each topic of the API, and in `schemas` the file of the same name says what may come in and what is answered | `web-server.js`, `api.js`, `guard.js` |
| `trees` | the home and its trees: which strings hang on a tree, where their LEDs are, how it looks, setting up the lights | `home.js`, `tree.js` |
| `playback` | what is on, how bright, and what comes next: the timetable, somebody, or a group that takes turns; and what may be seen if nothing may flash | `scheduler.js`, `current-show.js`, `show-selection.js` |
| `shows` | what can be put on: the catalogue, what somebody made (profiles, recipes, groups, effects of their own), and the videos of the cards | `catalogue.js`, `own-shows.js` |
| `inputs` | what others send while a show is on: what microphone devices hear, finished pictures of other light programs and of the effect editor; and what of it goes on to the pages that are open | `tree-sound.js`, `external-pictures.js`, `editor-pictures.js` |
| `scan` | measuring a tree from the videos of a phone. The heavy part is in `worker` and runs in a process of its own | `scan.js` |
| `storage` | the data folder: files that are whole at every moment, and saving again what could not be saved | `store.js` |
| `backup` | all settings as one file: saving it, checking one, and going back to it | `settings-restore.js` |
| `home-assistant` | the connection to Home Assistant, and to other programs by MQTT. The client for that is in `mqtt` | `link.js` |
| `lib` | tools that know nothing of trees: answering by HTTP, listening at a UDP port, a queue, ffmpeg | |

Beside `main.js`: `packages.js` looks whether the packages the server needs are there, and `missing-packages.js` is what happens if they are not.

- `trees/tree.js` tells the player what is on and hears what it says; `trees/home.js` tells it what hangs on all trees. All that goes through one door: [the player API](../docs/architecture/player-api.md).
- The server draws none of the shows, and runs no effect that somebody else wrote.

From a tap to the lights, step by step: [How it is built](../docs/architecture.md#from-a-tap-to-the-lights). The requests: [http.md](../docs/contracts/http.md).

**The rule:** it imports from `effects`, `shared`, and of the player only `player/index.js`. It is the only part that uses packages of others: [Fastify](https://fastify.dev) for the requests, and [Ajv](https://ajv.js.org) for their schemas. Which folder may use which is [in a table](../docs/architecture.md#inside-a-part), too; nothing goes in a circle.
