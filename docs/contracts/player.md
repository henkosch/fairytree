# Playing on the real tree

The supervisor, the players, and what decides which show is on.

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

- `server/tree.js` is one tree: its strings, layout, show, brightness, timetable, scan and supervisor. `server/home.js` opens one for each line of `trees.json` and holds what they share: groups, profiles, recipes, own effects, clips, and whether anything may flash. All trees have the same rights; that the files of the first one lie elsewhere is known in `home.js` and `tree-list.js` only.
- Whoever chooses something on a tree uses `server/choosing.js`. It sees to it that an older choice, which is still being measured, does not come after it, and that what a browser is trying on the tree makes way.
- The first tree has the id `1` and keeps its files in the data folder itself, as an installation with one tree does. The others have a folder each, `trees/ID/`. The number of a removed tree is not used again as long as its folder is there; to bring it back, put its line into `trees.json` again while the program is stopped.
- A request says which tree it is about with `?tree=ID`; without it the first is meant. `POST /api/show` and `/api/lights` with `all` in the address go to all of them. The answer is always the state of the one tree. An unknown id is 404 `unknown tree`.
- In step means the same start on the clock all processes share. Trees that are to play a show together take the start of one that has it on already, or else begin now, all at the same moment. Then nobody takes turns by themselves any more. Slots of the timetable stay each tree's own.
- Lights hang on one tree at most. If the files say otherwise at the start, the later tree loses the string, and the log says so. Whoever saves a string that another tree has must say `move: true` with it. It is taken away there first, and played here when the player there has let go.
- What flashes on any of the trees counts as flashing on all: one answer, on the safe side. The effects know one tree at a time, so each further tree is measured on a second copy of them in the same process (`flashesOn` in `player/effects.js`, about 6 MB), made when there is something to measure. Own effects are tried on the layouts of all trees.
- A tree that cannot be opened is left out: `trees` in the state has it with `failed: true`, the page names it, and the log says why. The others go on.
- On the page every tree has a connection of its own (`lookAt`), so no late answer about one is taken for another. While the page is on its way to another tree (`web/app/way.js`), what is tapped waits for that one: it belongs to the tree the chooser names.
