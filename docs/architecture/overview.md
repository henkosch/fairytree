# Architecture

**State: decided on 24 December 2026; the code is on its way there.** Where things are until then stands in the last columns and at the [end of the page](#what-changes). · [Magyarul](overview.hu.md)

## What runs, and who talks to whom

![Frontend, server, player and the devices around them, with the channels between them](architecture.svg)

| Part | What it answers for | Where | Today |
|---|---|---|---|
| **Frontend** | The page in the browser: screens, 3D tree, editors | `frontend/` | `web/app` |
| **Server** | Decides **what** plays and **when**. It has all settings | `server/` | `server`, `scan` |
| **Player** | Brings it to the lights. Nobody else talks to the strings, and nobody else runs effects written by strangers | `player/` | `player`, `drivers`, and a part of `server` |
| **Effects** | All effects: the time in, colours out. They do not run by themselves; the other three use them | `effects/` | `web/effects`, `web/music` |
| **Shared** | Types, rules, sample trees, mathematics | `shared/` | `web/shared`, `web/trees`, `common` |

## The channels

A **call** waits for the answer. A **message** is sent, and nobody waits.

| # | From → to | Kind | What goes over it | Described in |
|---|---|---|---|---|
| 1 | Frontend → Server | call | HTTP and JSON: `POST` for what somebody does, `GET /api/state` for the whole state every 3 seconds | [Server API](../contracts/http.md), [all requests (OpenAPI)](../api/openapi.json); `npm run api-docs` shows them in Swagger UI |
| 2 | Server ⇢ Frontend | message | The picture on the tree, for the 3D tree, while music or another program plays; and the values of the microphone's meter. An HTTP answer without an end, in pieces | [Pictures on the tree](../contracts/http.md#the-pictures-on-the-tree) |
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
2. The server finds loudness and beats in it and draws the picture. *(`server/inputs`)*
3. The picture goes to the player *(8)*, from there to the strings *(11)*, and to the 3D tree if somebody looks *(2)*.

Once the effects for music are ordinary effects, the server sends only the values of the sound, and the player draws, as with every other effect.

### How a choice gets to the lights

A tap on a card → `POST /api/show` *(1)* → the server decides whether it may play, and keeps it *(5)* → `setShow` *(8)* → the process of each string blends into it *(10)* → lights *(11)*. Home Assistant joins the same way by channel 4.

## Who may use whom

![Frontend and server on top, below them the player, the effects and the shared code; every arrow points down](architecture-dependencies.svg)

1. **The frontend calls the server only**, and only by HTTP. It does not know that there is a player.
2. **The server calls the player only**, and only through `player/index.js`. It does not reach inside, nor to the drivers.
3. **The player calls nobody.** What it has to say it sends as an event *(9)*.
4. **Effects do not know who runs them.** There is no file, no network and no browser in them.
5. **Shared code uses nobody.**
6. **There are no circles.** A test refuses every other import.

## What changes

| Today | Then |
|---|---|
| Shared code, effects and trees refer to each other in a circle | Effects → shared, and nothing back |
| The server reaches into the player in 12 places, and to the drivers in 4 | One entrance: `player/index.js` |
| Watching over the strings and finding them is in the server | In the player |
| Server and player both run effects written by strangers | Only the player does; the server asks it to try one |
| The server asks again and again how the strings are | The player says when something changes |
| The API is described in handwritten text, and its requests are handled by code of our own | [Fastify](https://fastify.dev): each request has a schema, which checks what comes in and makes the OpenAPI description and Swagger UI |

What the program does, the page, the settings and the addresses of the API stay as they are.

**Packages.** Fastify under the API is the one library of the running program that is not ours; an `npm install` brings it. The page has no build step and no framework.

**This may change.** If something new does not fit, the picture is changed, with a reason: [Decisions](decisions.md).

**Left out on purpose for now:** a player on another computer. The border is ready for it: only plain data goes over the API. What it still needs is a network connection with authentication, clocks in step, and a player that goes on by itself when the server is gone.
