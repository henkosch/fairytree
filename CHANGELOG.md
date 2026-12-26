# Changelog

What is new for those who use it. The newest version is on top.

## Unreleased

- **Light shows to a song.** A show says which effect is seen from which moment of the music on. The tree plays it picture by picture, always the same, and any number of phones, tablets and computers play the song together. The page shows every show as one picture, with a button to play and pause, and a line that you can move to any place in it: the tree shows every place as you pass it, also in a show that is not playing. The arrows back and forward count a light show as one step, and a group whose effects take turns waits until it is over. For wireless loudspeakers, which are late, each device has a delay and a volume of its own; you can set them by hand, or have the page measure them with beeps. A show is a small text file, simple enough for an AI to write. A scene can also show a film of your own, wrapped round the tree. So far this was tried with made-up lights only. [How it is done](docs/light-shows.md)

## 1.1.0 (25 December 2026)

- Govee strings of more than 255 lights can be added, with their whole number of lights. Two neighbours share a colour there, and measuring them with a phone works, too. Nobody has tried it on a real one yet, and of some models only a part lights up: [what is known](docs/drivers.md#govee-strings-of-more-than-255-leds).

## 1.0.0 (25 December 2026)

Magic Fairy Tree brings the strings of a real Christmas tree to life, those of Govee, WLED, Twinkly and others: with elves, fairies, smoke and candles in over eighty effects, and with an effect lab and an editor for your own. It runs at your home, in Home Assistant or on a computer of your own, and you control it from the browser of your phone. This is the first version. [Try it without lights](https://fairytree.app/play/) · [Installation](docs/install.md) · [Everything it can do](docs/features.md)

**Watching and choosing**

- 86 effects with a video and a story each: calm ones, some for parties, dim ones for the night. You can change their colours and tempo, and save your version.
- A tree in 3D on the page shows what the real one is playing. You can look at an effect there first, also on other trees, and share it as a link or a video.
- Favourites and groups whose effects take turns, and a timetable for the day and the week, with a brightness for each part of it.

**Music**

- 10 effects move to music. They follow what the microphone of your phone or computer hears, and a made-up rhythm while none listens. They are effects like all others: with favourites, groups and the timetable, in your own colours, in Home Assistant, and as code to look into and change.
- For the microphone the page has to be open over https, or in a browser on the computer that runs the program.
- A separate microphone device can listen instead, and light programs such as LedFx and xLights can play on the tree. The tree in 3D shows that, too.
- Small bars show live what the microphone hears, so you see whether it works.

**Effects of your own**

- Without programming: 15 building blocks, put together in layers.
- With programming: an editor for JavaScript with a tutorial, examples and a check, and a guide for an AI that writes one for you.

**Your lights and trees**

- The page finds your lights on the network and asks how they are wound. The videos of a phone then measure where each one hangs; this needs ffmpeg, which the app for Home Assistant and the Docker image have already.
- Several strings on a tree, and several trees in a home, each with its own show or all in step.

**Home Assistant**

- The program runs there as an app, with its page in the side bar. Each tree can also be a light with all its effects, for dashboards and automations: you see what plays, with a picture, and change between your groups of favourites.
- An effect for a moment, when the door bell rings for example, and then the tree goes back to exactly what it showed before.

**Safety and running it**

- Effects that flash fast are marked, and one switch keeps all flashing off the tree. It is a help, not a medical guarantee.
- All your settings can be saved to one file and restored, also on another computer.
- No account, no cloud, and nothing is sent to the internet. The page can have a password.
- Off is off: Govee, WLED and Twinkly strings are then switched off in their own app, too, also after a power cut. And a Govee string left alone at night glows faintly, not at its brightest. For that it gets a plain colour of its own; choose your scene in the Govee app again if you want it back. [More](docs/guide.md#when-the-lights-are-off-and-when-the-program-does-not-run)
- It finds the lights again after a power cut, and can start with the computer on Windows, Linux and Mac. The page speaks English, German and Hungarian.

**What was tried**

- **On a real tree:** two Govee H80C4 strings with 400 lights, from Home Assistant OS and from Windows; the tree as a light in one real Home Assistant; the music with a phone, by way of Home Assistant Link, and with one Home Assistant Voice PE.
- **With simulated lights and devices only:** other Govee strings, WLED, Twinkly, controllers for DDP, E1.31 and Art-Net, LEDs wired to a Raspberry Pi, an ESP32 with WLED as the microphone, LedFx and xLights; and the installation on Linux, Mac and in Docker. If you have one of these, please [tell us how it went](https://github.com/henkosch/fairytree/issues/new/choose).
