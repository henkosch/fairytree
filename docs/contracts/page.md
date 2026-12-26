# The page and its panels

What the modules of `frontend` agree on among themselves.

## Connection: with a server or without

The page never calls `fetch` for its data. `frontend/data/connection.js` returns an object with the same methods in two forms: one asks the server, the other (`in-browser.js`) keeps things in the browser's storage (the online demo, and working on effects). `connection.can` says what this form is able to do (`tree`, `setup`, `scan`, `timetable`, `clips`, `broker`, `backup`, `password`), and the page hides the rest.

| Method | What it does |
|---|---|
| `watch(tell)` | calls `tell(state)` now and after every change, whoever made it. The state is the server's, with `show.seconds` for how long the show has been on, `gone` if its tree was removed, and `answers`: false while the server does not answer; the rest is then what it last said. What was chosen on this page counts at once: no late answer brings back what was on before |
| `show(id, params, { goOn })` | plays a show; the one that is on takes over the new parameters where it is. `goOn`: only a step back in what was on, so a group that takes turns goes on after it. Only the newest choice is sent, and it waits while the server does not answer |
| `lights({ on, brightness, flashing, fps })` | any of them |
| `favourite(id, on, group)`, `rotate(on, group)` | without a group: the favourites |
| `next()` | the next one of the group that takes turns |
| `endMoment()` | back now from what is only there for a moment (`moment` in the state) |
| `saveProfile(profile)`, `saveRecipe(recipe)`, `saveGroup(group)`, `remove(id)` | without an `id` a new one; the state then tells its id as `saved` |
| `saveMicrophone({ device, sensitivity })` | which microphone device the tree follows; see `POST /api/microphone` |
| `sendSound(body)` | what the microphone of this page hears, for the tree; see `POST /api/sound`. Resolves to `{ by }`, whom the tree follows. Only with a server |
| `timetable({ on, slots, slot, remove, was, follow })` | any of them; `was`: how the entry was when it was opened. An error with the status 409 and `answer.now` if somebody else has changed it since |
| `layout()` | the tree's own layout, or null: then the page draws the living-room tree |
| `saveClip(id, video)` | hands over a recorded video, webm or mp4 |
| `scan` | what the phone scan asks (`frontend/data/scan-requests.js`); null without `can.scan` |
| `setPassword(password)` | the password of the page, or null for none; there if `can.password` is |
| `signOut()` | |
| `live` | what trying code on the real tree asks (`frontend/data/live-requests.js`): `begin()`, `pictures(token, from, colours)`, `stop(token)`; null in the browser form |
| `watchPictures(see)` | what covers the show on the lights and no page can draw ([http.md](http.md#what-comes-by-itself)): `see({ bytes })` for each picture and `see({ rest_s, fade_s })` at the end. Returns a function that ends it. Only with a server |
| `watchHeard(see)` | what the effect on the tree moves to ([http.md](http.md#what-comes-by-itself)): `see({ pieces, made_s })`, the last [pieces of the sound](music.md#a-piece-of-sound) and when they were sent, on the clock of the server. Returns a function that ends it. Only with a server |
| `watchSound(see)` | what the microphone devices in the home say, some 20 times a second ([http.md](http.md#what-comes-by-itself)): `see([{ id, name, ours, address, bands }])`, or `see(null)` while there is no connection for it. Returns a function that ends it. Only with a server |
| `broker` | the connection to Home Assistant, there if `can.broker` is: `get()`, `change(settings)`; see `/api/mqtt` |
| `backup` | all settings as one file, there if `can.backup` is: `get()`, `check(file)`, `restore(file)`, `before()`, `undo()`; see `/api/settings-backup`. `file` is a Blob of the type `application/json` |
| `setup` | there if `can.setup` is: `get()`, `search(address)`, `blink(string)`, `save({ revision, strings, wound })`; see `/api/setup`. `saveTree({ id, name, sample })`, without an `id` a new one, `saveLook(look)`, `saveReceived({ on, port, resume })`, and `removeTree(id)`. `maps()` and `takeMaps({ revision, anew })`: `/api/setup/maps` |

`can.tree` follows the state: with simulated strings only, there is no real tree, and what plays on the screen is all there is. When the server answers 401, a password was set, and the page loads again, so its sign-in page appears.

In Home Assistant a 401 is not ours: the page stands in a frame there, and Home Assistant lets it in with a cookie that is over 15 minutes after the last request, for example while the phone slept. Only the page around ours can renew it, and it does. So `frontend/data/sign-in-again.js` never loads the page again there on a 401. For whoever asked, it is as if nobody had answered; the state has `isShutOut`, the page says so with a button that loads Home Assistant again, and as soon as it is let in it goes on. Loading a newer page asks `GET api/health` first, everywhere.

If nothing may flash, the browser form holds back what is not known to be harmless by the same rule as the server (`effects/engine/catalogue/held-back.js`, `shared/own-flash-checks.js`). It has no flash monitor: what flashes only after the time that is measured is seen there, as on the page's screen when it plays "Only on the screen".

The browser form is used on GitHub Pages, with `?demo`, and when nobody answers `GET api/state`. All addresses are relative, so the page works under any sub-address.

A link can carry a show: `#show=aurora_3d&low=00ff88&fold_s=4.2`. A profile goes as its effect with all its settings and its `name`, because nobody else has it. It plays on the screen only; opening a link never changes a real tree.

## What the page is put together from

`frontend/main.js` puts up the picture and the show, and as soon as its texts are there `shell/page-shell.js` puts everything around them. Each part keeps what it knows to itself; whoever wants to know something asks it.

| Part | What it knows |
|---|---|
| `shell/real-tree.js` | the real tree that the page is about: the connection to it, what it last said, the way to another tree of the home |
| `shell/picture.js` | which tree the picture shows, and how it looks |
| `shell/current-show.js` | what plays here: choosing, tuning and saving it, following the real tree. `shell/show.js` says what a show is, `shell/flash-guard.js` whether one may play where nothing may flash |
| `shell/tree-pictures.js` | whether pictures from the real tree cover the current show in the picture (`view.cover`), because another light program or a light show plays on it |
| `shell/sound.js` | what the effect on the screen moves to, if it moves to sound: the microphone of this page, or what the real tree hears (`view.hear`) |
| `shell/microphone-sign.js` | the button on the picture with the tiny meter: there while the tree follows a microphone device or this page listens, and it leads to the choice of the microphone |
| `shell/screen-owner.js` | who has the screen instead of the current show |
| `shell/navigation.js`, `shell/side-panel.js`, `shell/sheet.js`, `shell/navigation-bar.js` | where one is; what is open beside the tree, and in the sheet; the bar with the places |
| `shell/title.js`, `shell/card-page.js`, `shell/tree-chooser.js`, `shell/error-line.js` | what is written on the picture and above the cards. They draw what the others know; of their own they have only what was said last, whether a hint stands there, and what is searched for (how: `shell/search.js`). The filter with the note shows what moves to sound, with a line above the cards that leads to the microphone |
| `shell/bar.js` | what the bar below the picture has on a phone: while the row with the lights is out of sight (`lights-in-bar` on the body) it has the switch and the brightness; without a real tree (`only-picture`) always, on a phone held upright, and the row is not there, so that more is seen of the cards; and `passed` says that the name of what plays is out of sight, too |
| `shell/cards.js`, `shell/lights.js`, `shell/playback-buttons.js`, `shell/rotation-line.js` | the cards, the row with the switch and the brightness, the buttons back and forward, the line of the group that takes turns: they know nothing of the page. `shell/back-and-forward.js` has what the two buttons need of it |
| `shell/editing.js`, `shell/filming.js`, `shell/links.js`, `shell/sharing.js`, `shell/full-screen.js`, `shell/hide-picture.js`, `shell/picture-menu.js` | one button or two each, the last one the menu behind "…" on a phone; `shell/buttons.js` has those that only call something |

The current show and whoever borrows the screen tell what happens as `news`: what is said there stands at the top of `current-show.js` and `screen-owner.js`, and who hears it, in which order, in `page-shell.js`. After any of it `redraw()` in `page-shell.js` puts everything right that says how things stand.

## Who owns which part of the screen

- The side beside the tree (on a phone, below it) belongs to the lit one of the four places. Only its own page opens there, or one of its tools (`frontend/panels/index.js`: `of`). Nothing else ever does.
- The picture has what changes the picture: the choice of the tree lies on it, in the sheet, and the side beside it stays as it is and goes on playing.
- The colours belong to an effect, so they open where they were asked for: the same sheet under its card (`tune:ID`), or on the picture for what plays. On a phone the sheet always comes from below.
- The line at the top is always the same: where the link leads, then where one is. At the root of a place there is no link.
- `frontend/shell/navigation.js` knows where one is: `{ place, open, sheet }`. Every place remembers what was open in it; only the effects always begin with the cards. `open` is a tool, and `>` after it one step further, which the panel made by itself (`going.inside`). "Back" goes to what one saw before, the link goes up, and after a reload one is where one was.
- What leads to another place goes there, so that its button is lit; it never borrows this one.

## Panel

A file in `frontend/panels/` that exports `title` (a text key) and `open(box, { connection, view, page, t })`; it returns a function that closes it. When another language is chosen it is closed and opened again, with `again: true`: what somebody was doing in it should then still be there. `inside` says that a page inside the panel is to be open (`page.going.inside()`), like the form of one entry. The same happens when another tree is chosen, unless the panel is `oneTree`. `wish` is what the panel is to begin with, if it was opened for something: `{ show: id }`, `{ draft: key }` or `{ playing: true }` for the lab, `{ work: key }`, `{ inside: id }`, `{ file: id }` or `{ new: true }` for the effect editor, `{ group: id }` or `{ new: true }` for the groups, `{ microphone: 'here' }` or `'device'` for the music. The panel opens beside the 3D tree, in place of the cards; after a reload the cards are not shown while it is on its way. A line in `frontend/panels/index.js` says which ability of the connection it needs, and where it is found: the places are always in sight, and a tool belongs to one of them. What is in `SHEETS` there opens on the picture instead. A tool that belongs to the settings has a row in `frontend/panels/settings/settings.js`. One that exports `oneTree` has the tree's name above it if there are several.

- `view` is the 3D tree: `view.play(effect, params)` blends into an effect on the screen only, `view.setLayout(layout)` puts up another tree, any number of strings and LEDs.
- `page` is everything else that a panel gets of the page. Nobody changes it; the timetable's page hands its two parts one of their own.

| `page.` | What it does |
|---|---|
| **`show`** | **what plays** |
| `show.now()` | `{ id, effect, base, params, name }`: `base` is what a profile changes of the effect, `params` what was tuned on top |
| `show.play(id, params)`, `show.change(params)` | on the screen, and on the real tree unless the person chose "Only on the screen". When nothing may flash, what is not known yet is measured first: `play` resolves to false if it may not be played, and after such a `change` the picture goes back to the last one that may |
| `show.become(id)` | it goes on as the profile or recipe that it was just saved as |
| `show.watch(tell)` | `tell(show, why)` when something else starts; `why` is `flashing` when a change was taken back for that. Returns a function that ends it |
| **`own`** | **one's own effects, however they were made** (`frontend/own/effects.js`) |
| `own.isPlaying(one)`, `own.play(one)`, `own.edit(one)` | the last opens it where it was made |
| `own.copy(one)`, `own.remove(one)` | resolve to its name, and to a function that brings it back; an error if it could not be done |
| `own.tell(news)`, `own.takeNews()` | `{ text, undo }`, which the list says when it is opened next |
| `own.drawList(draw)`, `own.isTuning()` | the colours may be open under a row of the list: they are put away while it is drawn, and back |
| **`picture`** | **the tree in the picture** (see [below](#real-trees-and-sample-trees)) |
| `picture.shown()`, `picture.show(changes)` | which one it is (`shared/tree-choice.js`) |
| `picture.watch(tell)` | `tell()` when it is another one. Returns a function that ends it |
| `picture.layout()`, `picture.ownLayout()` | resolve to the layout everything is drawn on, and to that of the page's own tree |
| `picture.putOwnUp()` | puts the page's own tree up again after `view.setLayout()` |
| `picture.look()`, `picture.tryLook(look)` | how the real tree looks; another look before it is kept, null for none |
| `picture.sample()` | resolves to what a sample of it begins with |
| **`going`** | **ways to other parts of the page** |
| `going.open(id, wish)` | another panel, in the place it belongs to or in the sheet |
| `going.up()` | to the root of the place |
| `going.inside(up, name, title)` | the panel went one step in, from what is called `name` to what is called `title`: the next "back" calls `up()`, and so does `going.up()` |
| `going.toTop()` | scrolls up |
| `going.toColours()` | to the cards, with a word on how one gets other colours |
| `going.toTree(id)` | to another tree of the home |
| `going.toSample(sample)`, `going.toNewTree(sample)` | to a sample with its details, and to the making of a real tree of it |
| **`screen`** | **for a panel that plays something of its own** with `view.play` (`frontend/shell/screen-owner.js`) |
| `screen.borrow(guest)`, `screen.giveBack()` | the page shows the guest's name and leaves the screen alone in between |
| `screen.isLentTo(guest)` | something that was chosen may have the screen by now |
| `screen.codeOnTree(ask)` | for the effect editor: `ask()` says whether code written on this page is on the real tree, `this` one that is open or the one `before`, or null |
| **`sound`** | **for the microphone of this page** (`frontend/shell/sound.js`) |
| `sound.listenWith(microphone)` | it listens from now on, `{ watchSound }`, or with null not any more |
| `sound.hear(pieces, late_s)` | the next pieces it hears, and how much later it is on the clock of the page. Returns them by that clock |
| `sound.isListening()` | whether it does |
| `sound.isForTree()`, `sound.send(body)` | whether the real tree is to move to it, too; tells it |
| **the rest** | |
| `state()`, `listen(tell)` | what the connection last said, and `tell(state)` whenever it says something. Returns a function that ends it |
| `share(address, title)`, `linkWith(word)` | shares an address; the one of the page with `word` after the `#` |
| `speak(language)`, `redraw()` | another language; the texts and buttons of the page anew |

- A panel that exports `wide` gets more room. One that exports `keepsPicture` works on what the picture shows: on a phone the picture stays there, a little smaller, instead of scrolling away, unless there is a real tree to look at (`can.tree`). A panel is closed when another place is lit, and opened with `again` when somebody comes back: what they were doing has to outlive it.
- `frontend/ui/dom.js` has the buttons, sliders and switches, `ui/popover.js` what opens beside a button and goes by itself. A button answers the mouse by itself; one that is only text or a picture is `bare`.
- The styles are in `frontend/css/`, read in the order in which `frontend/index.html` names them: a later file may change what an earlier one says. A large panel has its own beside it, which is there only while the panel is open (`addStyles`).
- What a phone covers at its edges is `--safe-top`, `--safe-right`, `--safe-bottom` and `--safe-left` in the styles, from `css/base.css`; nobody else asks the browser for it. In a frame they are nothing, for whoever has the frame keeps away from the edges already. Home Assistant is asked for the whole screen, and tells how much of it is covered (`framed.js`).
- The first stop of the keyboard is a link past the picture and the places, to what is beside the tree (`#skip`). Escape puts away what was opened last: a shared link, then the sheet, then one step up.
- What has the focus is always marked and never lies behind something. What was opened has it on its title: there the mark is only seen by who came by keys (`by-keys` at the body). `tests/page-in-chrome.real.js` walks through the page with real keys (`press` in `tools/lib/chrome.js`).
- A panel draws itself anew with `rebuild(box, () => children)` (`frontend/ui/rebuild.js`) whenever something has changed: what has the focus keeps it, selected text stays selected, and what somebody has opened stays open. Where the order or the name of a control may change, `keyed(key, control)` says which one it is. `removing(key, control)` is for a button that removes something at once: pressed twice it does not remove the next one.
- A panel is `frontend/panels/<name>/<name>.js`; what it is put together from is beside it. In each large one there is one file that knows what is worked on and nothing of buttons: `lab/workbench.js`, `setup/answers.js`, `code/writing.js`.

## Back and forward

`frontend/shell/playback-buttons.js` has the two buttons beside the name of what plays, and `rotation-line.js` the line of the group that takes turns; `playback-history.js` is the list behind them, without a page, `history-steps.js` says what a step in it is, and `light-show-steps.js` how light shows get among them.

- One step is whatever was on the screen under one `key`: an effect however it is tuned, a recipe that is being written (by its name), a program from the editor (by its key; the steps of the tutorial are one). Turns of a group and what is chosen on another phone are steps, too, if this page showed them.
- Fifty steps are kept in this tab. The browser's own "back" is about panels (`navigation.js`), not about this.
- What one goes back to plays as it is now, with the changes this browser made to it last (those of a link or another phone as they were), and never opens a panel. What is gone, or flashes when nothing may, is skipped. The buttons say where they lead; if that does not play after all, one stays where one is, and is told. It reaches the real tree exactly when choosing a card would.
- A program plays on this screen without its editor (`frontend/shell/replay.js`), in the same closed box. If the editor is still open with it, it goes on there.
- "Next" at the end of the list: the server's next one while a group takes turns, otherwise the next card as they are filtered. While a group takes turns, only its own effects are gone forward to, and light shows, for the group goes on after them.
- **A light show** ([light-shows.md](light-shows.md)) is one step, whatever somebody does in it, as soon as it plays or stands still, and whoever began it; not while the buttons follow nothing, as with "Only on the screen" or all trees. What goes on under it unseen is no step. Back leads to what was on before it, and playing that ends the show. If it ends by itself, is stopped or was forgotten, that is a step back: forward leads to it again.
- Back or forward to a light show puts it on the tree standing still (`lightShows.still(id, at_s)`), so that no music begins: at the second where it was left, as the state and the time since then say it, or at its beginning if it had ended by itself. Until its pictures are there the buttons go on working. Whether it can still be played is only known when it is tried.

A tool that plays something itself with `page.screen.borrow(guest)` can be gone back to if `guest` has `step()`, which gives `{ work, name, text }` or null, and `again()`, which puts it back on the screen.

## Real trees and sample trees

A sample tree is something to look at, and something a real tree can be made of. It is always a copy: afterwards neither changes with the other.

| | Real tree | Sample tree |
|---|---|---|
| Kept | by the server, for everybody | in the browser (`samples` and `screen` in `frontend/data/storage.js`); eleven come with the program |
| Lights | strings and a map | made up, at most 1000 LEDs |
| How it looks | `look.json`, set in the look panel | part of the sample |
| What is chosen | plays on the lights | plays only on the screen |

- **The look** (`shared/trees/look.js`): kind of fir, baubles, on a table, height, width. It is for the picture. Only the width says something about the LEDs: `widened()` moves the places of a layout that is `guessed` in or out, when it is read (`layoutFor`), never those of a measured one, and never up or down. The stored layout is as wide as usual. What nobody said is left out, and then the page goes by what this browser chose before trees had a look; the first change sends that along.
- **`copyOf(treeChoice)`** in `shared/tree-choice.js` is what a real tree gets from a sample: `{ look, layout }`, the layout guessed and with `wound`, so the setup begins with these answers. Used by the server for a tree that begins (`become`, `addTree`), by the setup, and by the look panel, which takes only the look. Until there are strings the tree plays on the sample's LEDs, simulated. The other way, `page.picture.sample()` makes a sample of the tree in the picture. Of a measured one it does not get the map: a sample is made of numbers.
- `shared/tree-choice.js` is which tree the picture shows: `{ tree, id, name, own, fir, baubles, table }`, `tree` being an id of `READY` in `shared/trees/ready.js`, `own`, or null for the page's own; `id` belongs to one's own samples (`frontend/own/samples.js`, at most 20). Everything from outside goes through `tidyTreeChoice`. In a link: `&tree=slim`, or the settings of one made by hand with its name (`&tree=2x200-8-46-150-1-tcsr&called=Hall`), `&fir=none`, `&baubles=0`, `&table=1`; so no effect may have a setting of these names. Of a real tree only the kind of fir goes along.
- `showTree()` in `frontend/main.js` is the only way to change it; `frontend/shell/picture.js` keeps it. While it is not the page's own tree nothing is sent to real lights, just as with "Only on the screen", and what is not known to flash is measured on the tree that is shown. Choosing a real tree, and the panels that export `ownTree` (setup, scan and look), bring the own one back. A tool that has borrowed the screen begins anew on another tree.
- `refresh()` in `picture.js` keeps the own tree up to date: when `drawn` in the state is another one the layout is asked for again, and another look goes up at once, on every screen at home. `page.picture.tryLook(look)` shows one before it is kept.
- `view.setLayout(layout, { kind, baubles, high, base })`: which kind of fir (`FIRS` in `frontend/tree3d/kinds.js`, or `none`), how high it is and how far above the floor. By itself it is the Nordmann fir, and what it draws must not change by accident. A tree less than 1.2 m high is grown as a large one and then made smaller, needles, pot and all (`size.js`).

## Videos of the shows

The page records its own 3D picture (`frontend/tree3d/film.js`), so it needs no program and works in Docker too. The server's ffmpeg makes the video small. A show without a video has a card drawn from the effect itself (`frontend/tree3d/drawn.js`).

`npm run clips` films all built-in effects with a hidden Chrome, `npm run clips -- candles sea@12` only some, from that second on. It starts a server of its own that touches no lights. `npm run pictures` takes the pictures of the README and the user guide the same way (`tools/lib/chrome.js`), `npm run pictures -- trees guide-lab` only some. The lights and the scan in them are made up.

## Texts

`t('setup.search')` looks up `search` in `shared/locales/<language>/setup.js`. One file per panel, `ui.js`, `lights.js`, `groups.js` and `profiles.js` for the page and `tuning.js` for the names of the effects' settings: a parameter `burn_min_s` is the name `burn_min` in the unit `s`. A parameter without a name there is shown by its own. English is complete and is the fallback: what nobody has translated yet is `'TO TRANSLATE'`, for a single text, all of an effect or a whole file, and the tests list it. A new language is a folder and a line in `frontend/ui/i18n.js`; the tests find what is missing, left over, or written straight into the page.
