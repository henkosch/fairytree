<div align="center">

<img src="docs/pictures/banner.webp" alt="Magic Fairy Tree: three Christmas trees side by side, one in coloured sheets of light, one in candlelight, one in northern lights" width="100%">

**[fairytree.app](https://fairytree.app/)** · **[Try it in your browser](https://fairytree.app/play/)** · [Install](#installation) · [User guide](docs/guide.md) · [Make an effect](docs/effects.md) · [Magyarul](README.hu.md)

[![Tests](https://github.com/henkosch/fairytree/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/henkosch/fairytree/actions/workflows/test.yml)
[![Installation on Linux and Windows](https://github.com/henkosch/fairytree/actions/workflows/install.yml/badge.svg?branch=main)](https://github.com/henkosch/fairytree/actions/workflows/install.yml)
[![Docker image](https://github.com/henkosch/fairytree/actions/workflows/docker.yml/badge.svg?branch=main)](https://github.com/henkosch/fairytree/actions/workflows/docker.yml)
[![Newest version](https://img.shields.io/github/v/release/henkosch/fairytree?label=version)](https://github.com/henkosch/fairytree/releases/latest)
[![MIT licence](https://img.shields.io/github/license/henkosch/fairytree)](LICENSE)

</div>

# Bring your Christmas tree to life

This tree tells stories, for somebody is living in it. Elves peek out between the branches, blink, and scurry off. A fairy spirals up to the star, and gold dust falls behind her. Puffs of smoke drift up, candles bow in a draught, and a little steam train climbs round and round to the top. Look again later, and something quite different is going on.

All it takes is a string of lights that may be on your tree already: Govee, WLED, Twinkly or another whose lights can be set one by one. The rest of the magic is yours. In the **effect lab** you stack layers of light until there is a tree that nobody else has, and in the **effect editor** you write whatever you can dream up, with sparks, waves and smoke of your own. You see it at once on a tree in 3D, and then on the real one.

<p align="center">
<img src="docs/pictures/real.webp" alt="A real Christmas tree four times side by side: northern lights, blades of light, sheets of colour and a whirl of sparks go through its branches" width="100%">
<em>A real tree with two strings of lights, filmed with a phone.</em>
</p>

- **Over eighty effects** to begin with, from quiet candles to a thunderstorm. Every one can be recoloured.
- **Your phone is the remote control**, with a tree in 3D that shows what the real one is playing.
- **It lives in your home**, in Home Assistant or on any small computer. Free, open source, no account, no cloud.
- **For Govee, WLED, Twinkly and other strings** whose lights can be set one by one. [All of them](#supported-lights)

**No lights yet? [Look at all the effects on a tree in 3D](https://fairytree.app/play/)**, without installing anything.

## What it does

![The page: the tree in 3D on the left, the effects as cards on the right](docs/pictures/page.jpg)

### Your own effects

![The effect lab on a phone: ready effects to begin with, and one of them taken apart into its layers](docs/pictures/guide-lab.jpg)

- **Effect lab.** New effects without programming: fifteen building blocks such as bands, rings, snowfall and sparkles, stacked in layers.
- **Effect editor.** For those who would rather write JavaScript, in the browser. The result shows on the 3D tree while you type; examples and a tutorial help you start.
- **Effects by AI.** The project has a [guide written for AI assistants](AGENTS.md), so that a new effect can come from a single request.

### Effects to begin with

<p>
<img src="docs/pictures/trees.webp" alt="Four trees side by side: a puff of smoke drifts up, candles bow in a draught, elves blink among the branches, and a tide rises" width="100%">
</p>

- **More than eighty built-in effects**: fire, thunderstorm, northern lights, fireworks, blades of light, comet impacts and many more. Filter them by mood: calm, party, night.
- **Your own colours and tempo.** Every effect can be tuned, and your version saved under a new name.
- **Effects that move to music.** Ten effects move to what the microphone of your phone or computer hears, and to a made-up rhythm while none listens. The microphone needs an https address, for example that of Home Assistant Link (formerly Home Assistant Cloud), or a browser on the computer itself. The sound stays in the browser. With a [separate microphone device](docs/music.md) near the loudspeakers it goes without a phone.

### Control

- **From any phone.** It is a web page: in the side bar of Home Assistant, or in any browser. The 3D tree always shows what the real tree is playing.
- **Favourite groups.** Sort effects into groups, and let the effects of a group take turns.
- **Timetable.** A different group or effect for each part of the day and day of the week, with its own brightness: calm lights in the morning, favourites in the evening, a dim glow at night, dark in the small hours.
- **Brightness and off**, with soft fades.
- **Home Assistant.** The whole program can run there as an app. The tree is also a light there, with all its effects, for your dashboards and automations.
- **Several trees.** One installation runs more than one tree, each with its own effect and timetable, or the same effect on all of them in step.
- **Flash filter.** Effects that flash fast are marked, and one switch turns them off for everybody. This matters to people with photosensitive epilepsy.

### Measuring the tree

The program works out from phone videos where every light is on the tree. It takes three or four videos from different sides, about ten minutes in all. The calculation runs at your home, without AI. You can also use the program without measuring: it then works with an estimated layout.

### Reliability and privacy

- It reconnects to the lights by itself after a power cut or a Wi-Fi failure.
- The settings survive a power cut.
- Everything runs at your home. No account, no cloud, and nothing is sent to the internet.
- In Home Assistant the page opens only for people who have signed in there. On a computer of your own it can have a password.

Can it do this, too? **[Everything it can do](docs/features.md)**, and what it cannot. How it is done, with pictures: **[User guide](docs/guide.md)**.

## Installation

### In Home Assistant (recommended)

If Home Assistant OS runs at your home, this is the easiest way. That computer is on day and night anyway, there is nothing else to install, and you open the tree in the Home Assistant app of your phone, also when you are out, if you can reach your Home Assistant from there.

[![Add this repository to my Home Assistant](https://my.home-assistant.io/badges/supervisor_add_addon_repository.svg)](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fhenkosch%2Ffairytree%23homeassistant)

1. Press the button above. Or add the repository by hand: in Home Assistant **Settings → Apps → Install app**, the menu with the three dots, **Repositories**, and there `https://github.com/henkosch/fairytree#homeassistant`. (Apps used to be called add-ons.)
2. Choose **Magic Fairy Tree** in the list, and install it. Switch on **Show in sidebar** and **Watchdog**, then start it.
3. Open it in the side bar. It starts on a simulated tree. On this page (not in the side bar of Home Assistant) choose **Settings → Set up your lights**: it searches the network for your strings and guides you through the rest.

**Does Home Assistant already control your Govee lights?** Then [one more step](docs/install.md#govee-lights-that-home-assistant-has-already) is needed, or they will not be found.

### On a computer of your own

Without Home Assistant any computer will do that stays on while the tree is lit: Windows, Linux, Raspberry Pi or Mac, with [Node.js](https://nodejs.org) 22.15 or newer.

    git clone https://github.com/henkosch/fairytree.git
    cd fairytree
    npm ci --omit=dev --ignore-scripts
    node server.js

If Windows asks whether Node.js may use the network, allow it on private networks. Then open <http://localhost:8765>.

Every way step by step, also Docker, and how it starts by itself: **[Installation](docs/install.md)**.

## Supported lights

| Lights | Status |
|---|---|
| Govee H80C4 | Tried: two strings, 400 LEDs in all, from Home Assistant and from Windows |
| Other Govee strings with LAN Control | Depends on the model, and we have tried none. Some can light up only in part: the H70C5 (30 m) its first 44 lights, [others found](docs/drivers.md#govee-strings-of-more-than-255-leds) |
| WLED | Not tried on a real one yet. Found by the search |
| Controllers that take DDP, E1.31 (sACN) or Art-Net, such as Falcon or ESPixelStick | Not tried on a real one yet |
| WS2812 and APA102 LEDs wired to the Raspberry Pi that runs the program | Not tried on a real one yet. Not in Home Assistant or Docker |
| Twinkly | Not tried on a real one yet. Found by the search |

“Not tried yet” means: written from the specification, and tested against a pretended controller on one computer. If you have such lights, you would be the first; [tell us how it went](https://github.com/henkosch/fairytree/issues/new/choose).

A new kind of lights takes a single file; there is a [template and a guide](docs/drivers.md).

Real lights were driven so far from Home Assistant OS and from Windows. On Linux, Mac and in Docker the installation was checked with simulated strings.

## How it fits together

<a href="docs/architecture/architecture.svg?raw=true"><img src="docs/architecture/architecture.svg" alt="The parts, from top to bottom: the page in the browser of a phone or computer talks to the server, the server to the player, and the player to the light strings. Home Assistant, a microphone device and other light programs join at the server." width="100%"></a>

**The page** on your phone or computer shows the tree and lets you choose. **The server**, on the computer at your home, decides what plays and when, and keeps all settings. **The player** draws the pictures and sends them to the light strings. Home Assistant, a microphone device for music and other light programs such as LedFx join from outside: they all talk to the server, and none of them to the lights directly.

On a phone, tap the picture to see it large. In detail: **[Architecture](docs/architecture/overview.md)**.

## Documentation

| | |
|---|---|
| [What the program can do](docs/features.md) | The complete list, and what it cannot do |
| [User guide](docs/guide.md) | How to use the page, with pictures |
| [Installation](docs/install.md) | Home Assistant, Windows, Linux, Raspberry Pi, Mac, Docker |
| [Measuring the tree](docs/scanning.md) | How to film, and what the messages mean |
| [A separate microphone device](docs/music.md) | Following music without a phone: Home Assistant Voice PE, ESP32 with WLED |
| [Light shows](docs/light-shows.md) | Shows written to one song, with the music on many devices |
| [Other light programs](docs/programs.md) | LedFx (music) and xLights on your tree |
| [Your own effects](docs/effects.md) | Recolouring, effect lab, effect editor, AI |
| [The tree as a light in Home Assistant](docs/home-assistant.md) | Connecting it, example automations, MQTT |
| [Security](docs/security.md) | Password, access from outside |
| [Writing a driver](docs/drivers.md) | Support for another kind of lights |
| [Roadmap](https://github.com/users/henkosch/projects/3/views/2) | What comes next, on GitHub |
| [Architecture](docs/architecture.md) | How the code is organised |
| [Web API](docs/api/openapi.json) | Every request the page makes, for scripts of your own; `npm run api-docs` shows it with Swagger UI |

## Contributing

This project is made by [Henko](https://github.com/henkosch) and an AI buddy, Claude: the ideas and the tree are human, much of the typing is not. Bug reports, new effects, drivers and translations are welcome: [Contributing](CONTRIBUTING.md). And [show us your tree](https://github.com/henkosch/fairytree/discussions/categories/show-and-tell)! What changed in each version is in the [changelog](CHANGELOG.md).

## Licence

[MIT](LICENSE). This project is not affiliated with Govee, Twinkly or WLED. Art-Net™ Designed by and Copyright Artistic Licence.

It uses [three.js](https://threejs.org) and [CodeMirror](https://codemirror.net) (both MIT), the typefaces [Inter](https://rsms.me/inter/) and [Fraunces](https://github.com/undercasetype/Fraunces) (SIL Open Font License), and the [coordinates](https://github.com/standupmaths/xmastree2021) of Matt Parker's Christmas tree of 2021 (MIT). The licence texts are next to the files.
