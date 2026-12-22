# How it is built

The map for everybody who changes the code. If the code and this page disagree, one of them is a bug: fix it in the same change.

## The pieces

| Place | What it is |
|---|---|
| `web/` | The page. It also runs with no server at all: that is the online demo |
| `web/app/` | The page's modules: 3D view, cards, tuning, language, connection |
| `web/app/panels/` | Larger tools that open inside the page: setup, scan, timetable, profiles, lab |
| `web/effects/` | The effects, one file per family, and their shared tools in `lib/` |
| `web/trees/` | Ready-made layouts, and the generator of natural-looking trees |
| `web/locales/<language>/` | Every text a person reads |
| `player/` | Plays on the real tree: one process per string, supervised |
| `drivers/` | One file per kind of lights |
| `server.js`, `server/` | Serves the page, answers its requests, keeps the settings |
| `scan/` | Turns phone videos into a layout: [scanning.md](scanning.md) |
| `data/` | Everything personal. Never in the repository |

Rules that hold everywhere:
- No runtime dependencies. Node 22.15 or newer, ES modules, and what the browser has. Two exceptions are shipped as files: the 3D library and the fonts.
- Code in `web/effects`, `web/trees` and `web/app/catalogue.js` runs in both the browser and Node: no `fs`, no `document`.
- Nothing refers to a kind of lights by name outside `drivers/`. One exception: taking over the settings of the program before 1.0, which knew one kind only.
- Nothing assumes a number of strings or LEDs.
- The page makes no request to any other machine.
- The code reads well without explanation: short comments that say why, in plain English.

## Layout: where the LEDs are

```js
{ strings: [ { points: [[x, y, z], ...] }, ... ] }
```

One entry per string, one point per LED, in wire order from the controller. `x` and `y` lie on the floor, `z` points up, in any unit. `useTree` centres the layout on the trunk and scales it to the standard tree, so an effect always sees a tree of the same height.

- `useTree(layout)`, `strings()` and `drawer(effect, params, n)` in `web/effects/draw.js` are all the player and the page use of the effects.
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
| `smooth` | `false` | an even spiral, with nothing left to chance |

`markedTree({ leds, marks, clockwise, stacked, width })` in `web/trees/marked.js` makes one from the LEDs somebody marked as being right in front, one for each turn of each string.

The page looks at the tree from halfway between `x` and `y` (45 degrees), so a measured layout is turned to have the side it was filmed from there.

## Effect

```js
export default { id, mood, defaults, colors, forString };
```

- `colors(t, p)` returns one `[r, g, b]` (whole numbers, 0 to 255) for every LED of string `p.string` (1, 2, ...), `t` seconds after the effect started. It depends on nothing but `t`, `p` and the tree, so every process and every browser draws the same picture.
- `mood` is `calm`, `party`, `night` or missing.
- `forString(p, n)` is optional: the parameters for string `n`, for effects that vary from string to string.
- The texts are in `web/locales/<language>/effects.js`, under the effect's id.

## Show: anything that can be put on the tree

Everything playable has an id: a built-in effect (`candles`), a profile (`p-...`), a layer recipe (`r-...`), an own code effect (`own-...`). `web/app/catalogue.js` turns an id into `{ effect, params }`, for the page and the player alike. Favourites, groups, the timetable and links hold these ids and never look inside.

- Profile: `{ id, name, effect, params }`, with only the changed parameters.
- Recipe: `{ id, name, layers: [...] }`. Data, not a program, so it is safe to take from anybody.

## Driver: one kind of lights

How to write one: [drivers.md](drivers.md). A file in `drivers/` with this default export:

```js
export default {
  id: 'example',
  name: 'Example lights',
  settings: [{ key: 'address', label: 'IP address', required: true }],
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
| `health({ timeout })` | resolves to `{ ok, detail }`; never throws. `ready: false` with it: the lights answer but do not show the frames, so `start()` is needed. `hold: true`: somebody else is using them, send nothing |
| `close()` | free sockets and timers |
| `correct(frame)` | optional: colour correction for this kind of LED; returns a new frame |
| `points()` | optional, for lights that know where their LEDs are: resolves to `[[x, y, z], ...]`. Not used yet |

- `discover` with an `address` asks only there. `leds` is null if the lights do not say.
- Two settings have a meaning for the core: `address`, and `id`. When a string stops answering, it is looked for with `discover` by its `id`, and its new `address` is kept. A string without an `id` gets the one `discover` tells for its address.
- Every string is opened in two processes. The supervisor calls `discover` and `health`; the player calls `paint` and `stop`; both call `start` and `close`. So a driver may keep something shared for `discover` and `health` (a port only one process can listen on), and never needs to know why.
- An entry with `raw: true` in `strings.json` gets its frames without `correct`, for measuring the LEDs with the levels pattern.

The core keeps the pace, fades, brightness, retries and logging. A driver only speaks the language of its lights.

## On the real tree

`player/keeper.js` runs inside the server: one player process per string, and a watch over each string. `player/player.js` is told everything by the supervisor over their channel (its entry, the layout, the show, "start again"), so it reads no file but the effects. It ends when its server ends.

- Every show has a start on a clock that never jumps and is the same for all processes of a computer (`player/clock.js`). That keeps the strings in step, also after a player is started again. The computer's own clock is read once, when the server starts.
- A late frame is left out, never sent in a burst.
- Strings are asked every 5 s. Without an answer the pauses are 1, 2, 4, 8, 10 s; after three questions the string counts as gone and is looked for. So the picture is back within 15 s after the string can answer again, also at a new address.
- Lights off means black frames, not `stop()`: many lights show a colour of their own when left alone. `stop()` is for the end of the program.

## Data folder

`data/`, or wherever `TREE_DATA` points. Only `server/store.js` reads and writes it: whole files, written beside and renamed, with the previous copy kept as `.bak`. A file is made when there is something to keep; without `strings.json` the show plays on simulated strings. A damaged file is kept as `.damaged` and replaced by its `.bak`.

| File | Holds |
|---|---|
| `strings.json` | the strings in order: `{ name, driver, ...the driver's settings }` |
| `layout.json` | the layout, if scanned or set up; otherwise `web/trees/living_room.js` is used |
| `layout_before.json` | the one before it, for going back; `null` is the ready-made tree |
| `favourites.json` | favourite groups: `{ groups: [{ id, shows: [ids] }], rotate }`; the first group is "the favourites" |
| `profiles.json`, `recipes.json` | own profiles and recipes |
| `timetable.json` | time slots |
| `settings.json` | brightness, language, flashing allowed, password hash |
| `show.json` | what the tree shows: `{ id, params, since }` |
| `effects/` | own code effects |
| `clips/` | videos of own effects |
| `scans/` | the phone scan: `list.json` with the videos in order, for each video a file with what was read from it, and `map.json` with the last result. A video itself is deleted once it is read |

## Connection: with a server or without

The page never calls `fetch` for its data. `web/app/connection.js` returns an object with the same methods in two forms: one asks the server, the other keeps things in the browser's storage (the online demo, and working on effects). `connection.can` says what this form is able to do (`tree`, `setup`, `scan`, `timetable`, `clips`), and the page hides the rest. `connection.scan` (`web/app/panels/scan/requests.js`) is what the scan asks; it is there if `can.scan` is.

## Requests

What the server answers. Bodies and answers are JSON; a refused request answers with a 4xx status and `{ error }`.

| Request | Body | Answer |
|---|---|---|
| `GET /api/state` | | the state, below |
| `POST /api/show` | `{ id, params }` | the state. `params` holds only what differs from the effect's own, and may be left out. The same `id` again changes the parameters where the effect is now, without starting it over: that is tuning. `{ id: null }` turns the lights off. An unknown `id` is refused with 400 |
| `POST /api/favourite` | `{ id, on }` | the state |
| `POST /api/rotate` | `{ on }` | the state. On: every 2-3 minutes another random favourite |
| `POST /api/clip?id=...` | the recorded video | `{ ok: true }` |
| `/api/scan/...` | | the phone scan, below |
| `GET /api/log` | | the recent log as plain text, for a bug report: no addresses, no device ids |

```js
{
  version: '1.0.0',
  show: { id: 'candles', params: {}, since: '2026-12-22T17:00:00.000Z' },   // id null: lights off
  favourites: ['candles', 'aurora'],
  rotate: true, next_s: 95,      // seconds until the next favourite; null when it does not rotate
  players: true,                 // false: this server only shows pages (--no-players), and strings is empty
  strings: [{
    name: 'Lower string',        // '' if it has none; then it is called by its number
    driver: 'simulated',
    leds: 200, points: 200,      // LEDs on the string, and in the layout: if they differ, what fits is played
    ok: true, detail: '',        // ok null: not asked yet. detail: why not, one of the words below
    playing: true, fps: 30,      // frames a second just now; about 2 while the lights are off
    late: 0,                     // frames left out because they would have been late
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
| `GET map` | | the last result: `{ layout, seen, sides }`. `seen`: how many videos show each LED; `sides`: the angles the videos were taken from |
| `POST pattern` | `{ on, dim }` | shows the blinking pattern, or what was on before. If the layout is not for the strings there are, a generated one takes its place |
| `POST video` | `{ name, size }` | announces a video. Answer: `{ id, have, piece }`; `have` is how many bytes are there already (the same video, stopped halfway), `piece` the most to send at once |
| `POST upload?id=...&at=...` | bytes of the video from `at` on | Answer: `{ have }`. 409 with `{ error, have }` if `at` is not where the file ends: go on from `have` |
| `POST remove` | `{ id }` or `{ all: true }` | deletes a video and what was read from it |
| `POST settle` | `{ clockwise }` | tells a map from its mirror image, if `map.unsure` |
| `POST use` | | puts the map on the tree |
| `POST back` | | back to the layout before; a second time, forth again |
| `POST point` | `{ string, at, marks }` | marking by hand: string 0, 1, ... burns with one bright LED and the marks so far |
| `POST by_hand` | `{ strings: [[marks]], clockwise, stacked, width }` | puts the layout of `markedTree` on the tree |

A video is read, and the map worked out again, without being asked for. Both run in a process of their own (`scan/job.js`) at the lowest priority, one at a time.

```js
{
  ffmpeg: true, system: 'linux',       // false: it is missing (null: not looked yet)
  leds: [200, 200], cycle_s: 6,        // LEDs on each string, and how long the pattern takes
  pattern: false,                      // whether it is on
  videos: [{
    id, name, size, have,
    state: 'ready',                    // 'sending', 'waiting', 'reading', 'ready', 'failed'
    progress: 0,                       // while it is read, 0 to 1
    read: 214,                         // LEDs read from it
    problem: null,                     // what was wrong with it, one of the words below
  }],
  solving: null,                       // while the map is worked out, 0 to 1
  map: {                               // null: none yet
    id, old: false, used: false,       // old: a better one is on its way; used: it is on the tree
    unsure: false,                     // it may as well be its mirror image: ask, then `settle`
    well: 280, once: 90, guessed: 30,  // LEDs seen in two videos or more, in one, in none
    turns: 7.6, clockwise: false,
  },
  next: 'left',                        // where to film from: 'front', 'left', 'right', 'between', or 'enough'
  before: true,                        // there is a layout to go back to
}
```

`problem` of a video is `shaky`, `bright_room`, `too_close`, `too_far`, `short`, `few`, `other_lights` (the strings have changed since), `no_lights`, `no_video` or `failed`. A refused video has `no_video`, `too_large` (1 GB), `too_many` (12) or `no_space` as its `error`.

## Panel

A file in `web/app/panels/` that exports `title` (a text key) and `open(box, { connection, view, t })`; it returns a function that closes it. `view` is the 3D tree: `view.play(effect, params)`, `view.setLayout(layout)`.

## Texts

`t('setup.search')` looks up `search` in `web/locales/<language>/setup.js`. One file per panel, and `ui.js` for the page. English is complete and is the fallback.

## Tests

`npm test` needs no lights, no internet and no ffmpeg (tests that need ffmpeg skip themselves without it). `npm run check` measures flicker, movement and speed of the effects, on any tree: `npm run check -- --tree 1x50,3x100`. `tests/frames.json` holds fingerprints of what every effect draws on our own tree, so a change that was not meant shows up.
