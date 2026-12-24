# Layout: where the LEDs are

Where the LEDs are, and how a tree is made up or read from elsewhere.

```js
{ strings: [ { points: [[x, y, z], ...] }, ... ] }
```

The stored layout may also have `wound: { turns, from, clockwise, stacked }` (and `regular` and `seed`, if the tree was made of a sample that has them), what the owner said about how the strings are wound (`turns` and `clockwise` are missing if they did not say), and `guessed: true` if the points come from those answers and nothing was measured. In a measured layout a string that was added later has `guessed: true` itself. Measured means by the scan, by hand, or with the app of the lights (`points()` in [driver.md](driver.md)): such a map is only a shape, so `server/trees/map-from-lights.js` fits it into the room the string had until then, as high and as wide, and turns the side it was measured from to the front. If its wire goes round the other way than the owner said, it is mirrored. The strings of the layout are in the order of `strings.json`; whoever changes that order takes the points along (`carryOver` in `server/trees/layout-points.js`).

One entry per string, one point per LED, in wire order from the controller. `x` and `y` lie on the floor, `z` points up, in any unit. `useTree` centres the layout on the trunk and scales it to the standard tree, so an effect always sees a tree of the same height. The trunk is taken to be in the middle of the LEDs, unless the layout says `trunk: [x, y]`, as a perfect spiral does.

- `useTree(layout)`, `onTree(layout, work)`, `strings()`, `placesOf(layout)` and `drawer(effect, params, n)` in `effects/engine/draw.js` are all the player and the page use of the effects.
- An effect sees one tree, the one in use, and need not know that there are others. What is known about a tree is worked out once for a layout, so `useTree` costs nothing for one that was in use before, as long as it is the same object: a layout is never changed in its place, another one takes its place. `onTree` draws on another tree in between.
- `placesOf(p)` gives the LEDs of the string being drawn: `{ height, angle, x, y, z }` each, `height` from 0 to 1, `angle` from 0 to a whole turn. A point is `{ x, y, z }`, and an LED is one, too.
- `bulbId(p, i)` numbers the LEDs over all strings.
- Sizes in the effects are in LED spacings of our own tree (`shared/trees/living_room.js`), which is the standard one: it is `ZTOP` = 27.071 high.
- `glow()` lets small lights grow on a sparse tree, so they do not vanish between the LEDs. An effect that paints a small light in its own way uses `wide(size)`.
- `wire(p)` is for patterns that run along the string: it gives a stretch of about 200 steps of wire, and `repeat` puts it on a string of any length.
- What an effect works out from the tree and keeps must be forgotten when the tree changes: the helper `keep(places, key, workOut)` keeps it for each tree, `onNewTree(forget)` says when to forget it by hand.

`naturalTree(settings)` in `shared/trees/natural.js` makes a layout that looks like a really decorated tree, always the same one for the same settings:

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

`markedTree({ leds, marks, clockwise, stacked, width })` in `shared/trees/marked.js` makes one from the LEDs somebody marked as being right in front, one for each turn of each string.

The page looks at the tree from halfway between `x` and `y` (45 degrees), so a measured layout is turned to have the side it was filmed from there.

`shared/trees/formats.js` reads and writes the maps of other tree projects: `toGift`, `fromGift` (lines `x,y,z`, as for Matt Parker's trees), `toPixelblaze`, `fromPixelblaze` (a JSON list), and `readMap(text, lengths)` for either. The axes are the same as ours. These formats do not know strings: `lengths`, for example `[200, 200]`, says how many LEDs each has. A bad file throws an error that says what is wrong and where.

`shared/trees/matt_parker_2021.js` is his tree of 2021 (MIT licence): the default export to paint on, and `numbered`, all 500 LEDs as the animation tables count them.
