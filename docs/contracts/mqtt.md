# MQTT

What the program says to an MQTT broker and what it hears from it, for Home Assistant and for any other program. The guide is [home-assistant.md](../home-assistant.md). The code: `server/home-assistant/` says what, `server/mqtt/` how.

It speaks MQTT 3.1.1, over TCP or TLS, and is off until somebody switches it on. With `--no-players` it never connects: then another computer plays the lights, and that one is meant to.

`HOME` is the program's own name at the broker, eight digits and letters made by chance: the page shows it under **Settings → Home Assistant → Other programs**. `TREE` is the id of a tree, `1` for the first one.

## What is said

All of it is retained, so whoever comes later knows it at once.

| Topic | Content |
|---|---|
| `magic-fairy-tree/HOME/status` | `online`, or `offline`: it is also the last will |
| `magic-fairy-tree/HOME/TREE/state` | the state of the tree, below. Said again whenever something in it is another one, and after every order |
| `magic-fairy-tree/HOME/TREE/picture` | a picture of the effect that is on, `image/jpeg`, 360 x 480: the still of its clip; one of a tree with plain lights if there is no clip, if a tree is measured, or if music or another program covers the effect; a dark tree if the lights are off. Said again only when it is another picture, and after a new description. It is about 5 to 40 kB |
| `homeassistant/device/magic-fairy-tree-HOME-TREE/config` | the description for Home Assistant, below. Other programs find the names of all effects and groups in it |

```js
{
  state: 'ON',            // or 'OFF'
  brightness: 40,         // in percent, 5 to 100
  effect: 'Candles',      // the name of what is on, in the language chosen on the page; null if the lights are off
  show: 'candles',        // its id, the same in every language and after another name
  playing: 'Candles',     // what is really seen, in words: an effect, the one for music, or that the lights are off; null while the tree is measured
  by: 'timetable',        // who decided that: 'timetable', 'group' (one of a group that somebody has take turns), 'hand', 'music' (it covers the
                          // effect), 'program' (another light program does, or a page on which somebody tries an effect), 'moment' (it was only
                          // asked for some seconds; not if that is only another brightness); null with `playing`
  by_text: 'By the timetable',     // the same in words
  group: 'Good night',    // the group whose effects take turns, or the word for none ('No group')
  timetable: 'ON',        // or 'OFF'; null if the tree has none
  music: 'ON',            // or 'OFF': whether it follows a microphone device when that hears music
  music_effect: 'Marble Run',      // the name of the effect for it
  lights: 'ON',           // every string answers; 'OFF' if one does not; null as long as nobody knows
}
```

After a new description the state comes a second later: Home Assistant would read it with the old names otherwise. Changes on the page are said within about a second, those of the effect and the brightness at once.

If a tree is removed, or the connection is switched off, an empty message takes back what was retained. There is no other empty one.

## What is heard

| Topic | Content |
|---|---|
| `magic-fairy-tree/HOME/TREE/set` | `ON`, `OFF`, or an object with any of `{ state, brightness, effect, flash }`, like the one above. `effect` is a name or an id. An effect switches the lights on; `ON` alone brings back what was on. `brightness` is kept within 5 to 100. `flash`: a whole number of seconds from 1 to 3600; the rest of the order holds only for so long, and then everything is as before ([what that means](player.md#for-a-moment)). `"flash": 0` ends that now, and nothing else in the order counts. `OFF` is for good, also with `flash`. The rest is ignored |
| `magic-fairy-tree/HOME/TREE/group/set` | the name or the id of a group. It switches the lights on, if they are off, gently at night like every switch; but not within two seconds after `OFF`, for a scene sends both at once, and they come in any order. The word for none, or nothing at all: they do not take turns any more, and lights that are off stay so |
| `magic-fairy-tree/HOME/TREE/next/set` | anything: the next one of the group that takes turns |
| `magic-fairy-tree/HOME/TREE/timetable/set` | `ON` or `OFF` |
| `magic-fairy-tree/HOME/TREE/follow/set` | anything: back to the timetable |
| `magic-fairy-tree/HOME/TREE/music/set` | `ON` or `OFF` |
| `magic-fairy-tree/HOME/TREE/music_effect/set` | the name or the id of an effect that follows music |
| `homeassistant/status` | `online`: Home Assistant has started, and two seconds later everything is said again |

- **Do not retain an order.** One that the broker had kept is ignored, or it would be carried out again after every power cut.
- An order goes the same way as a choice on the page (`server/play-on.js`, `server/choosing.js`): for the timetable it is chosen by hand, and what flashes is refused while nothing may flash. One thing is different: a group that is chosen on the page while the lights are off waits until somebody switches them on.
- Orders are done one after the other, so several can be sent at once. If more than a hundred are waiting, the oldest are left out.
- What cannot be done is answered with the state as it is, and with a line in the log; for the same thing again and again there is only one line.
- If names and ids are the same, names count more. If two effects or groups have the same name, the second is called `Snow 2`; so ids are safer in a script.

For example, with the tools of Mosquitto:

    mosquitto_sub -h 192.0.2.10 -u fairytree -P PASSWORD -v -t 'magic-fairy-tree/#'
    mosquitto_pub -h 192.0.2.10 -u fairytree -P PASSWORD -t magic-fairy-tree/0a1b2c3d/1/set -m '{"effect":"candles","brightness":40}'
    mosquitto_pub -h 192.0.2.10 -u fairytree -P PASSWORD -t magic-fairy-tree/0a1b2c3d/1/set -m '{"effect":"disco","brightness":100,"flash":60}'

## The description for Home Assistant

[Device discovery](https://www.home-assistant.io/integrations/mqtt/#device-discovery-payload): one message for each tree (`server/home-assistant/device.js`). It works with Home Assistant 2024.11 and newer. The parts: `light` (JSON schema, with `brightness_scale` 100), `playing` (sensor, with the attributes `chosen_by`, which is `by_text`, `by` and `show`), `picture` (image), `group` (select), `next` and `follow` (buttons), `timetable` and `music` (switches), `music_effect` (select), `lights` (binary sensor, diagnostic). All but the picture read the same state, each its own piece of it.

- `flash: short` and `flash: long` of the action `light.turn_on` are 5 and 20 seconds (`flash_time_short`, `flash_time_long`). Effect, brightness and `flash` come in one message.
- What identifies a part (`unique_id`) never changes, so a tree or a part can be renamed there and here.
- As an app of Home Assistant 2026.2 or newer the device has a `configuration_url`, `homeassistant://app/ID`: the page of the tree there (`server/home-assistant/supervisor.js`).
- They are available while `status` says `online`; the two about the timetable only if `timetable` is not null. Lights that do not answer make nothing unavailable: what is chosen meanwhile is played when they are back.
- Nothing in the state changes by itself while the same goes on: no countdown, no clock. Home Assistant writes down every change of `playing` and its attributes.
- The prefix is `homeassistant`, as it is unless somebody has changed it.

## The connection

- A clean session, quality of service 0 in both directions, and a keep-alive of 60 seconds. If you publish with a higher quality, the broker hands it on with 0.
- The client's id is `fairytreeHOME`. Two programs with a copy of the same data folder would throw each other out again and again; the page says so.
- Pauses between two tries: 1, 2, 4 seconds and so on, up to two minutes. They begin anew after a connection that held for ten seconds. The log gets a line only when the reason is another one.
- The user needs the right to read `magic-fairy-tree/HOME/#` and `homeassistant/status`, and to write `magic-fairy-tree/HOME/#` and `homeassistant/device/+/config`.
- Other authorities than the usual ones: `mqtt-ca.pem` in the data folder.

The settings are asked for and changed with [`/api/mqtt`](http.md), and kept in [`mqtt.json`](data.md).

Tried with a pretended broker (`tests/help/strict-broker.js`), which throws out whoever breaks a rule of the specification, and a pretended Home Assistant (`tests/help/strict-home-assistant.js`), written after its source code. How far it was tried with a real one is in the [guide](../home-assistant.md).
