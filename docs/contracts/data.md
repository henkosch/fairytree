# The data folder

`data/`, or wherever `TREE_DATA` points. Only `server/storage/store.js` reads and writes it: whole files, written beside and renamed, with the previous copy kept as `.bak`. A file is made when there is something to keep; without `strings.json` the show plays on simulated strings. A damaged file is kept as `.damaged` and replaced by its `.bak`. Strings and layouts belong together, also those of two trees when a string moves: such files are all written beside the old ones first (`.next`), then `together.json` says which of them takes which place and thereby decides, and only then do they take their places (`writeAll`, `server/storage/atomic-files.js`). A file that is to be gone goes the same way: a gravestone takes its place, a file that says so, and only that is deleted then. So the list does no harm if it is read once more later: the `.next` files are there only once, and what somebody has written since is no gravestone. Whatever happens in between, after a restart all of them hold or none. While another program holds a file, the new one waits beside it (there may be `.next` files and `together.json` for a while), and whoever reads the file through the store gets the new one. A save that is an error has changed nothing: on a full disk, or if `together.json` itself is held for longer than half a second. A `together.json` that could not be deleted does no harm. Of the settings the `.bak` says the same as the file, and is written first, so that copy is never older than the password. It belongs to the change: if that is an error, the copy is as before, too, or there is none, for it counts when `settings.json` is missing. If both are damaged every request is refused, because they may have held one. Whether anything may flash is in there, too, so then nothing may; `tools/password.js`, which starts them afresh, leaves it like that. It may run beside the server: it reads the settings only when the new password is ready, and writes beside the file under a name of its own.

| File | Holds |
|---|---|
| `strings.json` | the strings in order: `{ name, driver, ...the driver's settings }` |
| `layout.json` | the layout, if scanned or set up; otherwise `shared/trees/living_room.js` is used |
| `layout_before.json` | the one before it, for going back; `null` is the ready-made tree |
| `favourites.json` | favourite groups: `{ groups: [{ id, name, shows: [ids] }], rotate, group }`; the first group is "the favourites", and `group` the one that takes turns if `rotate` is on. Three more are suggested once, made from the moods |
| `profiles.json`, `recipes.json` | own profiles and recipes |
| `timetable.json` | `{ on, slots }`, and what survives a restart in the middle of a slot: which one was put on last (`begun`, and in it `since`, when that was), and whether somebody chose by hand since then (`hand`, `before`) or set the brightness (`bright`), whether the slot waits for a measurement (`missing`), and `seen`: the latest time that was right |
| `settings.json` | `brightness`, `receive` (`{ on, port }`: whether other light programs may play on the first tree), `microphone` (`{ device, sensitivity }`: which separate one the first tree follows, `null` for whichever there is). Until 24 December 2026 there was `music` instead, a mode of the tree: `server/trees/old-music-migration.js` carries it over, `flashing` (false: never), `fps` (the most pictures a second for the lights of all trees), `password` (its hash), and `names`: the tree's own names behind a reverse proxy (`TREE_NAMES` adds more) |
| `mqtt.json` | the connection to Home Assistant: `{ on, address, port, tls, name, password, language }`, the password as it is; `home`, its own name at the broker; and `told`, the trees the broker knows of. Only the program's own user can read it (not on Windows, which has rules of its own) |
| `mqtt-ca.pem` | put there by the owner: who vouches for the broker's certificate |
| `look.json` | how the tree looks in the picture: `{ fir, baubles, table, height, width }`, only what somebody said |
| `show.json` | what the tree shows: `{ id, params, since }`, `last`: what was on before the lights went off, and `saved`: when the file was written, in ms. A restart tells by that whether it is from before the slot of the timetable ([player.md](player.md)) |
| `flashing.json` | which effects flash on this tree: `{ tree, version, done, flashing }`, `tree` being a hash of the layout and `version` that of the program |
| `before_restore.json` | what was set before settings were restored from a file the last time, as [such a file](settings-file.md) |
| `drivers/` | drivers of the owner's own |
| `effects/` | own code effects. The program itself writes there only when settings are restored; the one before stays as `.js.bak` |
| `own_effects.json` | what trying them showed |
| `clips/` | videos of own effects. On Windows one that a browser is just reading can only get another name when a new one takes its place: such a `.old` is deleted with the next clip or at the next start |
| `shows/NAME/` | light shows, put there by the owner: `show.json`, the song and films. The program writes only into `finished/` in it ([light-shows.md](light-shows.md)) |
| `trees.json` | with several trees: `[{ id, name }]`, the first one's id is `1` |
| `trees/ID/` | the files of every tree but the first: `strings`, `layout`, `layout_before`, `timetable`, `show`, `look`, `flashing`, `scans/`, and `tree.json` with `brightness`, `receive`, `microphone`, `rotate` and `group` |
| `scans/` | the phone scan: `list.json` with the videos in order, for each video a file with what was read from it, `map.json` with the last result, and `pattern.json` with what was on before the pattern. A video itself is deleted once it is read; what belongs to none in the list goes at the start, also in the folder of a tree that was removed. |

## After a power cut

- **Every file is whole**: the old one or the new one, never half of one. Its content is on the disk (`fsync`) before it takes its place. That holds everywhere.
- **What belongs together holds as a whole or not at all.** For that the names have to get to the disk in the right order, too: the new files before `together.json` names them, `together.json` before its moves are made, and the moves before it is deleted. So the folder is made safe after each of these steps, and after every other file that takes its place.
- **What somebody set and was told that it is saved is there afterwards**, as far as the disk tells the truth about what it has written. Cheap memory cards do not always. What is dragged, a brightness or the settings of the show that is on, is there up to a second before.
- **Not promised:** on Windows a folder cannot be made safe like that, nor on some network drives. There a file may be the one before after a power cut, whole all the same. NTFS keeps a journal of its names in the order in which they were changed, so `together.json` is not overtaken there; on a file system without one it could be. Nothing is promised either for what somebody copies into the folder while the program runs, and for videos and clips, which are only written once and can be made again.

## What cannot be saved

A disk can be full, and another program can hold a file. `store.write` and `writeAll` are an error then, `NotSaved`, and what comes of it depends on whose it is:

- **What somebody sets for good** is kept first, and holds only when that worked: the timetable, whether anything may flash, pictures a second, other light programs, the microphone device, the brightness, which group takes turns, groups, profiles, recipes, the password, the lights and their places. Otherwise the request is answered with 507 and nothing has changed. While a slider is dragged only the first and the last brightness are kept, a second apart; if the last one cannot be, nobody waits for the answer any more: a darker one stays, a brighter one goes back to the one that was kept, and the state says so (`unsaved`).
- **What the program notes for itself** goes on without the file, and only the log says so (`tryToKeep`, `tryWrite`): the show that is on and whether it was chosen by hand, the slot that has begun and its brightness, the time that was seen last, what was found out about flashing and about own effects, the videos of a scan and what was read from them. If it is what the tree shows, the state says so, too.

The brightness, what the tree shows, what the timetable notes, what was found out about flashing and own effects, and which trees the broker knows of are tried again after 2 s, after 10, and then every minute until they are saved (`server/storage/save-with-retry.js`). The log has one line when that begins and one when it is over.

So the program starts and plays also if the folder takes no writes at all, with another version or layout than the last time, too. A string that two trees have and that cannot be taken off the later one stays there, and nobody plays on it.
