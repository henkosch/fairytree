# How it is built

The map for everybody who changes the code. If the code and this page disagree, one of them is a bug: fix it in the same change.

## The pieces

| Place | What it is |
|---|---|
| `web/` | The page. It also runs with no server at all: that is the online demo |
| `web/app/` | The page's modules: 3D view (`view3d.js`, `tree3d/`), cards, tuning, language, connection |
| `web/vendor/` | The two things made by others: the 3D library and the fonts, with their licences |
| `web/app/panels/` | Larger tools that open inside the page: setup, scan, timetable, profiles, lab |
| `web/effects/` | The effects, one file per family, and their shared tools in `lib/` |
| `web/trees/` | Ready-made layouts, and the generator of natural-looking trees |
| `web/locales/<language>/` | Every text a person reads |
| `player/` | Plays on the real tree: one process per string, supervised |
| `drivers/` | One file per kind of lights |
| `server.js`, `server/` | Serves the page, answers its requests, keeps the settings |
| `scan/` | Turns phone videos into a layout |
| `data/` | Everything personal. Never in the repository |

Rules that hold everywhere:
- No runtime dependencies. Node 22.15 or newer, ES modules, and what the browser has. Two exceptions are shipped as files: the 3D library and the fonts.
- Code in `web/effects`, `web/trees` and `web/app/catalogue.js` runs in both the browser and Node: no `fs`, no `document`.
- Nothing refers to a kind of lights by name outside `drivers/`.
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

A file in `drivers/` with this default export:

```js
export default {
  id: 'example',
  name: 'Example lights',
  settings: [{ key: 'address', label: 'IP address', required: true }],
  async discover({ timeout }) { return [{ id, name, address, leds }]; },
  async open(config) { return string; },
};
```

and the opened string:

| Member | Meaning |
|---|---|
| `leds` | how many LEDs it has |
| `fps` | the most frames a second it can take |
| `start()` | get ready to show frames; safe to call again |
| `paint(frame)` | show a frame: a `Uint8Array` of `r, g, b` for each LED. Does not wait for the lights |
| `stop()` | give the lights back to their own mode |
| `health()` | resolves to `{ ok, detail }`; never throws |
| `close()` | free sockets and timers |
| `correct(frame)` | optional: colour correction for this kind of LED |

The core keeps the pace, fades, brightness, retries and logging. A driver only speaks the language of its lights.

## Data folder

`data/`, or wherever `TREE_DATA` points. Only `server/store.js` reads and writes it: whole files, written beside and renamed, with the previous copy kept as `.bak`.

| File | Holds |
|---|---|
| `strings.json` | the strings in order: `{ name, driver, ...the driver's settings }` |
| `layout.json` | the layout, if scanned or set up |
| `favourites.json` | favourite groups |
| `profiles.json`, `recipes.json` | own profiles and recipes |
| `timetable.json` | time slots |
| `settings.json` | brightness, language, flashing allowed, password hash |
| `show.json` | what the tree shows: `{ id, params, since }` |
| `effects/` | own code effects |
| `clips/` | videos of own effects |

## Connection: with a server or without

The page never calls `fetch` for its data. `web/app/connection.js` returns an object with the same methods in two forms: one asks the server, the other keeps things in the browser's storage (the online demo, and working on effects). `connection.can` says what this form is able to do (`tree`, `setup`, `scan`, `timetable`, `clips`), and the page hides the rest.

| Method | What it does |
|---|---|
| `watch(tell)` | calls `tell(state)` now and after every change, whoever made it; `null` while the server does not answer. The state is the server's, and `show.seconds`: for how long the show has been on |
| `show(id, params)` | plays a show; the one that is on takes over the new parameters where it is |
| `favourite(id, on)`, `rotate(on)` | |
| `layout()` | the tree's own layout, or null: then the page draws the living-room tree. Asks `GET /api/layout` |
| `saveClip(id, video)` | hands over a recorded video |

The browser form is used on GitHub Pages, with `?demo`, and when nobody answers `GET api/state`. All addresses are relative, so the page works under any sub-address.

A link can carry a show: `#show=aurora_3d&mint=00ff88&fold_s=4.2`. It plays on the screen only; opening a link never changes a real tree.

## Panel

A file in `web/app/panels/` that exports `title` (a text key) and `open(box, { connection, view, page, t })`; it returns a function that closes it. A line in `web/app/panels.js` puts it into the menu and says which ability of the connection it needs. The panel opens beside the 3D tree, in place of the cards.

- `view` is the 3D tree: `view.play(effect, params)` blends into an effect on the screen only, `view.setLayout(layout)` puts up another tree, any number of strings and LEDs.
- `page` is what plays: `page.current()` gives `{ id, effect, params }`, `page.play(id, params)` and `page.change(params)` show it on the screen, and on the real tree unless the person chose "only here". `page.watch(tell)` calls `tell(show)` when something else starts, and returns a function that ends it.

## Texts

`t('setup.search')` looks up `search` in `web/locales/<language>/setup.js`. One file per panel, `ui.js` for the page and `tuning.js` for the names of the effects' settings: a parameter `burn_min_s` is the name `burn_min` in the unit `s`. A parameter without a name there is shown by its own. English is complete and is the fallback. A new language is a folder and a line in `web/app/i18n.js`; the tests find what is missing, left over, or written straight into the page.

## Tests

`npm test` needs no lights, no internet and no ffmpeg (tests that need ffmpeg skip themselves without it). `npm run check` measures flicker and movement of the effects.
