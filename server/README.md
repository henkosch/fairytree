# Server

Decides what plays and when, keeps all settings in the data folder, and answers the page, Home Assistant and other programs.

- **Begin** with `main.js`, which `server.js` in the folder above starts. `requests.js` gets every request, `guard.js` says who may ask and what of the program browsers get, `api.js` hands each to whoever answers it. `schemas` describes them all.
- `home.js` has the trees, `tree.js` one of them, `program.js` who decides what plays: the timetable, somebody, or a group that takes turns.
- `home-assistant` and `mqtt` connect it to Home Assistant, `scan` measures a tree from the videos of a phone.
- `keeper.js` starts the player of each string and watches over the lights. That belongs to the player, and will move there.

From a tap to the lights, step by step: [How it is built](../docs/architecture.md#from-a-tap-to-the-lights). The requests: [http.md](../docs/contracts/http.md).

**The rule:** it imports from `player`, `effects` and `shared`, and of the player no more than [this list](../docs/architecture/overview.md#what-still-crosses-the-border-of-the-player).
