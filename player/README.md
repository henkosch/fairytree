# Player

Brings the show to the lights, and is the only part that talks to them. The server says what plays; the player draws the pictures itself, with the files in `effects`, up to 30 a second.

- **Begin** with `index.js`, the one door to the server: commands and requests in, events out, only copies of plain data (`plain.js`). All of it is in [the player API](../docs/architecture/player-api.md).
- `trees.js` has the trees and what hangs on them. `supervisor.js` is the supervisor of one tree: for each string it has a process (`string-process.js`), what is known of its lights (`string-lights.js`), and a watch that asks them how they are (`light-watch.js`).
- `string-program.js` is the program of that process. `mixer.js` blends one show into the next, `received.js` takes finished pictures: music, other light programs.
- `run.js` decides how an effect is drawn: ours right here (`direct.js`), one that somebody else wrote behind a fence (`fence.js`, `fenced`). `trial.js`, `flash-check.js` and `lookout.js` look at pictures before the lights show them.
- `drivers` has a file for each kind of lights, and nobody else knows their languages. To make one: [drivers.md](../docs/drivers.md). `lights-around.js` finds lights, `about-drivers.js` says what the drivers ask for, `overlaps.js` which strings are in each other's way.

What was agreed about how it plays: [player.md](../docs/contracts/player.md), [driver.md](../docs/contracts/driver.md).

**The rule:** it imports from `effects` and `shared`, and calls nobody else: what it has to say is an event. Nobody imports anything from here but `index.js`. `string-program.js` is not started by hand.
