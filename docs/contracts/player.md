# Playing on the real tree

The supervisor, the players, and what decides which show is on. What the server and the player say to each other: [player-api.md](../architecture/player-api.md).

## On the real tree

Each tree has a supervisor (`player/supervisor.js`; all of them: `player/trees.js`). It runs in the server's process and holds the strings together; each has a player process (`player/string-process.js`), its lights with all that is known about them (`player/string-lights.js`), and a watch that asks them how they are (`player/light-watch.js`). `player/string-program.js` is told everything by the supervisor over their channel (its entry, the layout, the show, "start again"), so it reads no file but the effects. It ends when its server ends. `player/mixer.js` is what it shows: the show, the one that fades out, and the one that is getting ready.

- Every show has a start on a clock that never jumps and is the same for all processes of a computer (`shared/node/clock.js`). That keeps the strings in step, also after a player is started again. The computer's own clock is read once, when the server starts.
- A late frame is left out, never sent in a burst.
- A string gets as many frames a second as its lights take, but no more than the owner wants (`fps` in the settings, one answer for the home). A pattern that measures the tree or the LEDs always gets all of them. Checks for flashing look at 30 a second whatever is chosen: fewer pictures of the same show cannot flash more often.
- A player reports every second. One that is silent for 20 s is ended and started again. A driver that never comes back would not keep it from reporting, so every call to a driver has a limit ([driver.md](driver.md)); what an effect of somebody's own does, the player never waits for. Whoever stops twice without having played is `no player` in the state.
- Players and server put themselves one priority class above the usual programs (`shared/node/priority.js`). Linux usually refuses that; there the service file does it.
- Who a string is gets checked after every lost answer, and about once a minute: two strings can swap their addresses.
- Strings are asked every 5 s. Without an answer the pauses are 1, 2, 4, 8, 10 s; after three questions the string counts as gone and is looked for. So the picture is back within 15 s after the string can answer again, also at a new address.
- Lights that never answer are played on without asking (`unsure` in the state). Nobody can notice that they are gone, so nobody looks for them either.
- The show comes to the players resolved: an effect and all its settings. The same start with another id or other parameters goes on where it is, which is how a picture is saved as a profile without a blink.
- `server/playback/scheduler.js` decides what is on: somebody by hand, the timetable, or a group taking turns. What is due by the timetable is a plain function of the time (`server/playback/timetable.js`), in the computer's local time. A container often runs in UTC: there the variable `TZ` has to say where the tree is, for example `TZ=Europe/Budapest`.
- After a start the clock is not believed while it is earlier than what was seen before, for half an hour at most: a Raspberry Pi has no clock of its own. Until then what was on stays on, and the page says so. What is due is decided before the players start, without a fade.
- A slot lasts until the next one starts. What is chosen by hand stays until then. Nothing gets dark by accident: an empty group or a show that is gone leaves on what was on.
- A slot with lights off leaves the brightness alone.
- The brightness of a slot is kept before the slot is noted as begun, and after a restart in the middle of a slot it holds, unless somebody set another one since it began. So no power cut leaves the tree bright at night.
- What a slot puts on, also lights off, holds again after a restart in the middle of it, unless somebody has chosen something else since it began. `holdAgain` in `server/playback/scheduler.js` is the one place that decides it. That the slot has begun is in `timetable.json`, what is on in `show.json`, and either may not have been saved. Both say when they were written. If `show.json` is older than the beginning of the slot, it is from before, and the slot decides. If it is newer, what it says is on, whether or not it was also noted that somebody chose it. If the slot was not noted, it begins once more. If it was noted that somebody chose something, but not what, what `show.json` says stays.
- If nothing may flash, nothing is seen that is not known to be harmless, whoever put it on: a choice, the timetable, lights that are switched on again, the end of a scan, a restart, another map, another version of an own effect. `server/playback/current-show.js` is the one place that holds it back, on its way to the players and to the page: until it is checked its effect plays with its own settings, or the first show, or it is dark if of those nobody knows either. Then its settings come back, or something else takes its place. A choice by hand is checked before it is put on. The rule is in `effects/engine/catalogue/held-back.js`, the same for the online demo.
- A check looks at the first 15 seconds of what is tuned, and at 30 of what is kept, or the whole made-up song of 70 if it moves to sound. For what flashes later there is the lookout of the player (`player/lookout.js`), but not while an effect follows a microphone, for then it is made soft as it is drawn: for as long as nothing may flash it draws the show that is on for the whole tree, 8 s ahead of the lights, and tells the server what it sees. What would flash is taken off before it is seen, on every tree, and is known from then on: a profile, a mix, an own effect and one of ours keep that, settings that were only tuned until the next restart. It looks at every show, not at a pattern that measures the tree, nor at how one show fades into another. That costs as much as one more player: 1 to 3% of a processor core of a PC, more on a slow computer.
- If nothing may flash, no change is quicker than 1.5 s, neither to another show nor to other settings of the same one. While somebody drags a slider the newest settings blend in one after the other, so the lights follow in steps.
- A check that fails says nothing. A profile or one of ours stays unmeasured, so it is not chosen by itself, and is tried again after five minutes; a show that is held back after one; what somebody chooses, whenever they ask again.
- All this is a help, not a guarantee, and no medical one. It goes by a rule for pictures and knows nothing of what the lights make of them. It does not see an effect that breaks its contract and draws something else every time it is asked. If the computer is too slow to stay ahead, or an effect makes a mistake, there are gaps in what the lookout sees; in the first moment after settings were changed in the middle of a show it may not be ahead yet.
- Changes by the timetable, between night effects and at 40% brightness or less take 15 s, all others 1.
- While a measuring pattern is on, neither the timetable nor a rotation comes between, for an hour at most. The pattern of the phone scan ends after 45 minutes, also over a restart.
- Switched on at night while the timetable has the lights off, the tree is at 40% at most, unless somebody set the brightness since they went off. Night is from 22:00 to 6:00, and until 8:00 at most if it has been dark since then.
- Lights off means that the string itself is switched off, once the last fade is over (`switchOff()` of its driver); where that cannot be, black frames. The player reports it (`off`), and then the watch expects lights that are off: if they shine, after a power cut or because somebody has switched them on in their own app, they are switched off again, at the first answer after they were away and otherwise at the second one. And lights that say that they are off during a show are switched on, whatever they say of our pictures. They are asked 0.8 s after they were switched off, so what got lost on the way is mended soon. A string that is off is left off when the program ends, and when it is begun again. A blink from the setup, a pattern that measures the tree and pictures of a page switch it on for as long as they last.
- Whenever a string was told to show our pictures (`begun` in the player's report: it was switched on, or a new player has begun) it is asked 0.8 s later whether it does, for what tells it to may get lost. If not, it is told once more 0.3 s later (a Govee string can lose an order that follows a question at once), and so is a string that comes back after a power cut. What it says earlier does not count: it needs up to 0.6 s, and whoever tells it again meanwhile only throws it back. After that all goes at the usual pace, where it takes two such answers.
- What a string shows by itself is a faint candlelight, wherever it can be given a colour (`setOwnColour()`): it is seen after a power cut, or when our computer stops or freezes, in the night, too. The player gives it once, when it opens the lights, before their first picture, and never again. A colour that followed the show was tried on 24 December 2026: a Govee string that gets a colour between pictures falls out of them now and then, and blinks.
- When the program ends, and when a string is taken off its tree, it is let go and goes back to its own mode: a Govee string to its faint light. If the lights are off or just going off, it is switched off, where it can be.

- Strings and layout can change while everything plays: `setStrings` and `setLayout` of the player. A player changes over to other lights in place; lights that are not wanted any more are given back, as at the end of the program. Lights that move to another place in the order are held still at once. Whoever had them lets go of them first: nobody asks them or is logged in to them any more, and the player there says that it sends nothing, or has ended. Only then the string that gets them begins with them. It waits for that one string and for no other, also if that hangs on another tree, or on one that is being closed; strings that stay as they are are left alone. So lights whose driver hangs hold up nobody but whoever wants them. Two changes of the same tree come one after the other.
- When settings are restored from a file, everything the server knows of a tree is opened anew, and it tells the player everything from the beginning (`server/trees/reloadable-home.js`); there the tree with the same id goes on. So no lights are given back that hang on the same tree before and after, and lights that are off are not switched on for it, not even with black pictures. A string that has another place in the order now is begun with once more: for about half a second one sees the faint colour that it has of its own ([settings-file.md](settings-file.md#restoring)).

## Pictures of other light programs

xLights, LedFx and others can play on a tree: `server/inputs/ddp.js` hears their packets (at a port of `server/lib/udp-listener.js`), `server/inputs/external-pictures.js` decides whether they are seen, `player/received.js` shows them, and the pages that are open show the same ([http.md](http.md#what-comes-by-itself)).

- **Off** until somebody switches it on, for each tree at a port of its own: 4048 for the first, then on by the number of the tree. The protocol has no password, so only addresses that exist at home are heard, only colours are taken, and nothing is ever answered. More than 3000 packets in a second close the port for five seconds.
- **DDP** as in its [specification](http://www.3waylabs.com/ddp/): version 1, colours of three bytes (types `0x0b`, `0x01` and `0`, which xLights sends), for any output (IDs 1 to 245, and 255). What is written stays until something else is written there, and a push makes it a picture, also one without colours from another port of the same address: so xLights keeps several controllers in step. A time in the packet is read over; the push counts at once. Questions, answers, stored pictures and everything else are garbage, and garbage is nothing.
- LEDs are counted string after string, in the order of the layout. What is beyond our last one is left out, what never came is dark.
- **One sender**, known by address and port: the first, until no picture has come from it for 3 s.
- **At once:** unlike the pictures of a page these have no clock, because they may go with music. The server passes on 60 in a second at most, and each player takes the newest as soon as its lights can take one. From the packet to the lights that was 10 to 20 ms for half of the pictures and less than 40 for 95% of them, at 30 and at 60 a second, on a busy PC with pretended lights. `tests/external-pictures.real.js` measures it. The way there and back is a fade of 1.5 s.
- **Who wins:** whoever chooses a show, a group or the timetable (`makeWay`); the sender has to stop for 3 s then, or somebody lets it `resume`. While the lights are off, a pattern measures the tree or a page tries code, it is not seen either, but comes back by itself. A brightness, or a show whose time has come, changes nothing.
- **If nothing may flash** every picture is looked at with the rule of `effects/engine/flashing.js` before it is passed on. The one that would make it flash is not shown any more: the sender has to stop, as after a choice.

## For a moment

An effect, a brightness or both for 1 to 3600 seconds, and then everything is as it was: a party when the door bell rings, less light during a film. `POST /api/moment` ([http.md](http.md)) asks for it, or `flash` in an order by MQTT ([mqtt.md](mqtt.md)). The code: `server/playback/moment.js`.

**A moment lies over what is on, and changes nothing of it.** The show with its settings, the brightness, the group, who decided, and all that is kept in files go on below. So nobody notes what was before, and nothing is put back: it is what is there when the moment is taken away. From that follows what "before" means in every case:

| Before, or meanwhile | What comes after the moment |
|---|---|
| The lights are off, by hand or by the timetable | They are off again. "On" brings what was on last, not the party |
| Somebody chose an effect | It goes on where it would be without the moment, chosen by hand as before |
| An effect was tuned and not saved | The same with its settings |
| A group takes turns | The same effect of it, and the rest of its turn: under another effect turns stand still, under another brightness they go on |
| The timetable decides | What it says then, and it still decides. If a slot has begun meanwhile, that one with its brightness, also lights off |
| A page sends pictures of code on trial | They are not seen meanwhile; the page goes on sending and hears nothing of it. If it still does, they are back a moment later |
| Another light program plays | The same: covered, and back by itself after some seconds |
| A pattern measures the tree, as in the phone scan | There is no moment: 409 `measuring`. If the pattern begins meanwhile, the moment is over |
| A second moment | It lies over the first one. When it is over, the first one goes on if it has time left, and otherwise what was there before both. So a second ring makes the party longer, and a bell during a film leaves the film dark |
| Somebody chooses an effect, a group, the next one, "back to the timetable" or pictures, or switches the lights off | That is on, at once and for good. Moments with an effect are over, also those of which only time was left. One with a brightness alone goes on: a film stays dark, whatever is chosen. Only "off" and "back to the timetable" end that, too |
| Somebody sets the brightness | It holds now and afterwards. The effect of the moment goes on |
| Somebody switches lights on that were off before the moment | They stay on afterwards, with what was on last. A brightness from Home Assistant is not that, though it always says `ON` with it: it holds, and the lights go off again |
| A choice from before the moment that is still being checked for flashing | It is what comes after the moment |
| A restart, a power cut, or settings that are restored | No moment: nothing of it is in any file |
| An own effect that plays below is gone or changed | What would be on without the moment: something else, or the new version |
| The effect of the moment is gone, or turns out to flash where nothing may | The moment is over |

- What flashes is refused as always while nothing may flash, before anything is seen of it.
- A moment without an effect is one of what is on just now. If the lights are off, that is what was on last.
- A moment without a brightness leaves it as it is; but at night, while the timetable has the lights off, it is as dim as for everybody who switches them on.
- It comes and goes within a second, or within 1.5 where nothing may flash.
- On several trees each has its own moment. They begin in step.
- Strings that are switched off with the tree are switched on for it and off again afterwards. If the program ends during a moment, the lights are left as what it covers says: off, or given back to themselves. For that the players are told what it `covers`.

## How an effect is run

Whoever needs pictures asks a *run* for them: the player, the trial of a new file, the measuring of flashes and the tools. `openRun({ effect, code }, { layout })` in `player/run.js` makes one, on the tree of that layout, and is the only place that asks where the effect came from. What comes with the program is drawn at once (`player/direct.js`); if there is a `code`, somebody wrote it, and it runs behind the fence (`player/fence.js`). The types `Run` and `Play` are described there.

- `frames(from, count, params, { fps, string })` resolves to `count` pictures as bytes and how long one took. The box of the page has the same (`frontend/sandbox/box.js`), and the same code answers in all three places: `effects/engine/inside.js`.
- `play({ string, fps, params, seconds })` is for a player: `at(second)` gives the picture for a moment without waiting. Behind the fence they are made about a second ahead (`player/ahead.js`), ten at a time at most. What is late leaves the last one on, and an older one never follows a newer.
- `tune(params)`: other settings. Pictures with them come from as soon as they can be there; until then the old ones go on. If they do not work, that is an error, and the old ones stay.
- A show is put on when it is ready. Behind the fence that takes a moment (0.2 s on a PC, a second or two on a small computer): the show before goes on meanwhile, and only then begins to fade. If only the tree or the files are other ones, the same show is drawn afresh in its place without a fade, and one that is still fading out goes on doing so.

The fence around a strange effect, one process for each string that plays it and for each trial:

1. A process of its own, `player/fenced/main.js`. With the player itself that makes 140 to 180 MB for each string that plays such an effect. It can be ended whatever the code does, and gets nothing of our surroundings.
2. In it the code has a world of its own (`node:vm`, `player/fenced/world.js`) with nothing but the language: no files, no network, no timers, no way to make programs from text, no `import(...)`. Texts go in and a text comes out; no object or function of Node is ever within its reach, and nothing of the code is ever looked at outside. `player/fenced/bare.js` nails down the two things Node itself uses in there, `Promise` and the places of an error.
3. Node's own permissions for that process: it may read its own folder, and nothing else. It cannot write, start programs or load addons. From Node 25 on that includes the network: with 22 and 24 only the empty world of 2 is between a strange effect and the network. From Node 26 on it even gives the reading back before the code comes.
4. Behind both, what is left of Node in that thread is frozen and has its dangerous parts removed (`harden.js`).
5. Limits: 256 MB of memory; 5 s for an answer (20 s for the first, and in a trial), counted only while this computer works.
6. Out of it come lines of JSON of a limited length. `shared/answers.js` takes only colours in exactly the number that was asked for, plain settings and short texts.

The tests of the fence (`tests/fence.*`) try to get out. If you find another way, add it there first.

- When the process hangs or ends, the last picture stays, the player starts it again after 2 s (then 4, 8 ...) and tells the supervisor (`stuck`). The second time within five minutes the effect is taken off, and something else plays. The player itself never stops for it.

## Several trees

One installation runs any number of trees (ten at most), all in one server process: Govee's answers come to one port of the computer, so every supervisor has to be in the process that listens there. One player serves them all. With one tree there is no trace of this: no file, no request, no word on the page.

- `server/trees/tree.js` is one tree: its strings, layout, show, brightness, timetable and scan. `server/trees/home.js` opens one for each line of `trees.json` and holds what they share: groups, profiles, recipes, own effects, clips, and whether anything may flash. All trees have the same rights; that the files of the first one lie elsewhere is known in `home.js` and `server/trees/tree-list.js` there only.
- Whoever chooses something on a tree uses `server/playback/show-selection.js`. It sees to it that an older choice, which is still being measured, does not come after it, and that what a browser is trying on the tree makes way.
- The first tree has the id `1` and keeps its files in the data folder itself, as an installation with one tree does. The others have a folder each, `trees/ID/`. The number of a removed tree is not used again as long as its folder is there; to bring it back, put its line into `trees.json` again while the program is stopped.
- A request says which tree it is about with `?tree=ID`; without it the first is meant. `POST /api/show` and `/api/lights` with `all` in the address go to all of them. The answer is always the state of the one tree. An unknown id is 404 `unknown tree`.
- In step means the same start on the clock all processes share. Trees that are to play a show together take the start of one that has it on already, or else begin now, all at the same moment. Then nobody takes turns by themselves any more. Slots of the timetable stay each tree's own.
- Lights hang on one tree at most. If the files say otherwise at the start, the later tree loses the string, and the log says so. Whoever saves a string that another tree has must say `move: true` with it. It is taken away there first, and played here when the player there has let go.
- What flashes on any of the trees counts as flashing on all: one answer, on the safe side. Our effects are drawn on one tree after the other (`onTree` in `effects/engine/draw.js`), all in one process and without loading anything twice. Own effects are tried on the layouts of all trees.
- A tree that cannot be opened is left out: `trees` in the state has it with `failed: true`, the page names it, and the log says why. The others go on.
- On the page every tree has a connection of its own (`lookAt`), so no late answer about one is taken for another. While the page is on its way to another tree (`frontend/data/going-over.js`), what is tapped waits for that one: it belongs to the tree the chooser names.
