# The file with all settings

What **Settings → Save and restore** makes and takes: everything somebody has set up, as one JSON file, `magic-fairy-tree-2026-12-23.json`. The requests are in [http.md](http.md), the files it is made of in [data.md](data.md).

```js
{
  program: 'magic-fairy-tree', format: 1, version: '1.0.0', saved: '2026-12-23T17:00:00.000Z',
  home: { flashing: true, fps: 30, home_assistant_language: 'en' },
  trees: [{
    id: '1', name: '',           // the first one is always there
    brightness: 60,
    receive: { on: false, port: 4048 },                             // other light programs
    microphone: { sensitivity: 0, device: null },   // `device`: the separate one it follows, by its
                                                                    // name or address; null for whichever there is
    turns: { on: true, group: 'favourites' },                       // the group that takes turns
    timetable: { on: true, slots: [] },
    look: {}, strings: [], layout: {}, layout_before: null,         // as in the files with these names
  }],
  groups: [], profiles: [], recipes: [],                            // as in the files, without `flashes`
  effects: { 'snow.js': 'the text' },                               // data/effects, with the files they share
}
```

- **A new setting belongs in here, too:** in `server/backup/settings-check.js`, and in `server/backup/settings-backup.js` if it has a file or a key of its own. `tests/every-setting.real.js` changes everything that a request can set, and fails if some of it is not in the file, or if there is a request, or a part of one, that it does not know.
- What was never set is left out, and has its usual value after restoring. Only without `home_assistant_language` the language stays as it is, because the connection it belongs to stays, too.
- **Not in it:** the password and the names of the page, the connection to Home Assistant, scan videos and what was read from them, clips, light shows, logs, drivers of the owner's own, and what is on just now. Drivers run without a sandbox, so they must never come in by a file. A name of the page opens it to that name.
- Whether something flashes is not in it either: it is found out anew.
- An effect whose file has a name or a size that cannot be used is left out, and restoring does not touch it.

## Checking

`server/backup/settings-check.js` builds the settings anew from what is known, and everything has to be what a request of its own could have asked for: the same functions decide (`entriesOf`, `cleanSlots`, `tidyLook`, `checkRecipe`, `tidy`). One wrong part refuses the whole file. So does a part that is not known, which also covers `__proto__`. Drivers are asked whether they can use an entry; no light is. What an effect somebody wrote does is not looked at: it is only a text, and is tried in the sandbox once it is in the folder ([effects.md](effects.md#own-code-effect-a-file-in-dataeffects)).

A file is checked when it is saved, too, so nobody finds out that it is of no use when they need it. It may have 10 MB (`shared/settings-file.js`).

`format` is raised when a program that knows only the number before would misread the file, also for a part more. That program refuses it and names the version. Whoever raises it teaches `checkSettings` the older form; settings of effects that have other names now are understood already.

## Restoring

1. The file is checked. Until here nothing has happened.
2. The settings as they are go into `before_restore.json`, and with it all other files are written: all of them or none (`writeAll`). If that is not possible nothing has happened.
3. The parts of the home end (`letGo`), all but the players. From now on nothing of it can write any more (`forNow` in `server/storage/store.js`), whatever is still under way there; a request that was gets 409 `changed meanwhile`, the player hears nothing from it any more, and the answers that go on and on (`GET /api/stream`) end, so the pages ask for them again.
4. The home is opened anew (`server/trees/reloadable-home.js`) and the players go on with it. Steps 2 to 4 are one step for everybody else: no request comes in between. If no home can be opened with the new files, everything goes on with the old ones, and the answer is an error.
5. Strings that are on another tree now are let go there first, and strings that are nowhere any more get their own mode back.

- **Lights that are off stay off.** A tree that is dark is dark afterwards, and the slot of this moment does not switch it on; the next one does what it says. Whoever switches it on before that gets what was on last, chosen by hand, and can go back to the timetable. The brightness is that of the slot all the same, as on a tree that is on: the file may have been saved in the afternoon, and nobody is to be dazzled at night. A slot with lights off says nothing about it, so there it is that of the file. A tree that comes with the file goes by the first one. If lights of a dark tree hang on another one in the file, that one is dark, too, also if it is only a part of the same controller: the player says which strings are in each other's way (`findOverlaps`), here as when it plays.
- A tree that is on goes on with its show, unless the timetable in the file says something else, or the show does not exist any more.
- **What is there for a moment** ([player.md](player.md#for-a-moment)) is over: it is in no file. What it covered goes on, and a tree that was dark below it is dark.
- **What could not be saved** until then (`unsaved` in the state) counts as it is on the tree, and not as it is in the files: a brightness, and that nothing may flash, go into the file with all settings and into `before_restore.json`, and what is on is written with the others. What still waited to be tried again is forgotten, so it cannot come after the new settings.
- **Strings that are set aside** (`overlaps`) make settings that could not be restored, so they cannot be saved as a file, and there is no way back to them. A file that has room for all of them has them played at once.
- The scan of a tree with other strings now is forgotten, and that of a tree that is not in the file. Films that were not read yet, or only half sent, are deleted: they show somebody's home.
- **Undoing** is restoring `before_restore.json`, if it is still the one that somebody was shown (`saved`). What was set until then takes its place, so that can be undone, too. The present settings may be ones that could not be restored, with a driver that is gone for example: then the page says so before anybody says yes, and offers no undo afterwards.
