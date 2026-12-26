# What the server answers

**Which requests there are, what they take and what they are answered** is in [openapi.json](../api/openapi.json), a description of the web API that programs can read, too. `npm run api-docs` shows it in a browser with Swagger UI, where every request can be tried out on a running server. It is made of the schemas in `server/api/schemas`: whoever changes a request changes its schema and calls `npm run api-docs`. The tests compare it with the code (`tests/api-doc.test.js`) and with the answers of a real server (`tests/api-doc.real.js`).

This page has what does not fit into a schema: why it is so, and what happens in which order. The phone scan has [a page of its own](scan.md). Who may ask at all is in [security.md](../security.md).

## How a request is answered

- The server is built with [Fastify](https://fastify.dev/docs/latest/). `server/api/web-server.js` looks first whether whoever asks may ask (`server/api/guard.js`, `server/api/sign-in.js`). Then the request has a route in `server/api/routes/`, a file for each topic. It returns the answer or throws `Refused(status, error, more)` (`server/lib/http.js`).
- **What is in a request is checked by its schema** (`server/api/schema-validation.js`) before the route sees it. What does not fit is 400 with one word: that of the field (`refusal` in the schema), or else the name of the field. Nothing in a body is taken for something else: `"5"` is no number, and `1` is not `true`. What a schema does not know is left out without a word, and a number is only kept in its range where the schema gives none.
- **Four routes look into their body themselves** (`byItself`), because their answer says more than a word: setting up strings and letting one blink name the string and the setting, and a file with settings the part that is wrong. The driver decides about the first, and the second is checked by the same rules wherever it comes from.
- **What is answered is not checked while the program runs.** Fastify would leave out what no schema mentions; `tests/api-doc.real.js` finds it instead.
- **507 `not saved`:** whoever sets something hears if it cannot be kept, for it would be gone after a restart. Then everything is as before, and of a request with several parts, such as `POST /api/lights`, the others are done all the same: whoever switches the lights off gets that. Only a darker brightness and "never flash" hold until the next start all the same, because they are the safe side, and the state says that the brightness is not saved ([data.md](data.md#what-cannot-be-saved)).
- **409 `changed meanwhile`** can be the answer to every request that changes something: all settings were restored from a file while it was under way, so what it changed is gone ([settings-file.md](settings-file.md#restoring)).
- **The answer is the state** wherever something changes, so the page need not ask again. It is always about one tree, also if all of them were meant ([player.md](player.md#several-trees)).
- **Health** says nothing but whether the program is well, and needs no password: it is for Docker. As an app of Home Assistant that is not opened to the home network this is all that anybody on the same computer gets; everything else is 403 there, and comes only by way of Home Assistant.
- **The log** has no addresses and no device ids. They are taken out when a line is written (`shared/node/log.js`), so the console, a log file and the log in Home Assistant hold none either.

## Two people at the same time

Whoever changes something bigger says what they saw when they began, and a change that somebody else made meanwhile is not lost without a word:

- **The timetable:** `was` is the slot as it was when it was opened. If it is another one by now, or gone, the answer is 409 with `now`. If it is already as asked for, all is well: then an answer got lost, and the page asks again. `slots` replaces all of them without looking, so it is only for the first ones.
- **The setup:** `revision` stands for the strings and the layout, for a scan is a change, too. 409 brings the whole setup as it is `now`.
- **Undoing a restore:** `saved` says which settings somebody was shown. If others have been restored since, it would be those that are undone: then the answer is 409, and nothing happens.
- **A measured layout** took somebody ten minutes. It is only replaced for whoever says so with `anew`.
- For everything else the last one wins, and everybody sees it in the state.

## Choosing a show

- The same `id` again is tuning: the effect goes on where it is. While a slider is dragged the page sends one request at a time and always the newest value.
- If nothing may flash, the show is checked before it is put on, which may take some seconds. Whoever chooses something else meanwhile wins.
- `go_on` is for one step back in what was on: the group that takes turns goes on after it. Without it a choice by hand holds until the next slot of the timetable.
- A profile or recipe that is saved while the tree shows just that goes on as what was saved, without a new beginning. One that is removed goes on as its effect with the same settings, and a recipe as `r-new`.
- **For a moment** (`POST /api/moment`) something lies over what is on, and changes nothing of it. What that means in every case is in [player.md](player.md#for-a-moment).
- Clips of the effects that come with the program go to `frontend/clips`, and only if the server was started with `--film` (`npm run clips`).

## The state

The page asks for it every three seconds. What each field means is in the [description](../api/openapi.json) (`State`); some of it has a story:

- `shown_s` says for how long the show has been on, because the clocks of two devices rarely agree; `since` is for people.
- `show` and `brightness` are what is seen, also for a moment; then `moment` says for how much longer, and `by` who decided what lies below. If nothing may flash, what is not checked yet has the settings of its effect, or something else is in its place ([player.md](player.md)).
- `unsaved` is what holds just now but could not be saved, and is tried again: `brightness`, or `show`, which is what is on and its settings. Nobody waits for an answer about these, so the page says it in its line for trouble.
- `drawn` is another word whenever the layout is another one. Only then the page asks for the layout, which is large.
- `page` is another word when the files of the page have changed: an open page loads itself anew then.
- `next_s` is counted down by the page between two answers. It stands still while a light show, or another effect for a moment, covers the group.
- `light_show` is there from the moment somebody wants one, also while its pictures are still being made: `phase` says how far it is, and `at_s` at which second ([light-shows.md](light-shows.md#on-the-tree)).
- `flashes` is missing in a profile or recipe that nobody has measured yet; it is measured by itself, one after the other.
- `tree` and `trees` are there only in a home with several: with one there is no word about others.
- `detail` of a string has its own chapter for people: [Why is a string dark?](../guide.md#why-is-a-string-dark)

## What comes by itself

Some things are worth showing only at the moment they happen. They come over [the event channel](../architecture/overview.md#the-event-channel): the page asks once, and gets them piece by piece, `GET /api/stream?what=pictures,heard,sound,light_show`. Whatever comes by itself in future is another topic here, and no request of its own. The topics:

- **`pictures`:** those of another light program can be drawn by nobody else, and those of a light show are finished already. So the 3D tree gets them from the server, as the players of the tree do (`server/inputs/tree-topics.js`).
- **`heard`:** what the effect on the tree moves to, if it moves to sound and a microphone listens for it: the pieces the players get, too ([music.md](music.md#a-piece-of-sound)), 20 times a second and at once at a beat. The page draws. Each message has the last 0.2 s, more than is new: whoever is slow does not get all of them. An empty list says that nobody listens any more.
- **`sound`:** what the microphone devices say, for [the meters](music.md#the-meter) (`server/inputs/sound-meter.js`), 20 times a second, `bands` being the 16 bytes of the packets, each the strongest since the last message. It is the home's, whatever tree is named. When nobody speaks any more, an empty list says so. The port is opened for it, also if no tree follows a device, and closed when the last page has stopped looking. All rules of the [port](music.md#a-separate-microphone-device) hold, and nothing is kept but which devices were heard.
- **`light_show`:** which light show plays and from when on, or where it stands, and which devices play its music, whenever something of that is new: many times a second while somebody moves through one ([light-shows.md](light-shows.md#what-the-devices-are-told)). It is the home's, too.

Their names and messages are in `shared/event-messages.js`; what a message says to the page, in `frontend/data/event-topics.js`. How they come (`server/lib/event-channel.js`, `frontend/data/event-channel.js`):

- **One answer for each page**, whatever its parts want. A browser has only six connections to a server, for all its tabs together. If a page wants something else, it begins a new answer and leaves the one before when the new one is there.
- **At the beginning** the page hears how things are: the newest picture, or the end if nothing covers the show, for that may have got lost with a connection; and of the devices at least an empty list, so that it can tell a silent microphone from a connection that is missing. The last message of a topic always says how things are, so the page keeps it: a part of the page that wants it later hears it at once, and nobody is asked. Without a connection it is forgotten.
- **It ends after a minute.** Nobody tells the server that a phone has gone out of the Wi-Fi, and through a proxy it would never learn it. So a page that is still there begins the next answer after 40 s, without a gap. It looks at the time whenever something comes, at least every 4 s, and has no timer for that: a browser may let the timers of a page that nobody looks at wait for a minute. A new password ends all of them at once.
- **Who is there:** a page that says who it is, `&who=b2d1` (`sayWho()` of the channel, which also makes up the name), is there for as long as it has a connection, and ten seconds longer (`server/lib/presence.js`). It answers what comes to it with `POST /api/stream/here`, every 4 s or so, and also without a timer. One that has not answered for 30 s is gone, and its connection is ended; one that says `over` is gone at once. The answer says what time it is on the server, for whoever has to keep in step; who only wants to know that (`askTheTime()`) leaves out `who`. Whoever needs to know who is there uses this, and builds no sign of life of their own. Nothing else is asked of a page that does not say who it is.
- **Such a name proves nothing.** It is made up by the page, and whoever may use the page can see and use it. Nothing may be allowed because of it.
- **When:** the pictures only while another program or a light show covers what is on, and what is heard only while the tree follows a microphone; both only if the picture shows the real tree, and somebody can see it: not in another tab, scrolled away or while a tool has the screen (`frontend/shell/tree-pictures.js`, `sound.js`). The sound only while a meter is in sight. Without a page nothing is made and nothing is sent.
- **On a slow way** messages wait until those before are with the network, and of each topic only the newest waits. What piles up behind that, the page notices by the time in the messages: if they are more than 0.7 s later than the quickest for 1.5 s, it begins anew with 15, 8 and at last 4 a second, and after a good minute, counted over the answers, with more again.
- **Through proxies:** the bytes are an `application/octet-stream` without a length. Home Assistant hands the pieces of such an answer on as they come, in its [core](https://github.com/home-assistant/core/blob/dev/homeassistant/components/hassio/ingress.py) and in its [supervisor](https://github.com/home-assistant/supervisor/blob/main/supervisor/api/ingress.py). Its cloud passes the whole connection on. If nothing has come after four seconds, something on the way waits for the end of the answer: then the page asks for `one` after the other, and counts for five seconds each time as one that wants the topic; it asks less often while nothing changes, and every 40 s it sees whether the pieces come by now. Once they have, a slow beginning is taken for a hiccup of the Wi-Fi.
- **Without a connection,** because it is refused, other tabs have them all, or Home Assistant does not let the page in just now (`frontend/data/sign-in-again.js`), the page tries again every second. The same if nothing has come for 12 s: then the connection has died without a word. The last picture stays, and the meters say that they wait, not that nothing arrives.
- **What it costs:** 400 LEDs at 30 pictures a second are 36 kB a second for each page. The work of the server for them is less than 1 ms in every second for three pages, and the lights get their pictures as evenly as without a page. `tests/event-channel.real.js` tries what a home does to connections. `tests/tree-pictures.real.js` measures how much later than the lights the page shows the same: on one PC less than 20 ms.
