# Player

Brings the show to the lights: one process for each string, up to 30 pictures a second. The server starts it and tells it what plays; it draws the pictures itself, with the files in `effects`.

- **Begin** with `player.js`, the program of one string. `mixer.js` blends one show into the next, `received.js` takes finished pictures: music, other light programs.
- `drivers` has a file for each kind of lights, and nobody else knows their languages. To make one: [drivers.md](../docs/drivers.md).
- `run.js` decides how an effect is drawn: ours right here (`direct.js`), one that somebody else wrote behind a fence (`fence.js`, `fenced`).

What was agreed: [player.md](../docs/contracts/player.md), [driver.md](../docs/contracts/driver.md). Where it is going: [the player API](../docs/architecture/player-api.md).

**The rule:** it imports from `effects` and `shared` and calls nobody else. `player.js` is not started by hand.
