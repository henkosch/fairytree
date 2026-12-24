# Architecture

**State: decided on 24 December 2026.** The folders are as they are described here, and nothing goes in a circle any more. The one door of the player, its events, Fastify, and the smaller folders that the picture names inside the parts are still to come: [what still comes](#what-still-comes). · [Magyarul](overview.hu.md)

## What runs, and who talks to whom

![Frontend, server, player and the devices around them, with the channels between them](architecture.svg)

| Part | What it answers for | Where |
|---|---|---|
| **Frontend** | The page in the browser: screens, 3D tree, editors | `frontend/` |
| **Server** | Decides **what** plays and **when**. It has all settings | `server/` |
| **Player** | Brings it to the lights. Nobody else talks to the strings, and nobody else runs effects written by strangers | `player/` |
| **Effects** | All effects: the time in, colours out. They do not run by themselves; the other three use them | `effects/` |
| **Shared** | Types, rules, sample trees, mathematics | `shared/` |

## The channels

A **call** waits for the answer. A **message** is sent, and nobody waits.

| # | From → to | Kind | What goes over it | Described in |
|---|---|---|---|---|
| 1 | Frontend → Server | call | HTTP and JSON: `POST` for what somebody does, `GET /api/state` for the whole state every 3 seconds | [Server API](../contracts/http.md), [all requests (OpenAPI)](../api/openapi.json); `npm run api-docs` shows them in Swagger UI |
| 2 | Server ⇢ Frontend | message | The picture on the tree, for the 3D tree, while music or another program plays; and the values of the microphone's meter. An HTTP answer without an end, in pieces | [What comes by itself](../contracts/http.md#what-comes-by-itself) |
| 3 | Frontend ⇢ Server | message | Pictures of an effect that is tried in the editor, and what the phone's microphone hears | [Live pictures](../contracts/code.md) |
| 4 | Home Assistant ⇄ Server | message | MQTT: orders in, state out | [MQTT topics](../contracts/mqtt.md) |
| 5 | Server ⇄ Data folder | call | JSON files and own effects | [Files](../contracts/data.md) |
| 6 | Microphone device ⇢ Server | message | UDP 11988: how strong 16 bands of pitches are, 50 times a second. Never sound | [Microphone](../contracts/music.md#a-separate-microphone-device) |
| 7 | LedFx, xLights ⇢ Server | message | DDP, UDP 4048: finished pictures | [Other light programs](../contracts/player.md#pictures-of-other-light-programs) |
| 8 | Server → Player | call | Which effect, since when, how bright; strings, search | **[Player API](player-api.md)** |
| 9 | Player ⇢ Server | message | Events: a string is gone, has a new address, an effect has failed | **[Player API](player-api.md#events)** |
| 10 | Supervisor ⇄ processes of the strings | message | Messages between processes. One process for each string, so one fault does not stop the others | [Inside the player](../contracts/player.md) |
| 11 | Player ⇢ Strings of lights | message | The pictures, in the maker's language. "Are you there?" is the only call | [Drivers](../contracts/driver.md) |

### How the tree moves to music

1. The Voice PE says 50 times a second how strong each band is. *(6)*
2. The server finds loudness and beats in it and draws the picture. *(`server/music-mode.js`)*
3. The picture goes to the player *(8)*, from there to the strings *(11)*, and to the 3D tree if somebody looks *(2)*.

Once the effects for music are ordinary effects, the server sends only the values of the sound, and the player draws, as with every other effect.

### How a choice gets to the lights

A tap on a card → `POST /api/show` *(1)* → the server decides whether it may play, and keeps it *(5)* → `setShow` *(8)* → the process of each string blends into it *(10)* → lights *(11)*. Home Assistant joins the same way by channel 4.

## Who may use whom

![Frontend and server on top, below them the player, the effects and the shared code; every arrow points down](architecture-dependencies.svg)

1. **The frontend calls the server only**, and only by HTTP. It does not know that there is a player.
2. **The server calls the player only**, and only through `player/index.js`. It does not reach inside, nor to the drivers. *(Not yet: [what still crosses](#what-still-crosses-the-border-of-the-player).)*
3. **The player calls nobody.** What it has to say it sends as an event *(9)*.
4. **Effects do not know who runs them.** There is no file, no network and no browser in them.
5. **Shared code uses nobody.**
6. **There are no circles.** A test refuses every other import. The rules for each folder: [How it is built](../architecture.md#who-may-use-whom).

## What still comes

| Today | Then |
|---|---|
| The server takes from inside the player what stands [below](#what-still-crosses-the-border-of-the-player) | One entrance: `player/index.js` |
| Watching over the strings and finding them is in the server: `server/keeper.js`, `player-process.js`, `string-lights.js`, `light-watch.js`, `lights-around.js` | In the player |
| Server and player both run effects written by strangers | Only the player does; the server asks it to try one |
| The server asks again and again how the strings are | The player says when something changes |
| The requests of the API are handled by code of our own, and their schemas only describe them | [Fastify](https://fastify.dev): the schema of a request also checks what comes in |

### What still crosses the border of the player

`tests/architecture.test.js` holds the server to this list. It may get shorter, but not longer. Besides, `server/player-process.js` starts `player/player.js`, a process for each string.

| Of the player | Who uses it | What for | Then |
|---|---|---|---|
| `player/effects.js` | `server/api.js`, `server/home-assistant/link.js`, `server/home-assistant/orders.js`, `server/home.js`, `server/main.js`, `server/own-shows.js`, `server/play-on.js`, `server/settings-check.js`, `server/settings-restore.js`, `server/tree.js` | Which shows there are, and the effects loaded again when a file changes | a catalogue of its own, from `effects` |
| `player/run.js` | `server/flash-check.js`, `server/lookout.js` | The pictures of an effect, to see whether it flashes | `checkFlashing` |
| `player/own-files.js` | `server/own-effects.js`, `server/own-versions.js`, `server/settings-backup.js`, `server/settings-check.js` | What the file of an own effect may be called, and reading it | `shared` |
| `player/trial.js` | `server/own-effects.js` | Trying an own effect | `tryEffect` |
| `player/drivers/index.js` | `server/entries.js`, `server/home.js`, `server/keeper.js`, `server/overlaps.js`, `server/points.js`, `server/settings-restore.js`, `server/setup.js`, `server/string-lights.js` | Which kinds of lights there are, searching them, and whether two entries mean the same string | `listDrivers`, `searchLights`, `checkString`; what watches over the strings moves into the player |

What the program does, the page, the settings and the addresses of the API stay as they are.

**Packages.** Fastify under the API is the one library of the running program that is not ours; an `npm install` brings it. The page has no build step and no framework.

**This may change.** If something new does not fit, the picture is changed, with a reason: [Decisions](decisions.md).

**Left out on purpose for now:** a player on another computer. The border is ready for it: only plain data goes over the API. What it still needs is a network connection with authentication, clocks in step, and a player that goes on by itself when the server is gone.
