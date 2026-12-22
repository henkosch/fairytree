# The page and its panels

What the modules of `web/app` agree on among themselves.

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

## What the page is put together from

`web/app/main.js` puts up the picture and the show, and as soon as its texts are there `shell/surroundings.js` puts everything around them. Each part keeps what it knows to itself; whoever wants to know something asks it.

| Part | What it knows |
|---|---|
| `shell/real-tree.js` | the real tree that the page is about: the connection to it, what it last said, the way to another tree of the home |
| `shell/picture.js` | which tree the picture shows, and how it looks |
| `shell/current-show.js` | what plays here: choosing, tuning and saving it, following the real tree |
| `shell/borrowing.js` | who has the screen instead of the current show |
| `shell/trail.js`, `shell/side.js`, `shell/sheet.js`, `shell/places.js` | where one is; what is open beside the tree, and in the sheet; the bar with the places |
| `shell/title.js`, `shell/chooser.js`, `shell/tree-chooser.js`, `shell/trouble.js` | what is written on the picture and above the cards. They know nothing, they only draw it |
| `shell/editing.js`, `shell/filming.js`, `shell/links.js`, `shell/sharing.js`, `shell/full-screen.js` | one button or two each |

The current show and whoever borrows the screen tell what happens as `news`, and the others listen: what is said there stands at the top of `current-show.js` and `borrowing.js`. After any of it `redraw()` in `surroundings.js` puts everything right that says how things stand.

## Who owns which part of the screen

- The side beside the tree (on a phone, below it) belongs to the lit one of the four places. Only its own page opens there, or one of its tools, one level deep (`web/app/panels.js`: `of`). Nothing else ever does.
- The picture has what changes the picture: the choice of the tree lies on it, in the sheet, and the side beside it stays as it is and goes on playing.
- The colours belong to an effect, so they open where they were asked for: the same sheet under its card (`tune:ID`), or on the picture for what plays. On a phone the sheet always comes from below.
- The line at the top is always the same: where the link leads, then where one is. At the root of a place there is no link.
- `web/app/shell/trail.js` knows where one is: `{ place, open, sheet }`. Every place remembers what was open in it. "Back" goes to what one saw before, the link goes up, and after a reload one is where one was.
- What leads to another place goes there, so that its button is lit; it never borrows this one.

## Panel

A file in `web/app/panels/` that exports `title` (a text key) and `open(box, { connection, view, page, t })`; it returns a function that closes it. When another language is chosen it is closed and opened again, with `again: true`: what somebody was doing in it should then still be there. The same happens when another tree is chosen, unless the panel is `oneTree`. `wish` is what the panel is to begin with, if it was opened for something: `{ show: id }`, `{ draft: key }` or `{ playing: true }` for the lab, `{ work: key }`, `{ inside: id }`, `{ file: id }` or `{ new: true }` for the effect editor. The panel opens beside the 3D tree, in place of the cards. A line in `web/app/panels.js` says which ability of the connection it needs, and where it is found: the four places are always in sight, and a tool belongs to one of them. What is in `SHEETS` there opens on the picture instead. A tool that belongs to the settings has a row in `web/app/panels/settings.js`. One that exports `oneTree` has the tree's name above it if there are several.

- `view` is the 3D tree: `view.play(effect, params)` blends into an effect on the screen only, `view.setLayout(layout)` puts up another tree, any number of strings and LEDs.
- `page` is what plays: `page.title(id)` is its name for people. `page.current()` gives `{ id, effect, base, params }` (`base` is what a profile changes of the effect, `params` what was tuned on top), `page.play(id, params)` and `page.change(params)` show it on the screen, and on the real tree unless the person chose "only here". When nothing may flash, what is not known yet is measured before it is shown: `page.play` resolves to false if it may not be played, and after such a `page.change` the picture goes back to the last one that may, which `page.watch` tells. `page.watch(tell)` calls `tell(show, why)` when something else starts (`why` is `flashing` when a change was taken back for that), and returns a function that ends it. `page.inside(up, name, title)` says that the panel went one level in, from what is called `name` to what is called `title`: the next "back" calls `up()`, and `page.up()` does the same. `page.look(id)` goes over to another tree, `page.ownTree()` puts the tree's own layout back up, `page.layout()` resolves to the layout everything is drawn on. `page.borrow({ name, link, tune })` says that the panel plays something of its own with `view.play`: the page shows its name and leaves the screen alone until `page.borrow(null)`. A panel that exports `wide` gets more room. `page.leave()` goes to the root of the place, `page.open(id, wish)` opens another panel in the place it belongs to, or in the sheet. A panel is closed when another place is lit, and opened with `again` when somebody comes back: what they were doing has to outlive it. `page.onTree(tell)` calls `tell()` when the picture shows another tree. `page.mine` copies and removes what is one's own (`web/app/mine.js`), `page.edit(one)` opens it where it was made.
- `page.codeOnTree()`: whether code written on this page is on the real tree: `this` one that is open, or the one `before`. `page.hasScreen(guest)`: whether a guest still has the screen.
- `page.state()` is what the connection last said, and `page.listen(tell)` calls `tell(state)` whenever it says something, until its function is called.
- `web/app/dom.js` has the buttons, sliders and switches.

## Back and forward

`web/app/playing.js` has the two buttons beside the name of what plays, and the line of the group that takes turns; `web/app/past.js` is the list behind them, without a page.

- One step is whatever was on the screen under one `key`: an effect however it is tuned, a recipe that is being written (by its name), a program from the editor (by its key; the steps of the tutorial are one). Turns of a group and what is chosen on another phone are steps, too, if this page showed them.
- Fifty steps are kept in this tab. The browser's own "back" is about panels (`trail.js`), not about this.
- What one goes back to plays as it is now, with the changes this browser made to it last (those of a link or another phone as they were), and never opens a panel. What is gone, or flashes when nothing may, is skipped. The buttons say where they lead; if that does not play after all, one stays where one is, and is told. It reaches the real tree exactly when choosing a card would.
- A program plays on this screen without its editor (`web/app/replay.js`), in the same closed box. If the editor is still open with it, it goes on there.
- "Next" at the end of the list: the server's next one while a group takes turns, otherwise the next card as they are filtered. While a group takes turns, only its own effects are gone forward to.

A tool that plays something itself with `page.borrow(guest)` can be gone back to if `guest` has `step()`, which gives `{ work, name, text }` or null, and `again()`, which puts it back on the screen.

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
- `showTree()` in `web/app/main.js` is the only way to change it; `web/app/shell/picture.js` keeps it. While it is not the page's own tree nothing is sent to real lights, just as with "Only here", and what is not known to flash is measured on the tree that is shown. Choosing a real tree, and the panels that export `ownTree` (setup, scan and look), bring the own one back. A tool that has borrowed the screen begins anew on another tree.
- `refresh()` in `picture.js` keeps the own tree up to date: when `drawn` in the state is another one the layout is asked for again, and another look goes up at once, on every screen at home. `page.tryLook(look)` shows one before it is kept.
- `view.setLayout(layout, { kind, baubles, high, base })`: which kind of fir (`FIRS` in `web/app/tree3d/fir.js`, or `none`), how high it is and how far above the floor. By itself it is the Nordmann fir, and what it draws must not change by accident. A tree less than 1.2 m high is grown as a large one and then made smaller, needles, pot and all (`size.js`).

## Videos of the shows

The page records its own 3D picture (`web/app/film.js`), so it needs no program and works in Docker too. The server's ffmpeg makes the video small. A show without a video has a card drawn from the effect itself (`web/app/drawn.js`).

`npm run clips` films all built-in effects with a hidden Chrome, `npm run clips -- candles sea@12` only some, from that second on. It starts a server of its own that touches no lights. `npm run pictures` takes the pictures of the README and the user guide the same way (`tools/chrome.js`), `npm run pictures -- trees guide-lab` only some. The lights and the scan in them are made up.

## Texts

`t('setup.search')` looks up `search` in `web/locales/<language>/setup.js`. One file per panel, `ui.js`, `lights.js`, `groups.js` and `profiles.js` for the page and `tuning.js` for the names of the effects' settings: a parameter `burn_min_s` is the name `burn_min` in the unit `s`. A parameter without a name there is shown by its own. English is complete and is the fallback. A new language is a folder and a line in `web/app/i18n.js`; the tests find what is missing, left over, or written straight into the page.
