# Shared

What more than one part of the program needs. It runs in the browser and in Node alike.

- `locales`: every text that people read, a folder for each language, a file for each part of the page ([how](../docs/contracts/page.md#texts)).
- `trees`: sample trees, and the maps of other tree projects. `math`: numbers, soft curves, and chance that is the same everywhere.
- Beside them: rules that page, server and player follow alike, such as how brightness is applied (`dimmer.js`), how one picture gives way to another (`covering.js`), what may come out of a stranger's code (`sandbox-answers.js`), and whether two entries mean the same lights (`same-lights.js`).
- `node`: the log, the clock, priorities, and loading effects again when a file changes. Only `server` and `player` use it, and no browser gets it.

**The rule:** nothing in here imports from any other folder, and outside of `node` there is no file and no page. What only one part needs stays in that part.
