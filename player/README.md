# Player

Brings the show to the lights, and is the only part that talks to them. The server says what plays; the player draws the pictures itself, with the files in `effects`, up to 30 a second.

**Begin** with `index.js`, the one door to the server: commands and requests in, events out, only copies of plain data (`plain-copy.js`). All of it is in [the player API](../docs/architecture/player-api.md). Behind it `trees.js` has the trees and what hangs on them.

| Folder | What is in it | Look first at |
|---|---|---|
| `supervisor` | runs in the server's process and looks after the strings of a tree: starts a process for each and starts it again, asks the lights how they are, finds lights on the network | `supervisor.js`, `string-process.js`, `string-lights.js` |
| `string` | the program of such a process, one for each string of lights: blends one show into the next, lays finished pictures over it, and hands 30 pictures a second to the driver | `string-program.js`, `mixer.js` |
| `drawing` | how an effect becomes pictures: ours are drawn right here, one that somebody else wrote in a sandbox (`sandbox.js`, and in `sandboxed` what runs inside of it); and looking at pictures before the lights show them | `effect-run.js`, `sandbox.js`, `flash-monitor.js` |
| `drivers` | a file for each kind of lights, and nobody else knows their languages; in `lib` what several of them need. To make one: [drivers.md](../docs/drivers.md) | `_template.js` |

What was agreed about how it plays: [player.md](../docs/contracts/player.md), [driver.md](../docs/contracts/driver.md).

**The rule:** it imports from `effects` and `shared`, and calls nobody else: what it has to say is an event. Nobody imports anything from here but `index.js`. `string-program.js` is not started by hand.
