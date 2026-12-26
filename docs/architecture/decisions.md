# Decisions about the architecture

The [picture](overview.md) shows how things are meant to be now. It may change: when something new does not fit, it is better to change the picture than to work around it. But a change has a reason, and it stands here: what was decided, why, and what else was thought of. Picture, documents, the test of the imports and the code change together. The newest stands on top.

## 26 December 2026: one event channel, and it stays HTTP streaming

**Why:** with light shows a fourth topic came to what the server tells the pages by itself, and more will follow. It is one part now, [the event channel](overview.md#the-event-channel), with a border: how messages travel is in `server/lib/event-channel.js` and `frontend/data/event-channel.js`, and what they say in the topics. Whatever comes by itself is another topic there, and there is no second way.

**It stays an HTTP answer without an end, in pieces,** for it does what is needed without a package, also through Home Assistant; and where a proxy keeps the pieces back, the page asks for one message after the other. `tests/event-channel.real.js` cuts it, silences it and starts the server again, and says for how long a page hears nothing then.

**Also thought of:**

- **Server-sent events (SSE):** the browser would connect again by itself. But it does not notice a connection that has died without a word, so that watch would still be ours. And they are texts: the pictures would have to be written as such, a third larger.
- **WebSocket:** the right thing once something has to flow steadily from the page to the server, too. Today those are single requests. It needs a package or a protocol of our own on the server, and the watch for dead connections all the same.

**If that changes,** the way is replaced behind the border, and no screen notices.

**Not done yet:** the state of the tree is still asked for every 3 seconds. It is meant to become a topic.

## 24 December 2026: folders for the topics, and usual names

**Why:** `server/` had some sixty files side by side and `player/` twenty-five, many of them with a name that only meant something to whoever had given it. Nobody new could find the way.

- **The folders of the picture are there now:** `api`, `playback`, `inputs`, `home-assistant`, `storage` and `scan` in the server, `supervisor`, `string` and `drivers` in the player. What the picture leaves out has a folder, too: `trees` (the home, its trees and their strings), `shows` (the catalogue, and what somebody made), `backup` and `lib` in the server, `drawing` in the player.
- **Between these folders nothing goes in a circle, either:** they are in [the table](../architecture.md#inside-a-part). That is why `backup` stands beside `storage`: it needs nearly everything, and nearly everything needs `storage`.
- **A name says what a file does,** with the word that is usual for it: `jitter-buffer`, `serial-queue`, `scheduler`. What runs strangers' code is called a sandbox everywhere.
- **Names in data files, in the web API, at the broker and in settings stayed as they were.**

## 24 December 2026: what came of Fastify

**What it is used for:** the routes, the checks of what comes in, the limits of size, and one place for everything that goes wrong. The [contract](../contracts/http.md#how-a-request-is-answered) says how.

- **Ajv is named in `package.json`, too.** Fastify brings it anyway. Its own setting takes `"5"` for a number everywhere; ours only in an address, where everything is a text.
- **The schemas do not make the answers.** Fastify can write them by the schema, somewhat faster. But a field that nobody has described would be gone without a word, in the page and in no test.
- **No plugins.** `@fastify/static` for the files and `@fastify/swagger` for the description would do what some hundred lines of ours do, with more packages. Our own code for files knows which ones the page is made of, and that each has just one address; the description is written so that people can read it.
- **A wrong type is refused now**, where some requests used to make the best of it: `{"on": 1}` once switched the lights on. The page never sent such a thing.

**Price:** 48 packages, 14 MB, and a start that takes about a third of a second longer on a PC.

## 24 December 2026: what building the door of the player changed in its API

**Why:** the names and tables were agreed before anybody had built it. Where the code said otherwise, the [document](player-api.md) followed.

- **Pictures** come through one command, but in two ways, for they are two things: those to be seen at once, and those that come ahead of their time, counted from a `start`.
- **`openTree` is a command** and says only where the LEDs are. A check for flashing needs the tree before anything is played on it, and a server without players (`--no-players`) never plays. What hangs on it comes with `setStrings`.
- **`setStrings` tells all trees at once.** Lights go from one tree to another, and two strings may be in each other's way: only whoever sees all of them knows which string has to wait for which. Before, the server worked that out and waited in between.
- **`findOverlaps` stands beside `checkString`**: whether strings are in each other's way is asked about a whole list, for the setup and a file with settings ask about strings that nobody plays, and those of other trees must not be opened for it.
- **`openPlayer` is told the folder of own drivers.** At first both read it from the environment, which goes around the door.
- **`blink` gets the string** and not its number: the setup lets lights blink that hang nowhere yet.
- **`availableDrivers` stands by itself**, for on a small Raspberry Pi that answer takes seconds, and only the setup needs it.
- **`checkFlashing` gets the tree** and not its layout, so it ends when the tree is closed.
- **`stringFound`** instead of `addressChanged`: an id that a string says for the first time is kept, too. It says what the string was like before, for meanwhile somebody may have changed the order.
- **`flashes` is new,** with `mayFlash` in the show: whoever draws looks ahead, too. Otherwise the server would draw effects of strangers.
- **Only copies go through,** and of what JSON cannot hold nothing. Both sides are in one process today, so without that a shared object would work, and nobody would notice until the network comes.

**Also thought of:** the names and settings of the effects as an answer of the player. The server takes them from `effects/` itself (`server/shows/catalogue.js`), and of own effects it keeps what the trial has said. To watch the strings in a process of its own: later, if the player moves to another computer.

## 24 December 2026: the folders are the parts

**Why:** the root was full of topics, documents and pieces of the program side by side, and nobody could see where the page, the server or the effects are. Now the folders at the top are the parts of the picture.
**In particular:**

- The page keeps its address, so links, bookmarks and Home Assistant go on. Its files lie in the browser as on the disk, `frontend/`, `effects/` and `shared/` side by side; that is what makes a build step unnecessary. Everything else in the program's folder is given out to nobody.
- In `effects/` one sees the effects first. What they are made with, and what finds, checks and plays them, is one folder there, `effects/engine/`. Only the list of the effects and the helpers they are written with stand beside them, for whoever adds an effect needs these two.
- `server.js` stays at the top, though it does nothing but start `server/main.js`: it is named in the guides and in the services of those who have installed it.
- The scan is a part of the server, for only the server uses it. The drivers are a part of the player.

**Also thought of:** `src/` around it all. It would be one step more on every way, and say nothing.

## 24 December 2026: Fastify under the API

**Why:** requests, their checks and their description were three things written by hand. With a schema for each request they are one, many people know the library, and Swagger UI comes with it.
**Price:** the program needs an `npm install`, and some dozens of packages come along.
**Also thought of:** staying without packages, with a checker of our own; a framework for the page (React): not now, for it would mean writing the page anew.

## 24 December 2026: server and player are two parts

**Why:** what plays, and how it gets to the lights, are two different things, and the player may run on another computer one day. The server calls the player through one door, and the player only sends events.
**Also thought of:** one folder `backend` for both. It would only say that neither runs in the browser.

## 24 December 2026: strangers' effects run in the player only

**Why:** code that nobody has to trust is locked up in one place. Before, the server ran it, too, to see whether it flashes. Own drivers are run by the player only as well; the part of it that asks the lights is still in the server's process.

## 24 December 2026: effects that move to music are effects like all others

**Why:** they were a mode of the tree with a list, requests, a switch and pictures of their own. They had no clip, no group, nobody could tune them or look into them, and all of that would have had to be built a second time. Now an effect only says `sound: true` and gets the sound of the moment.
**In particular:**

- Values go to the players and pages, not pictures. What is said is small and the same for a string and a screen, and there is one way to draw.
- While no microphone listens there is a made-up rhythm, a function of the time. So such an effect can be filmed, measured, tried and played like every other, and strings are in step without a word between them.
- Where nothing may flash, each string draws the whole tree when a microphone listens, for only the whole tree says whether something flashes. That costs twice the work with two strings, and only there.

**Also thought of:** the server goes on drawing and sends finished pictures. Then own effects could never have moved to sound, for the server runs none.
