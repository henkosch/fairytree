# How it is built

The map for everybody who changes the code. If the code and this page disagree, one of them is a bug: fix it in the same change.

## The pieces

| Place | What it is |
|---|---|
| `web/` | The page. It also runs with no server at all: that is the online demo |
| `web/shared/` | Rules that hold in the browser and in Node alike: what can be played, settings, groups, brightness, flashing |
| `web/app/` | The page's modules: 3D view (`view3d.js`, `tree3d/`), cards, tuning, language, connection |
| `web/vendor/` | What was made by others: the 3D library, the code editor and the fonts, with their licences |
| `web/app/panels/` | What opens beside the tree: the places (one's own effects, the timetable with the groups, the settings) and the tools (setup, scan, lab, effect editor and others) |
| `web/app/sandbox/` | The closed box in which the effect editor runs code |
| `web/effects/` | The effects, one file per family, and their shared tools in `lib/`; the lab's building blocks in `blocks/`, effects made of them in `recipes/`; the `examples/` and `lessons/` of the effect editor |
| `web/trees/` | Ready-made layouts, the generator of natural-looking trees, and the trees to choose from for the screen (`ready.js`) |
| `web/locales/<language>/` | Every text a person reads |
| `common/` | What the server and the players both need: the clock, the log, the priority |
| `player/` | Plays on the real tree: one process per string, supervised |
| `drivers/` | One file per kind of lights |
| `server.js`, `server/` | Serves the page, answers its requests, keeps the settings |
| `scan/` | Turns phone videos into a layout: [scanning.md](scanning.md) |
| `data/` | Everything personal. Never in the repository |

Rules that hold everywhere:
- No runtime dependencies. Node 22.15 or newer, ES modules, and what the browser has. Three exceptions are shipped as files: the 3D library, the code editor and the fonts.
- Code in `web/shared`, `web/effects` and `web/trees` runs in both the browser and Node: no `fs`, no `document`.
- Parts use each other in one direction only: `server` uses `player`, `scan` and `drivers`, all of them `common` and `web/shared`; the page (`web/app`) uses `web/shared`, `web/effects` and `web/trees`, never the server. `tests/architecture.test.js` has the whole list and holds everybody to it.
- Nothing refers to a kind of lights by name outside `drivers/`, except the texts for people. One more exception: taking over the settings of the program before 1.0, which knew one kind only.
- Nothing assumes a number of strings or LEDs.
- The page makes no request to any other machine.
- The code reads well without explanation: short comments that say why, in plain English.

## Layout: where the LEDs are

```js
{ strings: [ { points: [[x, y, z], ...] }, ... ] }
```

The stored layout may also have `wound: { turns, from, clockwise, stacked }` (and `regular` and `seed`, if the tree was made of a sample that has them), what the owner said about how the strings are wound (`turns` and `clockwise` are missing if they did not say), and `guessed: true` if the points come from those answers and nothing was measured. In a measured layout a string that was added later has `guessed: true` itself. The strings of the layout are in the order of `strings.json`; whoever changes that order takes the points along (`carryOver` in `server/places.js`).

One entry per string, one point per LED, in wire order from the controller. `x` and `y` lie on the floor, `z` points up, in any unit. `useTree` centres the layout on the trunk and scales it to the standard tree, so an effect always sees a tree of the same height. The trunk is taken to be in the middle of the LEDs, unless the layout says `trunk: [x, y]`, as a perfect spiral does.

- `useTree(layout)`, `strings()`, `placesOf(layout)` and `drawer(effect, params, n)` in `web/effects/draw.js` are all the player and the page use of the effects.
- `geo(p)` gives the LEDs of the string being drawn: `[height 0..1, angle, x, y, z]` each.
- `bulbId(p, i)` numbers the LEDs over all strings.
- Sizes in the effects are in LED spacings of our own tree (`web/trees/living_room.js`), which is the standard one: it is `ZTOP` = 27.071 high.
- `glow()` lets small lights grow on a sparse tree, so they do not vanish between the LEDs. An effect that paints a small light in its own way uses `wide(size)`.
- `wire(p)` is for patterns that run along the string: it gives a stretch of about 200 steps of wire, and `repeat` puts it on a string of any length.
- What an effect works out from the tree and keeps must be forgotten when the tree changes: `onNewTree(() => cache.clear())`.

`naturalTree(settings)` in `web/trees/natural.js` makes a layout that looks like a really decorated tree, always the same one for the same settings:

| Setting | Default | Meaning |
|---|---|---|
| `leds` | `[200, 200]` | how many LEDs each string has |
| `turns` | by the number of LEDs | how many times each string goes round; for stacked strings, all of them together |
| `from` | `'bottom'` | where the first LED is; or `'top'` |
| `clockwise` | `false` | the way round from the first LED on, seen from above |
| `stacked` | `false` | one string above the other, instead of side by side |
| `width` | `0.46` | the tree's width at the bottom, for a height of 1 |
| `seed` | `1` | another number, another tree |
| `smooth` | `false` | a perfect spiral on a cone: turns of equal height, LEDs the same length of wire apart, nothing left to chance |

`markedTree({ leds, marks, clockwise, stacked, width })` in `web/trees/marked.js` makes one from the LEDs somebody marked as being right in front, one for each turn of each string.

The page looks at the tree from halfway between `x` and `y` (45 degrees), so a measured layout is turned to have the side it was filmed from there.

`web/trees/formats.js` reads and writes the maps of other tree projects: `toGift`, `fromGift` (lines `x,y,z`, as for Matt Parker's trees), `toPixelblaze`, `fromPixelblaze` (a JSON list), and `readMap(text, lengths)` for either. The axes are the same as ours. These formats do not know strings: `lengths`, for example `[200, 200]`, says how many LEDs each has. A bad file throws an error that says what is wrong and where.

`web/trees/matt_parker_2021.js` is his tree of 2021 (MIT licence): the default export to paint on, and `numbered`, all 500 LEDs as the animation tables count them.

## Effect

```js
export default { id, mood, flashes, defaults, colors, forString };
```

- `colors(t, p)` returns one `[r, g, b]` (whole numbers, 0 to 255) for every LED of string `p.string` (1, 2, ...), `t` seconds after the effect started. It depends on nothing but `t`, `p` and the tree, so every process and every browser draws the same picture.
- `mood` is `calm`, `party` or `night`: the filters go by it, and the card says it. Every effect of ours has one, only the measuring patterns do not; for somebody's own it may be missing.
- `flashes: true` marks an effect that flashes fast. That is three flashes a second over a large part of the tree, strong red counted by itself, or a sudden flash of the whole tree such as lightning (`web/shared/flashing.js`). It is measured, not judged: `node tools/flashing.js` says which effects need it and records that for the tests. An effect that draws other frames than before has to be measured again. On few LEDs more effects flash: the server measures them once on its own layout, if it has one, and the state says which as `marks`. With several trees: on each.
- `forString(p, n)` is optional: the parameters for string `n`, for effects that vary from string to string.
- The texts are in `web/locales/<language>/effects.js`, under the effect's id.

`fromTable(csv, layout)` in `web/effects/table.js` turns an animation table (`FRAME_ID,R_0,G_0,B_0,R_1,...`, a line for each frame) into an ordinary effect for any tree. `layout` is the tree the table was made for, usually `numbered`. Its parameters are `fps` and `turn_deg`, to turn a picture towards the room. Tables belong to their authors: none in the repository.

## Show: anything that can be put on the tree

Everything playable has an id: a built-in effect (`candles`), a profile (`p-...`), a layer recipe (`r-...`), an own code effect (`own-...`). `web/shared/catalogue.js` turns an id into `{ effect, params, name, flashes }`, for the page and the server alike; the own shows are handed to it with `setOwn()`, and a new kind of them is an entry in its `OWN`. A show with a `name` is the owner's, one without is built in. The effect of a show has to be the same object every time: that is how the 3D tree knows that it goes on. Favourites, groups and the timetable hold these ids and never look inside. An id may mean nothing any more: then it is left out wherever something is chosen by itself.

- Profile: `{ id, name, effect, params, flashes }`, with only the changed parameters. What does not fit the effect any more is ignored. `flashes` is measured after saving. Until then `find()` says `measured: false`: when nothing may flash, such a show is not chosen by itself, but it is not taken off the tree either.
- What is tuned on top of a show is told as changes to the show's own settings: for a profile, to the profile.
- `web/shared/book.js` has the rules for changing profiles, recipes and groups, for the server and the browser alike.
- Own code effect: a file in `data/effects/`. Its chapter is below.
- Recipe: `{ id, name, mood, layers: [...] }`. Data, not a program, so it is safe to take from anybody. Next chapter.

## Recipe: an effect made of layers

```js
{ id: 'r-lake', name: 'My lake', mood: 'calm', layers: [
  { block: 'background', colors: ['#001e78', '#005064'], strength: 0.3 },
  { block: 'rings', blend: 'add', rims: 2, size: 1.5 },
] }
```

The first layer is the lowest. A layer names a building block; what it leaves out has its usual value. Besides the block's own settings every layer has:

| Setting | Meaning |
|---|---|
| `blend` | how it meets the layers below: `add` its light, `cover` them where it shines, `multiply` them like coloured glass, or `mask`: they show only where it shines. The lowest layer in sight is always added |
| `strength` | 0 to 1 |
| `seed` | 1 to 9999: the same, arranged another way. Left out, it is the layer's place in the list |
| `hidden` | `true`: kept, but not drawn |

`mood: 'night'` keeps the whole effect dim, whatever the layers add up to.

- `name` is text somebody typed, perhaps a stranger. `cleanName` takes out what is invisible or turns the text around, but it is never HTML: show it with `textContent`.
- Only one layer can be a `beat`, at most 116 a minute, and what else comes and goes over the whole tree does so slowly enough: no recipe flashes more than three times a second. Those of ours that count as flashing all the same are named in `FLASHING` in `web/effects/recipes/index.js`; `node tools/flashing.js` measures them with the effects. Whether an own one counts as flashing for somebody who wants none is measured after saving, as for a profile.

| Function | Where | What for |
|---|---|---|
| `checkRecipe(anything)` | `web/effects/lib/recipe.js` | returns `{ recipe, problems }`: a clean, complete copy, or null and what is wrong (texts: `lab.problems`). Takes an object or its JSON text. Everything that comes from outside goes through it |
| `fromRecipe(recipe)` | `web/effects/lib/layers.js` | an ordinary effect, ready to draw. Its only parameter is `recipe`, so the lab changes it while it plays. A bad recipe is an error here, never while drawing |
| `BLOCKS`, `settingsOf(block)`, `newLayer(block, seed)`, `MOODS`, `LIMITS` | `web/effects/blocks/index.js`, `web/effects/lib/recipe.js` | what an editor needs: the blocks, and every setting of a layer as data (`web/effects/blocks/settings.js`) to draw a control from |
| `RECIPES` | `web/effects/recipes/index.js` | the ready recipes. Texts: `web/locales/<language>/effects.js`, under the id |
| `surprise(seed, name)` | `web/effects/recipes/surprise.js` | a random recipe in good taste, always the same one for the same seed |

How recipes become shows (`web/shared/recipes.js`):

- A ready recipe is an effect like any other. An own one is played by the effect `r-new`, whose parameter `recipe` holds it; so a player needs to know nothing about own recipes. What the lab works on is `r-new`, or a saved recipe, tuned with another `recipe`. One of ours is never tuned: the first change makes it `r-new`. `ownWork()` in `web/app/drafts.js` is the list of all own ones, saved or not.
- `recipes.json` holds them in short form (`compactRecipe`): what is left out has its usual value. A new one gets its id from the server or the browser that keeps it, never from the file or link it came from, so ours cannot be replaced.
- In a link the recipe is one word: `#show=r-new&recipe=...`. It is checked like everything from outside.

A building block is a file in `web/effects/blocks/`: `{ id, blend, strength, settings, paint(t, s, on) }`. It paints the light of one layer on the canvas `on` (`web/effects/blocks/canvas.js`), and must stay smooth over the whole range of its settings. Its texts are in `web/locales/<language>/lab.js`.

## Own code effect: a file in `data/effects/`

An effect module as above, without an `id`: `snow.js` is `own-snow`. It may also export `title` and `story`, a text or one for each language (`{ en, hu }`). How to write one: [AGENTS.md](../AGENTS.md).

- **It is a program with full access to the computer.** It comes from that folder only; no request can bring one.
- It imports `'magic-fairy-tree'` (`web/effects/helpers.js`) and files beside it that begin with an underscore, nothing else. In Node a hook knows that name (`player/effects.js`), in the browser the import map in `index.html`; its hash is in the security header.
- `server/own-effects.js` looks into the folder every second. What is new is tried in a process of its own (`player/trial.js`): frames for a quarter of an hour, their time, whether it flashes. Only then does it get into the catalogue. The results are kept in `own_effects.json`, so nothing is tried twice.
- From then on everybody gets the text that was tried, by its version: the players with the show (`code`), the pages from `own-effects/VERSION/FILE`. A broken edit, a locked file, a restart or an update of the program changes nothing: the last good text is in `own_effects.json`, too, and goes on until the new one was tried.
- A verdict that may come from a busy computer (too slow, standing still, too much memory) is not kept; the file is tried again after ten minutes.
- What the trial could not see: a player tells of a mistake (`mistake`), and the page shows it for a while. An effect that brings a string to a standstill twice without five good minutes in between (`stuck`) is taken off, something else plays, and it stays off until its file changes or the program starts again.
- The server itself never runs any of it. It knows the settings, and has flashing measured by the trial.
- In the state `effects` lists those that work, `broken` the rest, first what concerns the effect that plays or was taken off, then the newest: `{ file, line, message }`, for our own reasons also `reason` and `values`, which the page says in its language (`web/locales/*/own.js`), with `playing: true` for one that makes mistakes on the tree. Settings that break an effect are refused with 400 and `broken settings`.
- `helpers.js` may grow, but nothing leaves it: somebody's effect may use it.

## Sandbox: code that runs in the page

The effect editor (`web/app/panels/code.js`) runs code that somebody typed, or got from a stranger. It must not reach the page, its storage, the server or the internet, and no request may bring it to the server. Files: `web/app/sandbox/`.

- `openBox(code, layout, { leds })` in `box.js` opens `frame.html` in a frame with `sandbox="allow-scripts"`: it belongs to no website. Its own policy (`default-src 'none'`, only scripts from `blob:`) is a line in the file, so it holds on GitHub Pages, too; the server sends the same one and `sandbox allow-scripts` with it. The hash of its script stands in the policy; `tests/sandbox.test.js` says what it has to be after a change.
- Without that wall the file does nothing: any website could open it in a frame of its own, and code would run as ours. It asks for its own origin first (`null`).
- In the frame a worker imports the code as a module. `'magic-fairy-tree'` is the same `helpers.js` as everywhere, read by the page and handed in (`library.js`). Before the code comes, everything but the language itself is taken away from the worker.
- The page asks, the box answers, one answer to each question: `ready` resolves to what the code exports, `frames(from, count, params)` to `{ frames, ms }`, all LEDs of `count` pictures as bytes. The frame lets nothing else through, and `answers.js` checks everything again. An answer nobody asked for ends the box.
- No answer for 2.5 seconds means an endless loop. Time in which the page is out of sight does not count, and little of that in which it is busy; and first the frame is asked how long an idle worker takes, for on a slow device the code may only wait its turn, and gets the same time once more. Then the frame is removed, and with it the worker. Then the code runs once more with every loop counted (`countingLoops` in `panels/code/source.js`), to find the line; if it comes to an end now, it was only slow and is tried again.
- What leaves the box for the real tree are pictures, never the code: see "Trying code on the real tree".
- `stream.js` makes an effect for `view.play` of a box, `recording.js` some seconds for measuring. Whether something flashes is measured on the pictures, never asked.
- Code from a link (`#code=`, packed by `panels/code/links.js`) or a file is shown and does not run before its reader presses "Run".
- `node tests/sandbox-for-real.js` attacks the box in a real Chrome.

## Effect editor: one list for all help

`web/app/panels/code/lists.js` is the only list of the helpers: their arguments, what is put in, an example. `cards.js` makes the cards at the mouse, the line under the editor, the suggestions, the list of functions and the tutorial from it, with the words of `web/locales/*/helpers.js`. The tests hold it against the real functions and the table in [AGENTS.md](../AGENTS.md).

- `meaning.js` knows what stands where in a text: the first argument of `colors` is the time, whatever it is called there.
- A step of the tutorial is a file in `web/effects/lessons/`. What is new in it, and which words it has to explain, is worked out from the files. `tasks.js` looks at the pictures, never at the text, to see whether a task is solved.
- Comments in the lessons and examples are English. `web/locales/hu/comments.js` has them in Hungarian, by the English sentence.

## Trying code on the real tree

With the switch in the effect editor the real tree shows what is being written, whatever that is: a step of the tutorial, an example, something nobody has saved. The code stays in the browser. The page sends finished pictures, and they cover the show like a sheet; below it the show, its turns and the timetable go on.

- `web/app/panels/code/feed.js` has a box of its own, on the layout of the real tree; the screen may show another tree. It makes pictures a little ahead of time, for the moment the screen will have reached then. A new version has to work in that box before it takes the place of the one before. Every change blends in over a second from the last picture that was sent: slowly enough not to count as a flash. While the code makes a mistake or does not answer, the last picture is sent again.
- `on-tree.js` is the switch. It stays on from one work to the next, and while the editor is opened again in another language. It goes off when the editor is left, after two hours in which nobody changed anything, and when somebody ended it on the server's side. The page says why, also after it was loaded again or somebody had to sign in anew.
- A program somebody else wrote reaches the real tree only once its reader has started it here, like everything that has not run on the screen yet. Until then the one before goes on there, and the page says so.
- `ticker.js` is its clock, in a worker: so it goes on while the page is behind another tab. A browser that puts the page to sleep, or a phone that locks its screen, sends nothing, and that ends it.
- `server/live.js`: one page at a time for each tree. It gets a token, and only pictures with that token count. They are numbered from 0, 30 a second. The first one is due 0.8 s after it came; from then on the clock alone says which is due, and every answer tells its number (`due`), so the page follows the server's clock. Without new pictures for 3 s it is over. The server looks at every picture with the rule of `web/shared/flashing.js`, and ends it before the third flash when nothing may flash; and at once if that is forbidden while it flashes. After 12 hours it is over in any case.
- `player/live.js`: every player gets the pictures of its string, keeps them until they are due, and fades from the show to them and back in one second. If the show below has changed meanwhile, the way back takes as long as that change was meant to, or a second from the moment somebody chooses something, switches the lights off or begins another trial. At the end the picture that is seen stands still and fades; what was still waiting is thrown away. If nothing may flash, and the picture has just got dark, it stands for 0.8 s before that, so the end is not one flash more. When they are late the last picture stays on, and what comes then blends in within a second. The overall brightness holds for them, too.
- **Who wins:** whoever chooses a show, a group or the timetable, switches the lights on or off, sets up the strings, changes the layout or starts the scan. Of the timetable only a slot with the lights off ends it. Everything else changes below: another brightness, a show whose time has come.
- A string that comes back, or a player that starts again, is back in it with the next pictures. A server that starts again knows nothing of it: the switch goes off.

## Driver: one kind of lights

How to write one: [drivers.md](drivers.md). A file in `drivers/` with this default export:

```js
export default {
  id: 'example',
  name: 'Example lights',
  settings: [{ key: 'address', label: 'IP address', required: true }],
  help: { en: ['Open their app.', 'Allow local control.'] },
  async discover({ timeout, address }) { return [{ id, name, address, leds }]; },
  async open(config) { return string; },
};
```

and the opened string:

| Member | Meaning |
|---|---|
| `leds` | how many LEDs it has |
| `fps` | the most frames a second it can take |
| `start()` | get ready to show frames; safe to call again, at any time |
| `paint(frame)` | show a frame: a `Uint8Array` of `r, g, b` for each LED. Does not wait for the lights |
| `stop()` | give the lights back to their own mode |
| `health({ timeout })` | resolves to `{ ok, detail }`; never throws. `session`: see below. `ready: false` with it: the lights answer but do not show the frames, so `start()` is needed. `hold: true`: somebody else is using them, send nothing |
| `close()` | free sockets and timers |
| `adopt(session)` | optional, with `session`: takes over what the supervisor's string got from the lights |
| `correct(frame, dimmed)` | optional: colour correction for this kind of LED; returns a new frame. `dimmed`: the brightness is below 100%, and every colour keeps to its step: what is 1 is meant to be seen |
| `points()` | optional, for lights that know where their LEDs are: resolves to `[[x, y, z], ...]`. Not used yet |

- `discover` with an `address` asks only there. `leds` is null if the lights do not say.
- Two settings have a meaning for the core: `address`, and `id`. When a string stops answering, it is looked for with `discover` by its `id`, and its new `address` is kept. A string without an `id` gets the one `discover` tells for its address.
- Every string is opened in two processes. The supervisor calls `discover` and `health`; the player calls `paint` and `stop`; both call `start` and `close`. The setup page also lets a string blink that nobody plays on yet: then the server's process does everything, in the order `open`, `health`, `start`, `paint`, `stop`, `close`. So a driver may keep something shared for `discover` and `health` (a port only one process can listen on), and never needs to know why.
- Some lights know only the newest login, so two processes would log each other out. Then only `health` logs in, and returns the login as `session` (anything that fits into JSON). The core passes it to the player's string with `adopt(session)`: at its start, and whenever it changed. It is never saved, logged or shown.
- Drivers of your own can stay outside the program, in `drivers/` in the data folder, or in another folder that `TREE_DRIVERS` names.
- `help` is optional: the steps that make these lights ready to be found, a list for each language. The setup page shows them under the driver's name, in the page's language or else in English. The page itself knows no kind of lights.
- `settings` lists everything `open` takes: the setup keeps nothing else.
- An entry with `raw: true` in `strings.json` gets its frames without `correct`, for measuring the LEDs with the levels pattern.

The core keeps the pace, fades, brightness, retries and logging. The brightness (`web/shared/dimmer.js`) is applied before `correct`, so an LED keeps its colour; measuring patterns and strings with `raw` get their frames undimmed. A driver only speaks the language of its lights.

## On the real tree

`server/keeper.js` runs inside the server: one player process per string, and a watch over each string. `player/player.js` is told everything by the supervisor over their channel (its entry, the layout, the show, "start again"), so it reads no file but the effects. It ends when its server ends.

- Every show has a start on a clock that never jumps and is the same for all processes of a computer (`common/clock.js`). That keeps the strings in step, also after a player is started again. The computer's own clock is read once, when the server starts.
- A late frame is left out, never sent in a burst.
- Players and server put themselves one priority class above the usual programs (`common/priority.js`). Linux usually refuses that; there the service file does it.
- Who a string is gets checked after every lost answer, and about once a minute: two strings can swap their addresses.
- Strings are asked every 5 s. Without an answer the pauses are 1, 2, 4, 8, 10 s; after three questions the string counts as gone and is looked for. So the picture is back within 15 s after the string can answer again, also at a new address.
- The show comes to the players resolved: an effect and all its settings. The same start with another id or other parameters goes on where it is, which is how a picture is saved as a profile without a blink.
- `server/program.js` decides what is on: somebody by hand, the timetable, or a group taking turns. What is due by the timetable is a plain function of the time (`server/timetable.js`), in the computer's local time. A container often runs in UTC: there the variable `TZ` has to say where the tree is, for example `TZ=Europe/Budapest`.
- After a start the clock is not believed while it is earlier than what was seen before, for half an hour at most: a Raspberry Pi has no clock of its own. Until then what was on stays on, and the page says so. What is due is decided before the players start, without a fade.
- A slot lasts until the next one starts. What is chosen by hand stays until then. Nothing gets dark by accident: an empty group or a show that is gone leaves on what was on.
- A slot with lights off leaves the brightness alone.
- Changes by the timetable, between night effects and at 40% brightness or less take 15 s, all others 1.
- While a measuring pattern is on, neither the timetable nor a rotation comes between, for an hour at most. The pattern of the phone scan ends after 45 minutes, also over a restart.
- Switched on at night while the timetable has the lights off, the tree is at 40% at most, unless somebody set the brightness since they went off. Night is from 22:00 to 6:00, and until 8:00 at most if it has been dark since then.
- Lights off means black frames, not `stop()`: many lights show a colour of their own when left alone. `stop()` is for the end of the program.

- Strings and layout can change while everything plays: `configure(strings)` and `setLayout(layout)` of the supervisor. A player changes over to other lights in place; lights that are not wanted any more get their own mode back.

## Several trees

One installation runs any number of trees (ten at most), all in one server process: Govee's answers come to one port of the computer, so every supervisor has to be in the process that listens there. With one tree there is no trace of this: no file, no request, no word on the page.

- `server/tree.js` is one tree: its strings, layout, show, brightness, timetable, scan and supervisor. `server.js` opens one for each line of `trees.json` and holds what they share: groups, profiles, recipes, own effects, clips, the password, and whether anything may flash.
- The first tree has the id `1` and keeps its files in the data folder itself, as an installation with one tree does. The others have a folder each, `trees/ID/`. The number of a removed tree is not used again as long as its folder is there; to bring it back, put its line into `trees.json` again while the program is stopped.
- A request says which tree it is about with `?tree=ID`; without it the first is meant. `POST /api/show` and `/api/lights` with `all` in the address go to all of them. The answer is always the state of the one tree. An unknown id is 404 `unknown tree`.
- In step means the same start on the clock all processes share. Trees that are to play a show together take the start of one that has it on already, or else begin now, all at the same moment. Then nobody takes turns by themselves any more. Slots of the timetable stay each tree's own.
- Lights hang on one tree at most. If the files say otherwise at the start, the later tree loses the string, and the log says so. Whoever saves a string that another tree has must say `move: true` with it. It is taken away there first, and played here when the player there has let go.
- What flashes on any of the trees counts as flashing on all: one answer, on the safe side. The effects know one tree at a time, so each further tree is measured on a second copy of them in the same process (`flashesOn` in `player/effects.js`, about 6 MB), made when there is something to measure. Own effects are tried on the layouts of all trees.
- A tree that cannot be opened is left out: `trees` in the state has it with `failed: true`, the page names it, and the log says why. The others go on.
- On the page every tree has a connection of its own (`lookAt`), so no late answer about one is taken for another. While the page is on its way to another tree (`web/app/way.js`), what is tapped waits for that one: it belongs to the tree the chooser names.

## Data folder

`data/`, or wherever `TREE_DATA` points. Only `server/store.js` reads and writes it: whole files, written beside and renamed, with the previous copy kept as `.bak`. A file is made when there is something to keep; without `strings.json` the show plays on simulated strings. A damaged file is kept as `.damaged` and replaced by its `.bak`. The settings are written to their `.bak` first, so that copy is never older than the password; if both are damaged every request is refused, because they may have held one.

| File | Holds |
|---|---|
| `strings.json` | the strings in order: `{ name, driver, ...the driver's settings }` |
| `layout.json` | the layout, if scanned or set up; otherwise `web/trees/living_room.js` is used |
| `layout_before.json` | the one before it, for going back; `null` is the ready-made tree |
| `favourites.json` | favourite groups: `{ groups: [{ id, name, shows: [ids] }], rotate, group }`; the first group is "the favourites", and `group` the one that takes turns if `rotate` is on. Three more are suggested once, made from the moods |
| `profiles.json`, `recipes.json` | own profiles and recipes |
| `timetable.json` | `{ on, slots }`, and what survives a restart in the middle of a slot: which one was put on last (`begun`), and whether somebody chose by hand since then (`hand`, `before`) or set the brightness (`bright`), whether the slot waits for a measurement (`missing`), and `seen`: the latest time that was right |
| `settings.json` | `brightness`, `flashing` (false: never), `password` (its hash), and `names`: the tree's own names behind a reverse proxy (`TREE_NAMES` adds more) |
| `look.json` | how the tree looks in the picture: `{ fir, baubles, table, height, width }`, only what somebody said |
| `show.json` | what the tree shows: `{ id, params, since }`, and `last`: what was on before the lights went off |
| `flashing.json` | which effects flash on this tree: `{ tree, done, flashing }`, `tree` being a hash of the layout |
| `drivers/` | drivers of the owner's own |
| `effects/` | own code effects |
| `own_effects.json` | what trying them showed |
| `clips/` | videos of own effects |
| `trees.json` | with several trees: `[{ id, name }]`, the first one's id is `1` |
| `trees/ID/` | the files of every tree but the first: `strings`, `layout`, `layout_before`, `timetable`, `show`, `look`, `flashing`, `scans/`, and `tree.json` with `brightness`, `rotate` and `group` |
| `scans/` | the phone scan: `list.json` with the videos in order, for each video a file with what was read from it, `map.json` with the last result, and `pattern.json` with what was on before the pattern. A video itself is deleted once it is read. |

## Connection: with a server or without

The page never calls `fetch` for its data. `web/app/connection.js` returns an object with the same methods in two forms: one asks the server, the other (`in-browser.js`) keeps things in the browser's storage (the online demo, and working on effects). `connection.can` says what this form is able to do (`tree`, `setup`, `scan`, `timetable`, `clips`), and the page hides the rest.

| Method | What it does |
|---|---|
| `watch(tell)` | calls `tell(state)` now and after every change, whoever made it. The state is the server's, with `show.seconds` for how long the show has been on, `gone` if its tree was removed, and `answers`: false while the server does not answer; the rest is then what it last said. What was chosen on this page counts at once: no late answer brings back what was on before |
| `show(id, params, { goOn })` | plays a show; the one that is on takes over the new parameters where it is. `goOn`: only a step back in what was on, so a group that takes turns goes on after it. Only the newest choice is sent, and it waits while the server does not answer |
| `lights({ on, brightness, flashing })` | any of them |
| `favourite(id, on, group)`, `rotate(on, group)` | without a group: the favourites |
| `next()` | the next one of the group that takes turns |
| `saveProfile(profile)`, `saveRecipe(recipe)`, `saveGroup(group)`, `remove(id)` | without an `id` a new one; the state then tells its id as `saved` |
| `timetable({ on, slots, slot, remove, follow })` | any of them |
| `layout()` | the tree's own layout, or null: then the page draws the living-room tree |
| `saveClip(id, video)` | hands over a recorded video, webm or mp4 |
| `scan` | what the phone scan asks (`web/app/panels/scan/requests.js`); null without `can.scan` |
| `signOut()` | |
| `live` | what trying code on the real tree asks (`web/app/panels/code/requests.js`): `begin()`, `pictures(token, from, colours)`, `stop(token)`; null in the browser form |
| `setup` | there if `can.setup` is: `get()`, `search(address)`, `blink(string)`, `save({ revision, strings, wound })`; see `/api/setup`. `saveTree({ id, name, sample })`, without an `id` a new one, `saveLook(look)`, and `removeTree(id)` |

`can.tree` follows the state: with simulated strings only, there is no real tree, and what plays on the screen is all there is. When the server answers 401, a password was set, and the page loads again, so its sign-in page appears.

The browser form is used on GitHub Pages, with `?demo`, and when nobody answers `GET api/state`. All addresses are relative, so the page works under any sub-address.

A link can carry a show: `#show=aurora_3d&mint=00ff88&fold_s=4.2`. A profile goes as its effect with all its settings and its `name`, because nobody else has it. It plays on the screen only; opening a link never changes a real tree.

## Back and forward

`web/app/playing.js` has the two buttons beside the name of what plays, and the line of the group that takes turns; `web/app/past.js` is the list behind them, without a page.

- One step is whatever was on the screen under one `key`: an effect however it is tuned, a recipe that is being written (by its name), a program from the editor (by its key; the steps of the tutorial are one). Turns of a group and what is chosen on another phone are steps, too, if this page showed them.
- Fifty steps are kept in this tab. The browser's own "back" is about panels (`trail.js`), not about this.
- What one goes back to plays as it is now, with the changes this browser made to it last (those of a link or another phone as they were), and never opens a panel. What is gone, or flashes when nothing may, is skipped. The buttons say where they lead; if that does not play after all, one stays where one is, and is told. It reaches the real tree exactly when choosing a card would.
- A program plays on this screen without its editor (`web/app/replay.js`), in the same closed box. If the editor is still open with it, it goes on there.
- "Next" at the end of the list: the server's next one while a group takes turns, otherwise the next card as they are filtered. While a group takes turns, only its own effects are gone forward to.

A tool that plays something itself with `page.borrow(guest)` can be gone back to if `guest` has `step()`, which gives `{ work, name, text }` or null, and `again()`, which puts it back on the screen.

## Requests

What the server answers. Bodies and answers are JSON (a body needs `Content-Type: application/json` and at most 100 kB); a refused request answers with a 4xx status and `{ error }`. Who may ask at all: [security.md](security.md). With a password set, whoever has not signed in gets 401, and the sign-in page instead of the page.

| Request | Body | Answer |
|---|---|---|
| `GET /api/state` | | the state, below |
| `GET /api/layout` | | the layout the tree is played on: the stored one with a place for every string, or one made for the strings there are. `null`: the living-room tree |
| `POST /api/show` | `{ id, params, go_on }` | the state. With `go_on` a group that takes turns goes on after a full turn, also one of the timetable, which otherwise waits for its next slot when somebody chooses. `params` holds only what differs from the effect's own, and may be left out. What the effect does not have is left out, and numbers are kept within their range. The same `id` again changes the parameters where the effect is now, without starting it over: that is tuning. `{ id: null }` turns the lights off. An unknown `id` is refused with 400, and with 403 and `flashing` what flashes when that is not wanted |
| `POST /api/lights` | `{ on, brightness, flashing }`, any of them | the state. `on` brings back what was on. `brightness` is a whole number from 5 to 100. `flashing: false`: nothing that flashes is played, whoever asks |
| `POST /api/favourite` | `{ id, on, group }` | the state. Puts a show into a group or takes it out; without `group`: the favourites |
| `POST /api/rotate` | `{ on, group }` | the state. On: every 2-3 minutes another show of the group, never one of the last few |
| `POST /api/next` | | the state. The next one of the group that takes turns, at once and with a full turn; if none does, nothing happens |
| `POST /api/group` | `{ id, name, shows }` | the state, and `saved`: its id. Without `id` a new group; otherwise what is given is changed |
| `POST /api/profile` | `{ id, name, effect, params }` | the state, and `saved`: its id. Without `id` a new profile; otherwise what is given is changed. `params` counts from the effect's own settings. If the tree shows just this, it goes on as the profile |
| `POST /api/recipe` | `{ id, name, mood, layers }` | the state, and `saved`: its id. Without the `id` of an own recipe it is a new one. If the tree shows just these layers, it goes on as the recipe. 400 if `checkRecipe` refuses it |
| `POST /api/remove` | `{ id }` | the state. Removes a profile or recipe, also from all groups, or a group. A removed profile that plays goes on as its effect with the same settings, a recipe as `r-new` |
| `POST /api/timetable` | `{ on, slots, slot, remove, follow, copy }`, any of them | the state. `copy`: the slots of the tree with that id. `slot` adds one, or changes the one with its `id`; `remove` is the `id` of one to take away; `slots` replaces them all, so it is only for the first ones. The slot of this moment starts at once if it is another one now. `follow: true`: back to the timetable |
| `POST /api/clip?id=...` | the recorded video, webm or mp4, at most 50 MB; what comes after 20 s is left out | `{ ok: true }`; 415 if it is neither, 501 without ffmpeg. The clip of a profile goes when the profile gets other settings. The clip of a profile or recipe is at `own-clips/ID.mp4` and `own-clips/ID.jpg`, relative to the page. Clips of the built-in effects go to `web/clips`, and only if the server was started with `--film` (`npm run clips`) |
| `POST /api/tree` | `{ id, name, sample }` | the state, and `saved`: its id. Without `id` a new tree, otherwise another name. `sample` (the shape of `screen.js`): it begins as a copy of that sample tree; 409 if there are strings on it, or if it was measured. 409 also if there are ten trees |
| `POST /api/look` | `{ fir, baubles, table, height, width }`, any of them | the state. How the tree looks in everybody's picture (`web/trees/look.js`). Numbers are kept within their range, the rest is left out; 400 if nothing is left |
| `POST /api/tree/remove` | `{ id }` | the state of the first tree. The lights get their own mode back; the folder stays. The first tree cannot be removed |
| `POST /api/password` | `{ password }`, or `null` for none | the state. Signs out everybody but who asked |
| `POST /api/sign-out` | | `{ ok: true }` |
| `GET /api/setup` | | `{ revision, strings, drivers, wound, measured, unmeasured }`: the entries of `strings.json` (empty before the first setup), the drivers with their `settings` and `help`, the answers about the winding or `null`, whether the layout was measured, and which strings (from 0) were not |
| `POST /api/setup` | `{ revision, strings, wound, anew }` | the same. Puts the strings on the tree at once. With `wound` the layout is made anew from it, without it every string keeps its points. `{ error: 'string', string, key, reason }`: string number `string` (from 0) cannot be used, because of its setting `key`, or `twice`, or `elsewhere`: it is on `tree`, and `move: true` in the entry takes it from there. 409 with `now`: the strings or the layout have changed since that `revision`; `now` is what there is. A measured layout is only replaced with `anew: true`, otherwise 409 `measured` |
| `POST /api/setup/search` | `{}` or `{ address }` | `{ found: [{ driver, id, name, address, leds }], port_taken }`, with `tree` if another tree has it. `port_taken`: another program on this computer gets the answers |
| `POST /api/setup/blink` | an entry | `{ ok: true }`. It blinks for four seconds, also if it is not saved yet. 409: it does not answer |
| `/api/scan/...` | | the phone scan, below |
| `POST /api/live/begin` | `{}` | `{ token, leds, lead_s }`: this page may send pictures now. `leds`: how many each string has in the layout; `lead_s`: how long before its time a picture should come. If the one before is still fading out, the answer waits for that. 409: `busy` (another page), `measuring`, `no players` |
| `POST /api/live/pictures?from=N` | `application/octet-stream`, with the token in the header `Live-Token`: at most 30 pictures, 450 kB; r, g, b of every LED, string after string | `{ due }`: the number of the picture that is due now, with a fraction, below 0 before the first. `from` is the number of the first picture sent, 0 at the beginning; what came before is left out. 429: more than 3 s too early. 403 `flashing`. 410 `over`, with `why`: `chosen`, `lights`, `measuring`, `setup`, `flashing`, `silent`, `stopped`, `long`, or `unknown` |
| `POST /api/live/stop` | `{ token }` | `{ ok: true }` |
| `GET /api/log` | | the recent log as plain text, for a bug report: no addresses, no device ids |

```js
{
  version: '1.0.0',
  set_up: true,                  // false: no lights yet, it plays on simulated strings
  measured: true,                // somebody measured where its LEDs are; such a map is never given up for a sample
  look: { fir: 'spruce', baubles: true, table: false, height: 1.5, width: 0.46 },      // how the tree looks, as far as somebody said; null: nobody did
  drawn: '3f2a9c01',             // another one whenever the layout is another one, so the page asks for it
  show: { id: 'candles', params: {}, since: '2026-12-22T17:00:00.000Z', fade_s: 1 },   // id null: lights off. fade_s: how long it blended in
  shown_s: 754.2,                // for how long it has been on: the clocks of two devices rarely agree
  live: false,                   // true: somebody tries code on the tree, and that covers the show
  brightness: 100, flashing: true,
  marks: [],                     // effects that flash on this tree only
  favourites: ['candles', 'aurora'],     // the shows of the first group
  groups: [{ id: 'favourites', name: '', shows: ['candles', 'aurora'] }],   // no name: one of ours, the page has a text for it
  profiles: [{ id: 'p-1', name: 'Blue candles', effect: 'candles', params: {}, flashes: false }],
  effects: [{ id: 'own-snow', file: 'snow.js', version: '3f2a…', titles: { en: 'Snow' }, stories: {}, flashes: false }],
  broken: [{ file: 'rain.js', line: 12, message: 'drop is not defined' }],     // files in data/effects that cannot be used
  recipes: [{ id: 'r-1', name: 'My lake', mood: 'calm', layers: [{ block: 'rings', size: 1.5 }], flashes: false }],
  rotate: true, group: 'favourites',     // whether a group takes turns now, and which
  next_s: 95,                    // seconds until the next one, or until the timetable's next slot; null when nothing takes turns, or there is no other in the group. The page's connection counts it down between two answers
  by_timetable: false,           // whether the timetable lets them take turns, and not somebody by hand
  stopped: null,                 // the show that was taken off because it flashes, for two minutes, until somebody chooses another, or until flashing is allowed again
  timetable: {                   // null in the browser form
    on: true,
    no_time: false,              // the clock is not to be believed yet: the timetable waits
    slots: [{
      id: 's-1', days: [1, 2, 3, 4, 5, 6, 7], start: '22:00',    // Monday is 1; local time of the server
      play: { group: 'g-night' },        // or { show: 'candles' }, or null: lights off
      every_min: 30,             // how often the group changes; 0: one of it, all the time
      brightness: 40,
    }],
    now: 's-1',                  // the slot of this moment, null if there is none
    by_hand: false,              // somebody chose something else since it started
    next: { id: 's-1', start: '22:00', day: 3, in_s: 5400 },
  },
  password: false,               // whether one is set
  tree: '1', trees: [{ id: '1', name: '', strings: 2, leds: 400, real: true, timetable: false }],      // only with several: which one this is about, and all of them. real: it has lights
  clips: { 'p-abc': 1766422800000 },   // own shows with a video of their own, and when it was made
  players: true,                 // false: this server only shows pages (--no-players), and strings is empty
  strings: [{
    name: 'Lower string',        // '' if it has none; then it is called by its number
    driver: 'simulated',
    leds: 200, points: 200,      // LEDs on the string, and in the layout: if they differ, what fits is played
    ok: true, detail: '',        // ok null: not asked yet. detail: why not, one of the words below
    playing: true, fps: 30,      // it answers and gets frames; frames a second just now, about 2 while the lights are off
    late: 0,                     // frames left out because they would have been late, also by a freeze of the computer
    lost: 0, seen_s: 2,          // questions without an answer, and seconds since the last answer (null: never)
  }],
}
```

`detail` is `no answer`, `port taken` (another program on this computer is using these lights), `another string` (something else answers at its address), `settings` (the driver cannot use what is in `strings.json`), or a driver's own words.

### The phone scan

All under `/api/scan/`. Everything but `map`, `video` and `upload` answers with the scan's state.

| Request | Body | What it does |
|---|---|---|
| `GET state` | | the state, below |
| `GET map` | | the last result: `{ layout, seen, sides }`. `seen`: from how many directions each LED was seen; `sides`: the angles the videos were taken from |
| `POST pattern` | `{ on, dim }` | shows the blinking pattern, or what was on before. If the layout is not for the strings there are, a generated one takes its place, marked `guessed: true` |
| `POST video` | `{ name, size }` | announces a video. Answer: `{ id, have, piece }`; `have` is how many bytes are there already (the same video, stopped halfway), `piece` the most to send at once |
| `POST upload?id=...&at=...` | bytes of the video from `at` on | Answer: `{ have }`. 409 with `{ error, have }` if `at` is not where the file ends: go on from `have` |
| `POST remove` | `{ id }` or `{ all: true }` | deletes a video and what was read from it |
| `POST settle` | `{ clockwise }` | tells a map from its mirror image, if `map.mirror` is `ask`; again to correct it. The layout's `wound` keeps it. A finished map follows a direction corrected in the setup too |
| `POST use` | | puts the map on the tree |
| `POST back` | | back to the layout before; a second time, forth again |
| `POST point` | `{ string, at, marks }` | marking by hand: string 0, 1, ... burns with one bright LED and the marks so far |
| `POST by_hand` | `{ strings: [[marks]], clockwise, stacked, width }` | puts the layout of `markedTree` on the tree |

A video is read, and the map worked out again, without being asked for. Both run in a process of their own (`scan/job.js`) at the lowest priority, one at a time; reading takes about 350 MB of memory for a minute.

```js
{
  ffmpeg: true, system: 'linux',       // false: it is missing (null: not looked yet)
  leds: [200, 200], cycle_s: 6,        // LEDs on each string, and how long the pattern takes
  wound: { from: 'top' },              // what the owner said when setting up the lights, or null: not asked again here
  pattern: false,                      // whether it is on
  videos: [{
    id, name, size, have,
    state: 'ready',                    // 'sending', 'waiting', 'reading', 'ready', 'failed'
    progress: 0,                       // while it is read, 0 to 1
    read: 214,                         // LEDs read from it
    problem: null,                     // what was wrong with it, one of the words below
  }],
  solving: null,                       // while the map is worked out, 0 to 1
  unsolved: null,                      // no map came out of these videos: 'few' lights read, or it 'failed'. An earlier map stays
  map: {                               // null: none yet
    id, old: false, used: false,       // old: a better one is on its way; used: it is on the tree
    mirror: null,                      // 'ask': it may as well be its mirror image; 'told': somebody said which one it is
    poor: false,                       // the videos do not fit together: only a rough guess
    well: 280, once: 90, guessed: 30,  // LEDs seen from two directions or more, from one, from none
    turns: 7.6, clockwise: false,
  },
  next: 'left',                        // where to film from: 'front', 'left', 'right', 'between', or 'enough'
  before: true,                        // there is a layout to go back to
}
```

`problem` of a video is `shaky`, `bright_room`, `too_bright` (the lights are white blobs), `too_close`, `too_far`, `short`, `few`, `other_lights` (the strings have changed since), `no_lights`, `no_video`, `no_space` or `failed`. A refused video has `no_video`, `too_large` (1 GB), `too_many` (12) or `no_space` as its `error`.

## Videos of the shows

The page records its own 3D picture (`web/app/film.js`), so it needs no program and works in Docker too. The server's ffmpeg makes the video small. A show without a video has a card drawn from the effect itself (`web/app/drawn.js`).

`npm run clips` films all built-in effects with a hidden Chrome, `npm run clips -- candles sea@12` only some, from that second on. It starts a server of its own that touches no lights. `npm run pictures` takes the pictures of the README and the user guide the same way (`tools/chrome.js`), `npm run pictures -- trees guide-lab` only some. The lights and the scan in them are made up.

## Who owns which part of the screen

- The side beside the tree (on a phone, below it) belongs to the lit one of the four places. Only its own page opens there, or one of its tools, one level deep (`web/app/panels.js`: `of`). Nothing else ever does.
- The picture has what changes the picture: the choice of the tree lies on it, in the sheet, and the side beside it stays as it is and goes on playing.
- The colours belong to an effect, so they open where they were asked for: the same sheet under its card (`tune:ID`), or on the picture for what plays. On a phone the sheet always comes from below.
- The line at the top is always the same: where the link leads, then where one is. At the root of a place there is no link.
- `web/app/trail.js` knows where one is: `{ place, open, sheet }`. Every place remembers what was open in it. "Back" goes to what one saw before, the link goes up, and after a reload one is where one was.
- What leads to another place goes there, so that its button is lit; it never borrows this one.

## Panel

A file in `web/app/panels/` that exports `title` (a text key) and `open(box, { connection, view, page, t })`; it returns a function that closes it. When another language is chosen it is closed and opened again, with `again: true`: what somebody was doing in it should then still be there. The same happens when another tree is chosen, unless the panel is `oneTree`. `wish` is what the panel is to begin with, if it was opened for something: `{ show: id }`, `{ draft: key }` or `{ playing: true }` for the lab, `{ work: key }`, `{ inside: id }`, `{ file: id }` or `{ new: true }` for the effect editor. The panel opens beside the 3D tree, in place of the cards. A line in `web/app/panels.js` says which ability of the connection it needs, and where it is found: the four places are always in sight, and a tool belongs to one of them. What is in `SHEETS` there opens on the picture instead. A tool that belongs to the settings has a row in `web/app/panels/settings.js`. One that exports `oneTree` has the tree's name above it if there are several.

- `view` is the 3D tree: `view.play(effect, params)` blends into an effect on the screen only, `view.setLayout(layout)` puts up another tree, any number of strings and LEDs.
- `page` is what plays: `page.title(id)` is its name for people. `page.current()` gives `{ id, effect, base, params }` (`base` is what a profile changes of the effect, `params` what was tuned on top), `page.play(id, params)` and `page.change(params)` show it on the screen, and on the real tree unless the person chose "only here". When nothing may flash, what is not known yet is measured before it is shown: `page.play` resolves to false if it may not be played, and after such a `page.change` the picture goes back to the last one that may, which `page.watch` tells. `page.watch(tell)` calls `tell(show, why)` when something else starts (`why` is `flashing` when a change was taken back for that), and returns a function that ends it. `page.inside(up, name, title)` says that the panel went one level in, from what is called `name` to what is called `title`: the next "back" calls `up()`, and `page.up()` does the same. `page.look(id)` goes over to another tree, `page.ownTree()` puts the tree's own layout back up, `page.layout()` resolves to the layout everything is drawn on. `page.borrow({ name, link, tune })` says that the panel plays something of its own with `view.play`: the page shows its name and leaves the screen alone until `page.borrow(null)`. A panel that exports `wide` gets more room. `page.leave()` goes to the root of the place, `page.open(id, wish)` opens another panel in the place it belongs to, or in the sheet. A panel is closed when another place is lit, and opened with `again` when somebody comes back: what they were doing has to outlive it. `page.onTree(tell)` calls `tell()` when the picture shows another tree. `page.mine` copies and removes what is one's own (`web/app/mine.js`), `page.edit(one)` opens it where it was made.
- `page.codeOnTree()`: whether code written on this page is on the real tree: `this` one that is open, or the one `before`. `page.hasScreen(guest)`: whether a guest still has the screen.
- `page.state()` is what the connection last said, and `page.listen(tell)` calls `tell(state)` whenever it says something, until its function is called.
- `web/app/dom.js` has the buttons, sliders and switches.

## Real trees and sample trees

A sample tree is something to look at, and something a real tree can be made of. It is always a copy: afterwards neither changes with the other.

| | Real tree | Sample tree |
|---|---|---|
| Kept | by the server, for everybody | in the browser (`samples` and `screen` in `web/app/storage.js`); eleven come with the program |
| Lights | strings and a map | made up, at most 1000 LEDs |
| How it looks | `look.json`, set in the look panel | part of the sample |
| What is chosen | plays on the lights | plays only here |

- **The look** (`web/trees/look.js`): kind of fir, baubles, on a table, height, width. It is for the picture. Only the width says something about the LEDs: `widened()` moves the places of a layout that is `guessed` in or out, when it is read (`layoutFor`), never those of a measured one, and never up or down. The stored layout is as wide as usual. What nobody said is left out, and then the page goes by what this browser chose before trees had a look; the first change sends that along.
- **`copyOf(screen)`** in `web/shared/screen.js` is what a real tree gets from a sample: `{ look, layout }`, the layout guessed and with `wound`, so the setup begins with these answers. Used by the server for a tree that begins (`become`, `addTree`), by the setup, and by the look panel, which takes only the look. Until there are strings the tree plays on the sample's LEDs, simulated. The other way, `page.sampleNow()` makes a sample of the tree in the picture. Of a measured one it does not get the map: a sample is made of numbers.
- `web/shared/screen.js` is which tree the picture shows: `{ tree, id, name, own, fir, baubles, table }`, `tree` being an id of `READY` in `web/trees/ready.js`, `own`, or null for the page's own; `id` belongs to one's own samples (`web/app/samples.js`, at most 20). Everything from outside goes through `tidyScreen`. In a link: `&tree=slim`, or the settings of one made by hand with its name (`&tree=2x200-8-46-150-1-tcsr&called=Hall`), `&fir=none`, `&baubles=0`, `&table=1`; so no effect may have a setting of these names. Of a real tree only the kind of fir goes along.
- `showTree()` in `web/app/main.js` is the only way to change it. While it is not the page's own tree nothing is sent to real lights, just as with "Only here", and what is not known to flash is measured on the tree that is shown. Choosing a real tree, and the panels that export `ownTree` (setup, scan and look), bring the own one back. A tool that has borrowed the screen begins anew on another tree.
- `refresh()` there keeps the own tree up to date: when `drawn` in the state is another one the layout is asked for again, and another look goes up at once, on every screen at home. `page.tryLook(look)` shows one before it is kept.
- `view.setLayout(layout, { kind, baubles, high, base })`: which kind of fir (`FIRS` in `web/app/tree3d/fir.js`, or `none`), how high it is and how far above the floor. By itself it is the Nordmann fir, and what it draws must not change by accident. A tree less than 1.2 m high is grown as a large one and then made smaller, needles, pot and all (`size.js`).

## Texts

`t('setup.search')` looks up `search` in `web/locales/<language>/setup.js`. One file per panel, `ui.js`, `lights.js`, `groups.js` and `profiles.js` for the page and `tuning.js` for the names of the effects' settings: a parameter `burn_min_s` is the name `burn_min` in the unit `s`. A parameter without a name there is shown by its own. English is complete and is the fallback. A new language is a folder and a line in `web/app/i18n.js`; the tests find what is missing, left over, or written straight into the page.

## Documents

What people need who use the program is in English and Hungarian: `install.md` and `install.hu.md`, built alike and linked to each other. What only programmers read is in English. `tests/docs.test.js` finds missing twins, different headings and links that lead nowhere.

## Tests

`npm test` needs no lights, no internet and no ffmpeg (tests that need ffmpeg skip themselves without it). `npm run check` measures flicker, movement and speed of the effects, on any tree: `npm run check -- --tree 1x50,3x100`. `npm run sheet -- NAME` draws pictures of them into a PNG file, without Chrome. `tests/frames.json` holds fingerprints of what every effect draws on our own tree, so a change that was not meant shows up.
