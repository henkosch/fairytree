# Server

Decides what plays and when, keeps all settings in the data folder, and answers the page, Home Assistant and other programs.

- **Begin** with `main.js`, which `server.js` in the folder above starts. `requests.js` gets every request, `guard.js` says who may ask and what of the program browsers get. `api.js` puts together the routes: `routes` has a file for each topic, and in `schemas` the file of the same name says what may come in and what is answered.
- `home.js` has the trees, `tree.js` one of them, `program.js` who decides what plays: the timetable, somebody, or a group that takes turns.
- `home-assistant` and `mqtt` connect it to Home Assistant, `scan` measures a tree from the videos of a phone.
- `tree.js` tells the player what is on and hears what it says; `home.js` tells it what hangs on all trees. All that goes through one door: [the player API](../docs/architecture/player-api.md).
- `catalogue.js` knows what can be played. The server draws none of it but the pictures that go with a microphone device (`music-mode.js`), and runs no effect that somebody else wrote.

From a tap to the lights, step by step: [How it is built](../docs/architecture.md#from-a-tap-to-the-lights). The requests: [http.md](../docs/contracts/http.md).

**The rule:** it imports from `effects`, `shared`, and of the player only `player/index.js`. It is the only part that uses packages of others: [Fastify](https://fastify.dev) for the requests, and [Ajv](https://ajv.js.org) for their schemas.
