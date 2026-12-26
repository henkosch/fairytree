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

- Page and player draw with the same files, `effects/`: the time goes in, a colour for each LED comes out. So everybody draws the same picture, and no pictures have to be sent. An effect that moves to sound gets what a microphone hears as well: only these values go around, and while none listens everybody works out the same made-up rhythm ([music.md](contracts/music.md)). Only the pictures of another light program and of a [light show](contracts/light-shows.md) are finished ones; the pages that are open get them, too ([http.md](contracts/http.md#what-comes-by-itself)).
- The page has no build step. `frontend/`, `effects/` and `shared/` lie side by side in the browser as they do on the disk, so an import means the same file in both. The server gives out these three and nothing else (`server/api/guard.js`), with `frontend/index.html` at the address `/`; all addresses in the page are relative, so it also works below the address that Home Assistant gives it. GitHub Pages gets the same as the online demo (`tools/lib/site.js`).
- Without a server the page runs alone, in the browser (the online demo). `frontend/data/connection.js` hides which of the two it is.
- What may hang, or comes from strangers, runs in a process of its own: the player of a string, reading a video, an effect that did not come with the program. Only `player/drawing/effect-run.js` asks where an effect came from; the server never runs one of a stranger, it passes the text on.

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
- Packages of others only in the server; everything else needs nothing but Node 22.15 or newer and what the browser has. The 3D library, the code editor and the fonts are shipped as files, in `frontend/vendor`.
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
| `server/inputs` | `server/lib` |
| `server/light-shows` | `server/lib`, `server/inputs` |
| `server/scan/worker` | `server/lib` |
| `server/scan` | `server/lib`, `server/storage`, `server/playback` |
| `server/trees` | `server/lib`, `server/storage`, `server/shows`, `server/playback`, `server/inputs`, `server/light-shows`, `server/scan` |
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

## To change X, go to Y

What has a folder of its own is not here: the README of each part says what is in its folders, and what was agreed about them. A file without a folder is in that of the one before.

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
| pace, fades, brightness | `player/string/string-program.js`, `mixer.js`, `shared/dimmer.js` | [player.md](contracts/player.md) |
| lights that are gone, or have another address | `player/supervisor/string-lights.js`; when they are asked: `light-monitor.js` | [player.md](contracts/player.md) |
| two strings on the same part of a controller | `player/supervisor/overlaps.js`; who asks: `server/trees/setup.js`, `server/backup/settings-check.js`, and `player/trees.js` if the files say so | [driver.md](contracts/driver.md) |
| a player that crashes or hangs | `player/supervisor/string-process.js` | [player.md](contracts/player.md) |
| what lights show when nothing comes from us, and that off is off | `player/string/string-program.js`; when they are asked: `player/supervisor/string-lights.js` | [player.md](contracts/player.md), [driver.md](contracts/driver.md) |
| why a string is dark | the state's `detail`, the log | [guide](guide.md#why-is-a-string-dark) |
| the tree flickers | On the page, too? Then it is the effect: `npm run check -- NAME` says how much it flickers. Only the lights? Then pictures come too late: `fps` and `late` of the string in the state, and the log, from `player/string/frame-timing.js`; if it is an effect somebody wrote, `player/drawing/prefetch.js`. Only to a microphone? Then the pieces come unevenly: `shared/lateness.js` | [player.md](contracts/player.md), [music.md](contracts/music.md#a-piece-of-sound) |
| the tree hardly reacts to music | Does the meter on the page move? If not, nothing arrives: `server/inputs/microphone-devices.js`, or for a page `frontend/panels/music/`. It moves: does the tree follow this microphone (`microphone.by` in the state, `server/inputs/tree-sound.js`)? It does: what counts as loud is learnt in `effects/engine/hearing/scale.js`, what is a beat in `beats.js`. And where nothing may flash it is made soft on purpose: `calming.js` | [music.md](contracts/music.md#the-measure-of-the-room) |
| the strings of a tree, where their LEDs are, how it looks | `server/trees/setup.js`, `string-entries.js`, `strings.js`, `layout-points.js`, `map-from-lights.js`, `tree-layout.js` | [http.md](contracts/http.md), [layout.md](contracts/layout.md) |
| which lights are on the network, letting one blink, what the drivers ask for | `player/supervisor/discovery.js`, `driver-info.js` | [player-api.md](architecture/player-api.md), [driver.md](contracts/driver.md) |
| what somebody chooses, and what comes after it by itself | `server/playback/play-on-trees.js`, `show-selection.js`, `scheduler.js`; its parts: `timetable.js`, `rotation.js`, `flash-filter.js`, `night-dimming.js`, `trusted-clock.js` | [player.md](contracts/player.md) |
| an effect or a brightness for a moment, and then back | `server/playback/moment.js`; it is seen by way of `current-show.js` and `brightness-flashing-frame-rate.js` | [player.md](contracts/player.md#for-a-moment) |
| a request, the state | `server/api/routes/`, its schema in the file of the same name in `server/api/schemas/`; what holds for all: `server/api/web-server.js`, `api.js`, `schema-validation.js`; the page: `frontend/data/connection.js` | [openapi.json](api/openapi.json), why it is so: [http.md](contracts/http.md) |
| the packages of others | `package.json`, `package-lock.json`, `server/packages.js`; what happens without them: `missing-packages.js`, `tools/install.js`; `Dockerfile` | [install.md](install.md#good-to-know) |
| who may ask, and what is public without a password | `server/api/guard.js`, `web-server.js`, `password.js`, `sign-in.js` | [security.md](security.md) |
| a new setting that is kept | [step by step below](#a-new-setting-that-is-kept) | [data.md](contracts/data.md), [settings-file.md](contracts/settings-file.md) |
| how it is kept, and what happens if it cannot be | `server/storage/store.js`, `atomic-files.js`; it is tried again: `save-with-retry.js` | [data.md](contracts/data.md) |
| effects somebody wrote: noticing and using them, trying them | `server/shows/own-effects.js`, `own-effect-files.js`, `own-effect-versions.js`; `player/drawing/trial.js` | [effects.md](contracts/effects.md) |
| whether something flashes | the rule: `effects/engine/flashing.js`; who asks when, and the answers: `server/playback/flash-checks.js`, `shared/own-flash-checks.js`; looking at the pictures: `player/drawing/flash-check.js`; while it plays: `flash-monitor.js`; what follows: `effects/engine/catalogue/held-back.js`, `server/playback/flash-filter.js` | [effects.md](contracts/effects.md) |
| pictures of other light programs (DDP) | `server/inputs/ddp.js`, `server/lib/udp-listener.js`, `server/inputs/external-pictures.js`, `player/string/external-pictures.js`, `frontend/panels/programs/` | [player.md](contracts/player.md#pictures-of-other-light-programs), for people: [programs.md](programs.md) |
| effects that move to sound | the effects: `effects/music/`; what they get: `effects/engine/hearing/sound.js`, `rhythm.js`, `heard.js`; the ear: `sound-features.js`; the page: `frontend/panels/music/`, `frontend/shell/sound.js` | [music.md](contracts/music.md), [effects.md](contracts/effects.md#effect) |
| whom a tree follows, a page or a microphone device | `server/inputs/tree-sound.js`; what a device says: `microphone-devices.js`; what is made of it: `effects/engine/hearing/device-ear.js`; the firmware: `packaging/voice-pe/` | [music.md](contracts/music.md#whom-a-tree-follows), for people: [music.md](music.md) |
| something that is to come to the page by itself | another topic of the event channel: its name and messages in `shared/event-messages.js`; who tells it, with `openTopic`, and a line in `server/trees/home.js`; what it says to the page: `frontend/data/event-topics.js` | [overview.md](architecture/overview.md#the-event-channel), [http.md](contracts/http.md#what-comes-by-itself) |
| how that comes, and what happens on a bad way | `server/lib/event-channel.js`, `frontend/data/event-channel.js`; its requests: `server/api/routes/event-channel.js` | [http.md](contracts/http.md#what-comes-by-itself) |
| who has to know whether a page is still there | `sayWho` of the page's event channel, and on the server `presence`: `server/lib/presence.js` | [http.md](contracts/http.md#what-comes-by-itself) |
| what covers the show on the lights, on the page's 3D tree | `server/inputs/tree-topics.js`, `frontend/shell/tree-pictures.js`; the fades, there as on the lights: `shared/covering.js` | [http.md](contracts/http.md#what-comes-by-itself) |
| light shows to a song | what is written, and the pictures of it: `server/light-shows/folders.js`, `project.js`, `finished.js`, `strips.js`, films in it: `films.js`, `player/drawing/light-show.js`; on the lights: `server/light-shows/on-tree.js`; the music: `server/light-shows/listeners.js`, `frontend/panels/light-shows/`; the command: `tools/light-show.js` | [light-shows.md](contracts/light-shows.md) |
| the meter of what a microphone hears | the scale: `effects/engine/hearing/meter-scale.js`; from the devices: `server/inputs/sound-meter.js`; the bars: `frontend/panels/music/bars.js`, `meter.js`, `device-rows.js`, `device-meters.js`; on the picture: `frontend/shell/microphone-sign.js`, `frontend/panels/music/sound-sign.js` | [music.md](contracts/music.md#the-meter) |
| the landing page | `landing/`; its films and pictures: `tools/landing.js`; links to YouTube and the counter of visits: `tools/lib/online.js` | |

### A new setting that is kept

The most pictures a second, `fps`, went this way; look for it in each of these files.

1. **What it may be, and its file:** `server/playback/brightness-flashing-frame-rate.js`, or a file beside it, by way of `server/storage/store.js`.
2. **Who has it:** `server/trees/home.js` for the whole home, `server/trees/tree.js` for one tree.
3. **The request:** `server/api/routes/`, and its schema in `server/api/schemas/`.
4. **The state:** `server/api/api.js`, or `state` in `server/trees/tree.js`; and `server/api/schemas/state.js`.
5. **The file with all settings:** `server/backup/settings-check.js`, `server/backup/settings-backup.js`, `server/api/schemas/settings-file.js`.
6. `npm run api-docs -- --write`. `tests/every-setting.real.js` says what is still missing.
7. **The page:** `frontend/data/connection.js`, `frontend/panels/settings/`, and its words in `shared/locales/`.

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
| light show | a show written to one song, played as finished pictures (`server/light-shows/`). Only this is called so: a *show* is anything that can be put on the tree |
| marks | which effects flash on this very tree (in the state); when a map is made by hand, the LEDs somebody pointed out |
| run | what makes the pictures of an effect, wherever it came from: "these pictures, from here on, with these settings" (`player/drawing/effect-run.js`) |
| sandbox | the walls around code nobody has to trust: it can do nothing but draw (`player/drawing/sandbox.js`; in the page it is the closed box, `frontend/sandbox/`) |
| editor pictures | finished pictures of an effect that somebody is writing on a page, sent some time ahead, 30 a second. In the web API, the state and the messages to a string they are called `live` |
| external pictures | finished pictures of another light program (LedFx, xLights), shown as soon as they come. In the web API and the state they are called `received` |
| trial | running somebody's own effect before it may go on the tree (`player/drawing/trial.js`) |
| check | finding out whether something flashes, by looking at its pictures (`server/playback/flash-checks.js`) |
| held back | what somebody or something put on, but is not seen, because nothing may flash and nobody knows yet whether it does (`effects/engine/catalogue/held-back.js`) |
| measuring pattern | a show for measuring the tree or its LEDs, such as the one that is filmed: nobody chooses it for its looks |

Editor pictures and external pictures have a file of the same name on both sides, with a function of the same name in it. In `server/inputs/` it decides: who may send, whether they may be seen just now, when it is over. In `player/string/` it shows them: for one string, over the show, with the fades. Between the two are `showPictures` and `endPictures` of the [player API](architecture/player-api.md).
