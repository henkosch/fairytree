# Frontend

The page in the browser: the cards, the tree in 3D, the editors, the settings. It is plain HTML, CSS and JavaScript modules, without a build step or a framework; what others have written is in `vendor`.

- **Begin** with `main.js`, which puts everything together, and `index.html`, which is served at `/`.
- `shell` is what is always there (`page-shell.js` puts it together), `panels` what opens beside the tree, one folder each. `tree3d` draws the tree, `ui` has buttons and texts, `own` what somebody made themselves.
- `data` is the only way to the server: `connection.js` hides whether there is one or the page runs alone, as in the online demo (`?demo`). What the server says by itself comes over one [event channel](../docs/architecture/overview.md#the-event-channel), `event-channel.js`, and `event-topics.js` knows what it says.
- `sandbox` is the closed box in which code of strangers runs, that of the effect editor (`panels/code`), too: [code.md](../docs/contracts/code.md). `clips` are the videos of the cards.

What the modules agreed on: [page.md](../docs/contracts/page.md). Try it: `node server.js --no-players`.

**The rule:** the page talks to the server by HTTP only and imports only from `effects` and `shared`. All addresses are relative, and none leads to another machine.
