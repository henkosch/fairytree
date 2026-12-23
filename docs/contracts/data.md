# The data folder

`data/`, or wherever `TREE_DATA` points. Only `server/store.js` reads and writes it: whole files, written beside and renamed, with the previous copy kept as `.bak`. A file is made when there is something to keep; without `strings.json` the show plays on simulated strings. A damaged file is kept as `.damaged` and replaced by its `.bak`. Strings and layouts belong together, also those of two trees when a string moves: such files are all written beside the old ones first (`.next`), then `together.json` says which of them takes which place and thereby decides, and only then do they take their places (`writeAll`, `server/files.js`). Whatever happens in between, after a restart all of them hold or none. While another program holds a file, the new one waits beside it (there may be `.next` files and `together.json` for a while), and whoever reads the file through the store gets the new one. A save that is an error has changed nothing: on a full disk, or if `together.json` itself is held for longer than half a second. A `together.json` that could not be deleted does no harm. The settings are written to their `.bak` first, so that copy is never older than the password; if both are damaged every request is refused, because they may have held one. Whether anything may flash is in there, too, so then nothing may; `tools/password.js`, which starts them afresh, leaves it like that.

| File | Holds |
|---|---|
| `strings.json` | the strings in order: `{ name, driver, ...the driver's settings }` |
| `layout.json` | the layout, if scanned or set up; otherwise `web/trees/living_room.js` is used |
| `layout_before.json` | the one before it, for going back; `null` is the ready-made tree |
| `favourites.json` | favourite groups: `{ groups: [{ id, name, shows: [ids] }], rotate, group }`; the first group is "the favourites", and `group` the one that takes turns if `rotate` is on. Three more are suggested once, made from the moods |
| `profiles.json`, `recipes.json` | own profiles and recipes |
| `timetable.json` | `{ on, slots }`, and what survives a restart in the middle of a slot: which one was put on last (`begun`), and whether somebody chose by hand since then (`hand`, `before`) or set the brightness (`bright`), whether the slot waits for a measurement (`missing`), and `seen`: the latest time that was right |
| `settings.json` | `brightness`, `receive` (`{ on, port }`: whether other light programs may play on the first tree), `music` (`{ on, effect, sensitivity }`: whether the first tree follows a microphone device, and how), `flashing` (false: never), `fps` (the most pictures a second for the lights of all trees), `password` (its hash), and `names`: the tree's own names behind a reverse proxy (`TREE_NAMES` adds more) |
| `mqtt.json` | the connection to Home Assistant: `{ on, address, port, tls, name, password, language }`, the password as it is; `home`, its own name at the broker; and `told`, the trees the broker knows of. Only the program's own user can read it (not on Windows, which has rules of its own) |
| `mqtt-ca.pem` | put there by the owner: who vouches for the broker's certificate |
| `look.json` | how the tree looks in the picture: `{ fir, baubles, table, height, width }`, only what somebody said |
| `show.json` | what the tree shows: `{ id, params, since }`, and `last`: what was on before the lights went off |
| `flashing.json` | which effects flash on this tree: `{ tree, version, done, flashing }`, `tree` being a hash of the layout and `version` that of the program |
| `drivers/` | drivers of the owner's own |
| `effects/` | own code effects |
| `own_effects.json` | what trying them showed |
| `clips/` | videos of own effects |
| `trees.json` | with several trees: `[{ id, name }]`, the first one's id is `1` |
| `trees/ID/` | the files of every tree but the first: `strings`, `layout`, `layout_before`, `timetable`, `show`, `look`, `flashing`, `scans/`, and `tree.json` with `brightness`, `receive`, `music`, `rotate` and `group` |
| `scans/` | the phone scan: `list.json` with the videos in order, for each video a file with what was read from it, `map.json` with the last result, and `pattern.json` with what was on before the pattern. A video itself is deleted once it is read. |
