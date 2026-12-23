# Changelog

What is new for those who use it. The newest version is on top.

## Unreleased

- A Govee string never shines brightly by itself any more in the middle of the night. When the program ends or is started again, it stays in the colour and brightness of what was on the tree; and as that cannot be done in a power cut or when the computer freezes, it is given such a colour while it plays, too. That is seldom necessary, and then the picture is gone for about a third of a second. After that the Govee app shows a plain colour; choose your scene there again if you want it.
- Off is off: if you, the timetable or Home Assistant switch the lights off, Govee, WLED and Twinkly strings are switched off in their own app, too, and are off after a power cut or a restart of the program, too. Whoever switches one on in its own app meanwhile sees it go off again after some seconds: switch the lights on here. With WLED and Twinkly this was tried on pretended lights only.
- The page speaks German, too: all of it but the effect editor for programmers, which stays in English there, and so do the guides.
- Lights that follow music, heard by the microphone of the phone or computer that has the page open: choose **Party** and then **Lights that follow music**. Ten effects, on the screen and on the real tree; four of them are party effects you know, moved by the music: Equalizer, Bass Drop, Disco Ball and Planes of Light. The sound stays in the browser. Browsers allow it only over https or on the computer itself; the page says what works. Tried with a phone and a real tree by way of Home Assistant Link; tell us how it is with yours. [How it works](docs/guide.md#lights-that-follow-music)
- The tree can follow music without a phone, too: a separate microphone device near the loudspeakers tells it what it hears. As long as it is switched on, the tree moves with everything the device hears, and goes on softly in silence. A Home Assistant Voice PE with our addition to its firmware can do that, or an ESP32 with WLED. It is off until you switch it on under **Settings → Music**, and Home Assistant gets a switch and a list for it. Tried with pretended devices only, and the addition has not run on a real Voice PE yet: [A separate microphone device](docs/music.md).
- An app for Home Assistant OS: installed from its app store, with the page in the side bar and the sign-in of Home Assistant. If you have Home Assistant, this is the way we recommend: [Installation](docs/install.md#home-assistant).
- What a first-time visitor stumbled over: turns marked by hand can only be used when there are enough of them, an address that does not exist is refused, a program with a mistake can neither be checked nor shared, and the last surprise of the effect lab is kept.
- On a small laptop or a tablet the page fits its window, with two cards beside each other.
- More lights, none of them tried on a real one yet: WLED, which the search finds; controllers that take DDP, E1.31 (sACN) or Art-Net, such as Falcon or ESPixelStick; and WS2812 or APA102 LEDs wired to the Raspberry Pi that runs the program. If you have some, please tell us how it went.
- The setup says what to do with each kind of lights, asks for what they need in your language, and lets you change it later under *More settings*, for example the order of the colours.
- The page says it when lights that answer are dark all the same, for example because somebody switched them off in their own app, and when lights never answer, so that nobody can tell.
- Lights that cannot be found by a call to the whole network can be asked at their addresses (`TREE_EVERYBODY`).
- Home Assistant: every tree appears there by itself as a light with its effects, with its groups and its timetable, by way of an MQTT broker. Other programs can use the same topics. It is off until you switch it on under **Settings → Home Assistant**. [How to set it up](docs/home-assistant.md).
- Twinkly lights. If they were measured in 3D in the Twinkly app, the positions of their LEDs can be taken over. Tested against pretended lights only: if you have real ones, please tell us how it went.
- Other light programs that send DDP can play on the tree, LedFx to music for example, or xLights. It is off until you switch it on in the settings. Not tried with the real programs yet: see [Other light programs](docs/programs.md).
- On an iPhone, in the app of Home Assistant, the page fills the screen: no empty strips at the top and at the bottom any more.
- The buttons on the picture say in words what they do. On a phone only pause and full screen stay there, the others are in a menu behind “…”. A hidden picture comes back with a button that says so. In full screen a phone shows the tree again.
- The switch below the picture says it plainly: *On the real tree* or *Only on the screen*.
- On a phone the lights can be switched and dimmed wherever you are on the page, from the bar at the top or below the picture.
- Favourites, groups and taking turns are together above the effects, in a line that says so. A group is changed, and a new one made, right there; the timetable has a way to them.
- How many pictures a second the lights get at most can be chosen in the settings, from 10 to 30. Fewer are less work for a small computer and for the Wi-Fi.
- A new icon: the tree drawn by a single string of lights.
- On a phone the picture of the tree scrolls away everywhere, not only from the list of effects, and a button in the bar pulls it out and puts it back. Only without real lights it stays in the effect lab, the editor and the look of the tree, but takes less room.
- Smoother fronts: in Blades of Light, Discs of Light, Comet Impact, Peppermint Wave and High Tide single lights trembled where a wave had just reached them; and in Flames in the Wind the whole fire ducked a little when a gust ended.
- The password of the page can be set, changed and removed in its settings.
- A page that stays open for days, as in the app of Home Assistant, loads itself anew after an update.
- A search among the effects, by name and story, also without accents and with a slip.
- A group made with the **+** above the effects is shown right away, empty and ready to be filled; the cards used to stay with the group chosen before.
- In a window about 870 pixels wide, and on most phones held sideways, the magnifier of the search stays in the row of the filters, also in Hungarian, and no longer drops into a row of its own.
- On a phone, a video that is being recorded is stopped with one tap: the stop button stands on the picture, not behind the three dots.
- If the program's settings are damaged, nothing that flashes is played any more until you allow it again: what you had chosen cannot be read then.
- A power cut just when the timetable begins a dim entry no longer leaves the tree at full brightness for the night.
- If a setting cannot be saved, for example because the disk is full, the page says so and everything stays as it was. Until now some settings seemed to be saved and were gone after a restart.
- A driver of your own that waits for ever for its lights no longer leaves the string dark for good: it is started again, and the log says what it was waiting for.
- Two people can change the timetable at the same time: if somebody else has changed or deleted an entry that you have open, the page says so, keeps what you entered and offers to save it as a new entry. Until now one of the two changes was lost without a word.
- After a power cut in the middle of saving, strings and their measured positions fit together also on file systems that store the names of files later than their contents.
- The log holds no addresses and no ids of your lights any more, wherever you copy it from: also not in Home Assistant, in Docker or in a log file. Until now that was only so on the page `api/log`.
- Who uses the page with the keyboard always sees where they are: also on the title of what was just opened, and on a phone no longer behind the bar when going back with Shift+Tab.
- As an app of Home Assistant the program no longer answers other apps on the same computer: they learn that it is running, and nothing else.
- `tools/password.js` no longer undoes a setting that is saved in the same moment on the page.
- Changing the order of the strings, or saving the setup twice in a row, no longer lets two players send to the same lights for a moment.
- An answer without an end from the address of Twinkly lights no longer fills the memory.
- The effect editor: when a program with files beside it has a mistake, nothing of these files is run any more just to find the line.
- A new video of an effect of your own takes the place of the old one only when it is whole, also if the disk is full.
- With several trees, the setup refuses a string that would write to the same part of a controller as a string of another tree, and says on which tree that one is.
- With several trees, the narrow bar of a phone says which tree you control (or *All trees*) while the cards are scrolled.
- Our effects can be read when you open them in the effect editor: the effect comes first, only what it needs is there, and with nothing but the helpers you have, too. Candles is a third as long. Programs you saved before stay as they are.
- Two new helpers for your own effects: `keep` works something out only once, and `wireOf` says how far along the wire each light is.
- Candles and Candles 3D were written anew and look as before, with other candles at other places. Some of their settings are gone, among them how far the flames sway and how long one takes to go out; versions you saved go on without these. In Candles the light of a flame falls on its neighbours along the wire; in Candles 3D on those around it in the tree.

## 1.0.0 (22 December 2026)

The first version for everybody.

- More than seventy effects, with their stories in English and Hungarian.
- The page: the tree in 3D is always in view, and plays the same as the real one. The [online demo](https://henkosch.github.io/magic-fairy-tree/) is the same page without a server.
- Colours and tempo of every effect can be changed and saved as a profile. Links carry them to friends.
- Favourites, groups that take turns, a timetable, brightness, and a switch that keeps everything that flashes away.
- Sample trees: see an effect on eleven ready ones, or on as many of your own as you like, each with a name. They go along in a link, and a real tree can be made of one.
- Every real tree has its own look: which fir it is, how high and how wide, the same on every screen at home.
- Several trees in one home: each with its own lights, show and timetable, or all in step.
- An effect lab: effects of your own from layers of light, without code.
- An effect editor: write an effect in the browser and see it on the tree while you type, with a tutorial, examples and a check. And a guide for the AI that writes one for you.
- Films of what plays, made in the browser.
- Setting up on the page: it searches the network for the lights, lets them blink, and asks how they are wound.
- Measuring a tree with the videos of a phone, so the effects know where each light really is.
- Any number of strings with any number of lights. Govee strings over the home network, tried with the H80C4, and an interface for drivers of other lights.
- It finds its lights again after power cuts and Wi-Fi drops. An install command lets it start by itself on Windows, Linux and Mac, and there is a Docker image; the [installation guide](docs/install.md) says what was tried.
- An effect somebody wrote as a file is locked in: it can draw, and is kept from your files and other programs, and from your network, there best with Node 25 or newer.
- An optional password.
