# How it is built

The map for everybody who changes the code. If the code and this page disagree, one of them is a bug: fix it in the same change.

## The pieces

| Place | What it is |
|---|---|
| `web/` | The page. It also runs with no server at all: that is the online demo |
| `web/app/` | The page's modules: 3D view, cards, tuning, language, connection |
| `web/app/panels/` | Larger tools that open inside the page: setup, scan, timetable, profiles, lab |
| `web/effects/` | The effects, one file per family, and their shared tools in `lib/`; the lab's building blocks in `blocks/`, effects made of them in `recipes/` |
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

| Function | Where | What for |
|---|---|---|
| `checkRecipe(anything)` | `web/effects/lib/recipe.js` | returns `{ recipe, problems }`: a clean, complete copy, or null and what is wrong (texts: `lab.problems`). Takes an object or its JSON text. Everything that comes from outside goes through it |
| `fromRecipe(recipe)` | `web/effects/lib/layers.js` | an ordinary effect, ready to draw. A bad recipe is an error here, never while drawing |
| `BLOCKS`, `settingsOf(block)`, `newLayer(block, seed)`, `BLENDS`, `MOODS`, `LIMITS` | `web/effects/blocks/index.js`, `web/effects/lib/recipe.js` | what an editor needs: the blocks, and every setting as data (`web/effects/blocks/settings.js`) to draw a control from |
| `RECIPES` | `web/effects/recipes/index.js` | the ready recipes. Texts: `web/locales/<language>/recipes.js`, under the id |
| `surprise(seed, name)` | `web/effects/recipes/surprise.js` | a random recipe in good taste, always the same one for the same seed |

A building block is a file in `web/effects/blocks/`: `{ id, blend, strength, settings, paint(t, s, on) }`. It paints the light of one layer on the canvas `on` (`web/effects/blocks/canvas.js`), and must stay smooth over the whole range of its settings. Its texts are in `web/locales/<language>/lab.js`.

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

## Panel

A file in `web/app/panels/` that exports `title` (a text key) and `open(box, { connection, view, t })`; it returns a function that closes it. `view` is the 3D tree: `view.play(effect, params)`, `view.setLayout(layout)`.

## Texts

`t('setup.search')` looks up `search` in `web/locales/<language>/setup.js`. One file per panel, and `ui.js` for the page. English is complete and is the fallback.

## Tests

`npm test` needs no lights, no internet and no ffmpeg (tests that need ffmpeg skip themselves without it). `npm run check` measures flicker, movement and speed of the effects, on any tree: `npm run check -- --tree 1x50,3x100`. `tests/frames.json` holds fingerprints of what every effect draws on our own tree, so a change that was not meant shows up.
