# How it is built

The first page for everybody who changes the code. What the parts have agreed on in detail is in [contracts/](contracts/). If the code and these pages disagree, one of them is a bug: fix it in the same change.

## What runs

```
browser   web/app        the page: cards, 3D tree, editors
   |  GET api/state, POST api/...
server    server.js      serves the page, keeps data/, decides what is on
   |  a channel per string: the layout, the show, "start again"
player    player/        one process per string: 30 pictures a second
   |  drivers/           the language of one kind of lights
lights
```

- Page and player draw with the same files, `web/effects`: the time goes in, a colour for each LED comes out. So everybody draws the same picture, and no pictures have to be sent.
- Without a server the page runs alone, in the browser (the online demo). `web/app/data/connection.js` hides which of the two it is.
- What may hang runs in a process of its own: a player, reading a video (`scan/job.js`).
- An effect that did not come with the program runs behind a fence: on the server in a process that may do nothing but draw (`player/fence.js`), in the page in a closed box (`web/app/sandbox/`). `player/run.js` is the one place that decides, and nobody else asks where an effect came from.

## Who may use whom

`tests/architecture.test.js` reads this table and refuses every other import.

| Folder | May import from |
|---|---|
| `common` | nothing |
| `drivers` | nothing |
| `web/locales` | nothing |
| `web/trees` | `web/effects` |
| `web/effects` | `web/trees` |
| `web/shared` | `web/effects`, `web/trees`, `web/locales` |
| `scan` | `common`, `web/shared`, `web/effects`, `web/trees` |
| `player` | `common`, `drivers`, `web/shared`, `web/effects`, `web/trees` |
| `server` | `common`, `drivers`, `player`, `scan`, `web/shared`, `web/effects`, `web/trees` |
| `web/app` (`main.js`) | `web/app/data`, `web/app/ui`, `web/app/own`, `web/app/tree3d`, `web/app/panels`, `web/app/shell`, `web/shared` |
| `web/app/data` | `web/app/sandbox`, `web/shared`, `web/effects` |
| `web/app/ui` | `web/app/data`, `web/shared`, `web/locales` |
| `web/app/own` | `web/app/data`, `web/app/ui`, `web/shared`, `web/effects` |
| `web/app/sandbox` | `web/shared`, `web/effects` |
| `web/app/tree3d` | `web/shared`, `web/effects`, `web/trees`, `web/vendor` |
| `web/app/panels` | `web/app/data`, `web/app/ui`, `web/app/own`, `web/app/sandbox`, `web/app/tree3d`, `web/shared`, `web/effects`, `web/trees`, `web/locales`, `web/vendor` |
| `web/app/shell` | `web/app/data`, `web/app/ui`, `web/app/own`, `web/app/sandbox`, `web/app/tree3d`, `web/app/panels`, `web/shared`, `web/effects`, `web/trees` |

Of `web/app/panels` the shell knows only `index.js`: that loads the panels one by one, and hands out what else is needed of them.

The folders of the page: `data` is what the server or this browser knows, `ui` what every page is made of (elements, texts, names), `own` what somebody has made themselves, `sandbox` the closed box for foreign code, `tree3d` the pictures of the tree, `panels` what opens beside it, and `shell` everything around it. `main.js` puts them together.

- `web/shared`, `web/effects` and `web/trees` run in the browser and in Node: no `fs`, no `document`.
- No dependencies: Node 22.15 or newer and what the browser has. The 3D library, the code editor and the fonts are shipped as files, in `web/vendor`.
- No kind of lights is named outside `drivers/`, except in texts for people and where the settings from before 1.0 are taken over.
- Nothing assumes a number of strings or LEDs. The page makes no request to any other machine.

## To change X, go to Y

| What | Where | What was agreed |
|---|---|---|
| an effect, a recipe, a building block | `web/effects/` | [effects.md](contracts/effects.md) |
| the name of a setting (the old one goes on working) | `web/effects/former-names.js` | [effects.md](contracts/effects.md) |
| what can be put on the tree: profiles, groups, brightness, flashing | `web/shared/` | [effects.md](contracts/effects.md) |
| where the LEDs are, sample trees | `web/trees/` | [layout.md](contracts/layout.md) |
| another kind of lights | `drivers/` | [driver.md](contracts/driver.md), guide: [drivers.md](drivers.md) |
| pace, fades, lights that are gone | `player/player.js`, `player/mixer.js`, `server/keeper.js` | [player.md](contracts/player.md) |
| the strings of a tree, where their LEDs are, how it looks | `server/setup.js`, `server/strings.js`, `server/places.js`, `server/decoration.js` | [http.md](contracts/http.md), [layout.md](contracts/layout.md) |
| what somebody chooses, and what comes after it by itself | `server/choosing.js`, `server/program.js`, `server/timetable.js` | [player.md](contracts/player.md) |
| several trees, and what they share | `server/home.js`, `server/own-shows.js`, `server/in-step.js`; one tree: `server/tree.js` | [player.md](contracts/player.md#several-trees) |
| a request, the state | `server/api.js`, `server/http.js`, `web/app/data/connection.js` | [http.md](contracts/http.md) |
| who may ask, and what is public without a password | `server/guard.js`, `server/requests.js`, `server/sign-in.js` | [security.md](security.md) |
| what is kept | `server/store.js` | [data.md](contracts/data.md) |
| the page, a panel | `web/app/`, `web/app/panels/` | [page.md](contracts/page.md) |
| the effect editor and its closed box | `web/app/panels/code/`, `web/app/sandbox/` | [code.md](contracts/code.md) |
| the phone scan | `scan/`, `server/scan.js`, `web/app/panels/scan/` | [scan.md](contracts/scan.md), how it works: [scanning.md](scanning.md) |
| a text or a language | `web/locales/` | [page.md](contracts/page.md#texts) |

## Words

| Word | What it means here |
|---|---|
| string | one chain of lights with a controller of its own |
| layout | where every LED of every string is; `measured` by the scan, or `guessed` from what the owner said |
| place | what an effect knows of one LED: `{ height, angle, x, y, z }`, made of the point `[x, y, z]` in the layout |
| sample | a made-up tree to look at, or to begin a real one with |
| effect | a function of time that gives every LED its colour |
| recipe | an effect made of layers: data, not a program |
| show | anything that can be put on the tree, by its id: an effect, a profile (an effect with settings of one's own), a recipe, one's own code |
| catalogue | the list that turns an id into a show (`web/shared/catalogue.js`) |
| book | the profiles, recipes and groups somebody made, and the rules for changing them (`web/shared/book.js`) |
| marks | which effects flash on this very tree (in the state); when a map is made by hand, the LEDs somebody pointed out |
| run | what makes the pictures of an effect, wherever it came from: "these pictures, from here on, with these settings" (`player/run.js`) |
| fence | the walls around code nobody has to trust (`player/fence.js`; in the page: the sandbox) |
| trial | running somebody's own effect before it may go on the tree (`player/trial.js`) |
| supervisor | the part of the server that starts the players and watches the lights (`server/keeper.js`) |
