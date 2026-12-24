# How it is built

The first page for everybody who changes the code. The picture of the whole, and what will still change: [architecture/overview.md](architecture/overview.md). What the parts have agreed on in detail is in [contracts/](contracts/), and every request of the web API in [openapi.json](api/openapi.json): `npm run api-docs` shows it with Swagger UI. If the code and these pages disagree, one of them is a bug: fix it in the same change.

## Where things are

| Folder | What is in it |
|---|---|
| [`frontend/`](../frontend/README.md) | the page in the browser |
| [`server/`](../server/README.md) | decides what plays and when, keeps the settings, answers the page |
| [`player/`](../player/README.md) | brings it to the lights; `player/drivers/` has a file for each kind of them |
| [`effects/`](../effects/README.md) | everything that can be seen on the tree, by mood, and in `effects/engine/` what it is made with |
| [`shared/`](../shared/README.md) | what several of them need: texts, sample trees, mathematics |
| `landing/` | the first page of [fairytree.app](https://fairytree.app/), in three languages; what moves on it is fetched after the page itself, and a film only when somebody starts it; no part of the program uses it |
| `packaging/` | the app for Home Assistant, the start in Docker, the addition to the Voice PE |
| `tools/`, `tests/`, `docs/` | [programs for whoever develops](../tools/README.md), and for the owner of a tree; the tests; the documents and their pictures |
| `data/` | what belongs to one tree: settings, own effects. The program makes it when it starts, and it is in no commit |

`server.js` starts everything. It only calls `server/main.js`, and stays where it is because services and guides name it.

## What runs

```
browser   frontend/          the page: cards, 3D tree, editors
   |  GET api/state, POST api/...      docs/api/openapi.json
server    server/            serves the page, keeps data/, decides what is on
   |  player/index.js, the one door      docs/architecture/player-api.md
player    player/            watches over the strings; one process per string: up to 30 pictures a second
   |  player/drivers/        the language of one kind of lights
lights
```

- Page and player draw with the same files, `effects/`: the time goes in, a colour for each LED comes out. So everybody draws the same picture, and no pictures have to be sent. An effect that moves to sound gets what a microphone hears as well: only these values go around, and while none listens everybody works out the same made-up rhythm ([music.md](contracts/music.md)). Only the pictures of another light program are finished ones; the pages that are open get them, too ([http.md](contracts/http.md#what-comes-by-itself)).
- The page has no build step. `frontend/`, `effects/` and `shared/` lie side by side in the browser as they do on the disk, so an import means the same file in both. The server gives out these three and nothing else (`server/api/guard.js`), with `frontend/index.html` at the address `/`; all addresses in the page are relative, so it also works below the address that Home Assistant gives it. GitHub Pages gets the same as the online demo, in the folder `play` below the landing page (`tools/lib/site.js`).
- Without a server the page runs alone, in the browser (the online demo). `frontend/data/connection.js` hides which of the two it is.
- What may hang runs in a process of its own: a player, reading a video (`server/scan/worker/job.js`).
- An effect that did not come with the program runs in a sandbox: in the player in a process that may do nothing but draw (`player/drawing/sandbox.js`), in the page in a closed box (`frontend/sandbox/`). `player/drawing/effect-run.js` is the one place that decides, and nobody else asks where an effect came from. The server never runs one: it passes the text on, and knows its name and settings from the trial.

## From a tap to the lights

Somebody taps a show. What happens until it shines:

On the page `frontend/shell/card.js` hears the tap, `cards.js` hands it on, and `page-shell.js` (`pickCard`) knows what it means just now: usually to play that show.
`current-show.js` (`choose`, then `attempt`) puts it into the picture, with the changes this browser last made to it (where nothing may flash, once it is checked), and tells the real tree (`tellTree`). From there:

1. `frontend/data/connection.js` sends `POST api/show`. `server/api/web-server.js` checks whether whoever asks may ask, the schema what is in it, and `server/api/routes/playing.js` whether there is such a show.
2. `server/playback/play-on-trees.js` (`playOn`): each tree counts the choice (`chooseShow`). If nothing may flash, the show is checked now (`wouldFlash`), which takes a moment. Where somebody chose something else meanwhile, that wins. Several trees get one common start.
3. `server/playback/show-selection.js` (`put`): what a browser is trying on the tree makes way.
4. `server/playback/scheduler.js` (`pick`): who decides from now on, the timetable, somebody, or a group that takes turns; and how long until the next one.
5. `server/playback/current-show.js` (`set`): this is what is on. It is kept, and everybody who has asked for it is told (`onChange`).
6. `server/trees/tree.js` is one of them: two lines hand the show and the brightness to the player (`setShow`, `setBrightness` of `player/index.js`).
7. `player/trees.js` knows the tree, and has the pictures looked at if nothing may flash (`player/drawing/flash-monitor.js`); its supervisor (`player/supervisor/supervisor.js`) sends the show to the process of each string (`player/supervisor/string-process.js`).
8. `player/string/string-program.js`, the program of that process, blends into it with `player/string/mixer.js`, draws up to 30 pictures a second, and hands them to the driver.

The timetable and a group that takes turns begin at step 4, and so does an own effect that is gone: something else plays. One that has changed begins at step 6. The answer to the page is the new state, right after step 7.

## Who may use whom

`tests/architecture.test.js` reads these tables and refuses every other import, and every circle: neither two parts nor two files may need each other.

| Part | May import from |
|---|---|
| `shared` | nothing |
| `shared/node` | nothing |
| `effects` | `shared` |
| `player` | `effects`, `shared`, `shared/node` |
| `server` | `player` (only its door, index.js), `effects`, `shared`, `shared/node` |
| `frontend` | `effects`, `shared` |

- `shared` and `effects` run in the browser and in Node: no `fs`, no `document`. What only Node can use, and both `server` and `player` need, is in `shared/node`; no browser gets it.
- Of the player the server uses `player/index.js` and nothing else ([what goes through it](architecture/player-api.md)); the test looks at that, too.
- Of others only [Fastify](https://fastify.dev) and [Ajv](https://ajv.js.org), and only in the server; everything else needs nothing but Node 22.15 or newer and what the browser has. The 3D library, the code editor and the fonts are shipped as files, in `frontend/vendor`.
- No kind of lights is named outside `player/drivers/`, except in texts for people.
- Nothing assumes a number of strings or LEDs. The page makes no request to any other machine.

### Inside a part

| Folder | May use of its own part |
|---|---|
| `shared/locales` | nothing |
| `shared/math` | nothing |
| `shared/trees` | `shared/math` |
| `shared` | `shared/locales`, `shared/math`, `shared/trees` |
| `effects/engine/lib` | nothing |
| `effects/helpers.js` | `effects/engine/lib` |
| `effects/engine` | `effects/engine/lib`, `effects/helpers.js` |
| `effects` | `effects/helpers.js`, `effects/engine`, `effects/engine/lib` |
| `effects/engine/catalogue` | `effects`, `effects/engine` |
| `player/drivers` | nothing |
| `player/drawing` | nothing |
| `player/supervisor` | nothing |
| `player/string` | `player/drivers`, `player/drawing` |
| `player` (`index.js`, `trees.js`) | `player/drivers`, `player/drawing`, `player/supervisor` |
| `server/lib` | nothing |
| `server/storage` | nothing |
| `server/shows` | `server/lib`, `server/storage` |
| `server/playback` | `server/lib`, `server/storage`, `server/shows` |
| `server/inputs` | `server/lib`, `server/storage`, `server/playback` |
| `server/scan/worker` | `server/lib` |
| `server/scan` | `server/scan/worker`, `server/lib`, `server/storage`, `server/playback` |
| `server/trees` | `server/lib`, `server/storage`, `server/shows`, `server/playback`, `server/inputs`, `server/scan`, `server/scan/worker` |
| `server/home-assistant` | `server/lib`, `server/storage`, `server/shows`, `server/playback`, `server/trees` |
| `server/backup` | `server/lib`, `server/shows`, `server/playback`, `server/inputs`, `server/trees`, `server/home-assistant` |
| `server/api` | `server/lib`, `server/storage`, `server/shows`, `server/playback`, `server/inputs`, `server/scan`, `server/trees`, `server/home-assistant`, `server/backup` |
| `server` (`main.js`) | `server/storage`, `server/trees`, `server/home-assistant`, `server/api` |
| `frontend/vendor` | nothing |
| `frontend/sandbox` | nothing |
| `frontend/tree3d` | `frontend/vendor` |
| `frontend/data` | `frontend/sandbox` |
| `frontend/ui` | `frontend/data` |
| `frontend/own` | `frontend/data`, `frontend/ui` |
| `frontend/panels` | `frontend/data`, `frontend/ui`, `frontend/own`, `frontend/sandbox`, `frontend/tree3d`, `frontend/vendor` |
| `frontend/shell` | `frontend/data`, `frontend/ui`, `frontend/own`, `frontend/sandbox`, `frontend/tree3d`, `frontend/panels` |
| `frontend` (`main.js`) | `frontend/data`, `frontend/ui`, `frontend/own`, `frontend/tree3d`, `frontend/panels`, `frontend/shell` |

Of `frontend/panels` the shell knows only `index.js`: that loads the panels one by one, and hands out what else is needed of them.

What is in the folders of the server and of the player: [`server/`](../server/README.md), [`player/`](../player/README.md).

The folders of the page: `data` is what the server or this browser knows, `ui` what every page is made of (elements, texts, names), `own` what somebody has made themselves, `sandbox` the closed box for foreign code, `tree3d` the pictures of the tree, `panels` what opens beside it, and `shell` everything around it. `main.js` puts them together.

## To change X, go to Y

| What | Where | What was agreed |
|---|---|---|
| an effect | a folder of `effects/`, `effects/index.js` | [effects.md](contracts/effects.md) |
| a recipe, a building block | `effects/recipes/index.js`, `effects/engine/blocks/` | [effects.md](contracts/effects.md) |
| what effects are written with | `effects/helpers.js`, `effects/engine/lib/`, `shared/math/` | [AGENTS.md](../AGENTS.md#the-helpers) |
| the name of a setting (the old one goes on working) | `effects/engine/former-names.js` | [effects.md](contracts/effects.md) |
| what can be put on the tree, its settings, profiles, recipes and groups | `effects/engine/catalogue/` | [effects.md](contracts/effects.md) |
| where the LEDs are, sample trees | `shared/trees/` | [layout.md](contracts/layout.md) |
| the app for Home Assistant | `packaging/homeassistant/`, `packaging/docker/start-in-container.js`, `server/api/guard.js` | |
| another kind of lights | `player/drivers/`; what several of them need: `player/drivers/lib/` | [driver.md](contracts/driver.md), guide: [drivers.md](drivers.md) |
| pace, fades, brightness | `player/string/string-program.js`, `player/string/mixer.js`, `shared/dimmer.js` | [player.md](contracts/player.md) |
| what the server and the player say to each other | `player/index.js`; the server's side: `server/trees/tree.js`, `server/trees/home.js` (`hear`) | [player-api.md](architecture/player-api.md) |
| lights that are gone, or have another address | `player/supervisor/string-lights.js`; when they are asked: `player/supervisor/light-monitor.js` | [player.md](contracts/player.md) |
| two strings on the same part of a controller | `player/supervisor/overlaps.js`; who asks: `server/trees/setup.js`, `server/backup/settings-check.js`, and `player/trees.js` if the files say so | [driver.md](contracts/driver.md) |
| a player that crashes or hangs | `player/supervisor/string-process.js` | [player.md](contracts/player.md) |
| what lights show when nothing comes from us, and that off is off | `player/string/string-program.js`; when they are asked: `player/supervisor/string-lights.js` | [player.md](contracts/player.md), [driver.md](contracts/driver.md) |
| why a string is dark | the state's `detail`, the log | [guide](guide.md#why-is-a-string-dark) |
| the strings of a tree, where their LEDs are, how it looks | `server/trees/setup.js`, `server/trees/string-entries.js`, `server/trees/strings.js`, `server/trees/layout-points.js`, `server/trees/map-from-lights.js`, `server/trees/tree-layout.js` | [http.md](contracts/http.md), [layout.md](contracts/layout.md) |
| which lights are on the network, letting one blink, what the drivers ask for | `player/supervisor/discovery.js`, `player/supervisor/driver-info.js` | [player-api.md](architecture/player-api.md), [driver.md](contracts/driver.md) |
| what somebody chooses, and what comes after it by itself | `server/playback/play-on-trees.js`, `server/playback/show-selection.js`, `server/playback/scheduler.js`; its parts: `timetable.js`, `server/playback/rotation.js`, `server/playback/flash-filter.js`, `server/playback/night-dimming.js`, `server/playback/trusted-clock.js` | [player.md](contracts/player.md) |
| an effect or a brightness for a moment, and then back | `server/playback/moment.js`; it is seen by way of `server/playback/current-show.js` and `server/playback/show-limits.js` | [player.md](contracts/player.md#for-a-moment) |
| several trees, and what they share | `server/trees/home.js`, `server/shows/own-shows.js`; one tree: `server/trees/tree.js` | [player.md](contracts/player.md#several-trees) |
| a request, the state | `server/api/routes/`, its schema in the file of the same name in `server/api/schemas/`; what holds for all: `server/api/web-server.js`, `server/api/api.js`, `server/api/schema-validation.js`; the page: `frontend/data/connection.js` | [openapi.json](api/openapi.json), why it is so: [http.md](contracts/http.md) |
| the packages of others | `package.json`, `package-lock.json`, `server/packages.js`; what happens without them: `server/missing-packages.js`, `tools/install.js`; `Dockerfile` | [install.md](install.md#good-to-know) |
| who may ask, and what is public without a password | `server/api/guard.js`, `server/api/web-server.js`, `server/api/password.js`, `server/api/sign-in.js` | [security.md](security.md) |
| what is kept | `server/storage/store.js`, `server/storage/atomic-files.js`; what could not be kept is tried again: `server/storage/save-with-retry.js` | [data.md](contracts/data.md) |
| all settings as one file, saved and restored | `server/backup/settings-backup.js`, `server/backup/settings-check.js`, `server/backup/settings-restore.js`, `server/trees/reloadable-home.js`, `shared/settings-file.js`, `frontend/panels/backup/` | [settings-file.md](contracts/settings-file.md) |
| effects somebody wrote: noticing and using them, trying them | `server/shows/own-effects.js`, `server/shows/own-effect-files.js`, `server/shows/own-effect-versions.js`; `player/drawing/trial.js` | [effects.md](contracts/effects.md) |
| whether something flashes | the rule: `effects/engine/flashing.js`; who asks when, and the answers: `server/playback/flash-checks.js`, `shared/own-flash-checks.js`; looking at the pictures: `player/drawing/flash-check.js`; while it plays: `player/drawing/flash-monitor.js`; what follows: `effects/engine/catalogue/held-back.js`, `server/playback/flash-filter.js` | [effects.md](contracts/effects.md) |
| pictures of other light programs (DDP) | `server/inputs/ddp.js`, `server/lib/udp-listener.js`, `server/inputs/external-pictures.js`, `player/string/external-pictures.js`, `frontend/panels/programs/` | [player.md](contracts/player.md#pictures-of-other-light-programs), for people: [programs.md](programs.md) |
| effects that move to sound | the effects: `effects/music/`; what they get: `effects/engine/hearing/sound.js`, `rhythm.js`, `heard.js`; the ear: `effects/engine/hearing/sound-features.js`; the page: `frontend/panels/music/`, `frontend/shell/sound.js` | [music.md](contracts/music.md), [effects.md](contracts/effects.md#effect) |
| whom a tree follows, a page or a microphone device | `server/inputs/tree-sound.js`; what a device says: `server/inputs/microphone-devices.js`; what is made of it: `effects/engine/hearing/values.js`; the firmware: `packaging/voice-pe/` | [music.md](contracts/music.md#whom-a-tree-follows), for people: [music.md](music.md) |
| what covers the show on the lights, on the page's 3D tree | `server/inputs/picture-stream.js`, `server/lib/message-stream.js`, `shared/messages.js`, `frontend/data/page-stream.js`, `frontend/shell/tree-pictures.js`; the fades, there as on the lights: `shared/covering.js` | [http.md](contracts/http.md#what-comes-by-itself) |
| the meter of what a microphone hears | the scale: `effects/engine/hearing/strengths.js`; from the devices: `server/inputs/sound-meter.js`; the bars: `frontend/panels/music/bars.js`, `meter.js`, `device-rows.js`, `device-meters.js`; on the picture: `frontend/shell/microphone-sign.js`, `frontend/panels/music/sound-sign.js` | [music.md](contracts/music.md#the-meter) |
| what of the program browsers get | `server/api/guard.js` (`PAGE_FOLDERS`), on fairytree.app `tools/lib/site.js` | |
| the landing page | `landing/`; its films and pictures: `tools/landing.js`; links to YouTube and the counter of visits: `tools/lib/online.js` | |
| the page, a panel | `frontend/`, `frontend/panels/` | [page.md](contracts/page.md) |
| the effect editor and its closed box | `frontend/panels/code/`, `frontend/sandbox/` | [code.md](contracts/code.md) |
| Home Assistant, and other programs by MQTT | `server/home-assistant/`, the client: `server/home-assistant/mqtt/`, the panel: `frontend/panels/homeassistant/` | [mqtt.md](contracts/mqtt.md) |
| the phone scan | `server/scan/`, the heavy part in `server/scan/worker/`; the page: `frontend/panels/scan/` | [scan.md](contracts/scan.md), how it works: [scanning.md](scanning.md) |
| a text or a language | `shared/locales/` | [page.md](contracts/page.md#texts) |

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
| catalogue | the list that turns an id into a show (`effects/engine/catalogue/catalogue.js`; as the server has it: `server/shows/catalogue.js`) |
| door | `player/index.js`: all that the server and the player say to each other |
| book | the profiles, recipes and groups somebody made, and the rules for changing them (`effects/engine/catalogue/book.js`) |
| moment | something that covers what is on for some seconds, and then goes away again (`server/playback/moment.js`) |
| marks | which effects flash on this very tree (in the state); when a map is made by hand, the LEDs somebody pointed out |
| run | what makes the pictures of an effect, wherever it came from: "these pictures, from here on, with these settings" (`player/drawing/effect-run.js`) |
| sandbox | the walls around code nobody has to trust: it can do nothing but draw (`player/drawing/sandbox.js`; in the page it is the closed box, `frontend/sandbox/`) |
| trial | running somebody's own effect before it may go on the tree (`player/drawing/trial.js`) |
| check | finding out whether something flashes, by looking at its pictures (`server/playback/flash-checks.js`) |
| held back | what somebody or something put on, but is not seen, because nothing may flash and nobody knows yet whether it does (`effects/engine/catalogue/held-back.js`) |
| measuring pattern | a show for measuring the tree or its LEDs, such as the one that is filmed: nobody chooses it for its looks |
| sender | the page that sends pictures of an effect somebody is writing (`server/inputs/editor-pictures.js`) |
| supervisor | the part of the player that starts the processes of one tree's strings and watches their lights (`player/supervisor/supervisor.js`) |
