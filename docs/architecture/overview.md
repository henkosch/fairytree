# Architecture

**State: decided on 24 December 2026.** The folders are as they are described here, nothing goes in a circle any more, and the player has one door and sends events. Fastify answers the web API. The server and the player have a folder for each topic now, and files have the names that are usual for what they do; the tables in [`server/`](../../server/README.md) and [`player/`](../../player/README.md) say what is where. · [Magyarul](overview.hu.md)

## What runs, and who talks to whom

![Frontend, server, player and the devices around them, with the channels between them](architecture.svg)

| Part | What it answers for | Where |
|---|---|---|
| **Frontend** | The page in the browser: screens, 3D tree, editors | `frontend/` |
| **Server** | Decides **what** plays and **when**. It has all settings | `server/` |
| **Player** | Brings it to the lights. Nobody else talks to the strings. Effects written by strangers run here in a sandbox, and in the page in its closed box; the server runs none | `player/` |
| **Effects** | All effects: the time in, colours out. They do not run by themselves; the other three use them | `effects/` |
| **Shared** | Types, rules, sample trees, mathematics | `shared/` |

## The channels

A **call** waits for the answer. A **message** is sent, and nobody waits.

| # | From → to | Kind | What goes over it | Described in |
|---|---|---|---|---|
| 1 | Frontend → Server | call | HTTP and JSON: `POST` for what somebody does, `GET /api/state` for the whole state every 3 seconds | [Server API](../contracts/http.md), [all requests (OpenAPI)](../api/openapi.json); `npm run api-docs` shows them in Swagger UI |
| 2 | Server ⇢ Frontend | message | **[The event channel](#the-event-channel):** whatever comes to the page by itself | [What comes by itself](../contracts/http.md#what-comes-by-itself) |
| 3 | Frontend ⇢ Server | message | Pictures of an effect that is tried in the editor; and what the phone's microphone hears: values, never sound | [Live pictures](../contracts/code.md) |
| 4 | Home Assistant ⇄ Server | message | MQTT: orders in, state out | [MQTT topics](../contracts/mqtt.md) |
| 5 | Server ⇄ Data folder | call | JSON files and own effects | [Files](../contracts/data.md) |
| 6 | Microphone device ⇢ Server | message | UDP 11988: how strong 16 bands of pitches are, 50 times a second. Never sound | [Microphone](../contracts/music.md#a-separate-microphone-device) |
| 7 | LedFx, xLights ⇢ Server | message | DDP, UDP 4048: finished pictures | [Other light programs](../contracts/player.md#pictures-of-other-light-programs) |
| 8 | Server → Player | call | Which effect, since when, how bright; what a microphone hears; strings, search | **[Player API](player-api.md)** |
| 9 | Player ⇢ Server | message | Events: a string is gone, has a new address, an effect has failed, or would flash | **[Player API](player-api.md#events)** |
| 10 | Supervisor ⇄ processes of the strings | message | Messages between processes. One process for each string, so one fault does not stop the others | [Inside the player](../contracts/player.md) |
| 11 | Player ⇢ Strings of lights | message | The pictures, in the maker's language. "Are you there?" is the only call | [Drivers](../contracts/driver.md) |

### The event channel

Whatever the server tells the pages by itself goes over this one channel *(2)*. A page names the topics it wants, and gets of each how things are, and then what is new.

| Topic | What comes | Who needs it |
|---|---|---|
| `pictures` | the pictures on the tree that no page can draw itself: those of another light program or of a light show | the 3D tree |
| `heard` | what the effect on the tree moves to | the 3D tree |
| `sound` | how strong the sound is at each microphone device | the meters |
| `light_show` | which light show plays, from when on, or where it stands while somebody moves through it; and which devices play its music | the player of light shows, and the line on their pictures |

- **The rule:** whatever comes by itself is another topic here. There is no second way for events. What somebody does on the page is a plain request *(1)*.
- **It knows nothing of what it carries.** The channel connects again, notices a connection that has silently died, and sends less on a slow way. What a message says is known only to whoever writes the topic and whoever reads it.
- **It knows who is there.** A page can say on it who it is, and the server then knows whether that page is still there: a gap of ten seconds is none, a goodbye counts at once, and one that has died without a word is noticed after half a minute. Nobody builds a sign of life of their own. *(`server/lib/presence.js`)*
- **How it is carried can be replaced.** Today it is an HTTP answer without an end, in pieces; [why](decisions.md#26-december-2026-one-event-channel-and-it-stays-http-streaming). Another way would change the two files named `event-channel.js`, and in `server/api` the two routes, their description and how a connection is signed in. No topic and no screen would notice.
- **Not on it yet:** the state of the tree. The page still asks for it every 3 seconds *(1)*. It is meant to become a topic later. Two panels ask again and again, too, while they are open: Home Assistant and the 3D scan.

### How the tree moves to music

Some effects move to sound. They are effects like all others, and get the sound of the moment besides the time.

1. The Voice PE says 50 times a second how strong each band is *(6)*; or a phone hears the music, and says how loud it is and when there is a beat *(3)*.
2. The server finds loudness and beats in what the Voice PE says, and decides whom the tree follows. *(`server/inputs/tree-sound.js`)*
3. These values go to the player *(8)*, which draws and sends the picture *(11)*; and to the 3D tree if somebody looks *(2)*, which draws by itself, too.

If no microphone listens there is nothing to send: every string and every page works out the same made-up rhythm from the time.

### How a choice gets to the lights

A tap on a card → `POST /api/show` *(1)* → the server decides whether it may play, and keeps it *(5)* → `setShow` *(8)* → the process of each string blends into it *(10)* → lights *(11)*. Home Assistant joins the same way by channel 4.

## Who may use whom

![Frontend and server on top, below them the player, the effects and the shared code; every arrow points down](architecture-dependencies.svg)

1. **The frontend calls the server only**, and only by HTTP. It does not know that there is a player.
2. **The server calls the player only**, and only through `player/index.js`. It does not reach inside, nor to the drivers.
3. **The player calls nobody.** What it has to say it sends as an event *(9)*.
4. **Effects do not know who runs them.** There is no file, no network and no browser in them.
5. **Shared code uses nobody.**
6. **There are no circles.** A test refuses every other import. The rules for each folder: [How it is built](../architecture.md#who-may-use-whom).

## What comes from others

[Fastify](https://fastify.dev) answers the web API, and the schema of a request also checks what comes in, with [Ajv](https://ajv.js.org). They are the only libraries of the running program that are not ours, and `npm ci` brings them. Only the server uses them. The page has no build step and no framework.

**This may change.** If something new does not fit, the picture is changed, with a reason: [Decisions](decisions.md).

**Left out on purpose for now:** a player on another computer. The border is ready for it: only copies of plain data go through [the door](player-api.md). Today `player/index.js` runs in the server's process, and with it the watch over the strings, the drivers it asks and the checks of our own effects; each string and each strange effect has a process of its own. What it still needs is a network connection with authentication, clocks in step, and a player that goes on by itself when the server is gone.
