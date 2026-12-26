# Installation

[Magyarul](install.hu.md)

The program runs on a computer at home that stays on while the tree should shine. **If you have Home Assistant OS, let it run there:** that is the easiest way. Any PC, Mac or Raspberry Pi will do as well. Phones and other computers open its page. It sends nothing to the internet and needs no account.

You need no lights to start. Without any it plays on a simulated tree, and everything can be tried.

| What you have | Take this way |
|---|---|
| Home Assistant OS | [Home Assistant](#home-assistant): recommended |
| Windows | [Windows](#windows) |
| Raspberry Pi, or another Linux computer | [Raspberry Pi and Linux](#raspberry-pi-and-linux), or [Docker](#docker) if you use it already |
| Mac | [Mac](#mac) |

## Home Assistant

Home Assistant OS can run the program as an app (they used to be called add-ons). If you have it, we recommend this way:

- There is nothing else to install: Node.js and ffmpeg are in the app.
- That computer runs day and night anyway, and the app starts with it.
- The page is in the side bar, also in the Home Assistant app of your phone, and from outside if you can reach your Home Assistant from there.
- Nobody opens it without having signed in to Home Assistant.
- The backups of Home Assistant include your settings.

It needs a computer with a 64-bit processor, such as a Home Assistant Green, a Raspberry Pi 4 or a mini PC. If your Home Assistant runs in Docker, it has no apps: then run the tree [in Docker](#docker) too, and [connect the two](home-assistant.md).

### Installing the app

1. Add the repository:

   [![Add this repository to my Home Assistant](https://my.home-assistant.io/badges/supervisor_add_addon_repository.svg)](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fhenkosch%2Ffairytree%23homeassistant)

   Or by hand: **Settings → Apps → Install app**, in the menu with the three dots **Repositories**, enter `https://github.com/henkosch/fairytree#homeassistant` and press **Add**.
2. Choose **Magic Fairy Tree** in the list and press **Install**. If it is not in the list, reload the page.
3. Switch on **Show in sidebar**, and **Watchdog**, which starts the app again if it ever crashes. Then press **Start**.
4. Open **Magic Fairy Tree** in the side bar. It plays on a simulated tree.
5. Get your lights ready. Govee: in the Govee Home app switch on **LAN Control** for each string. Other lights: the page says what they need. Then, on the page of the tree: **Settings → Set up your lights**. It searches the network, lets each string blink, and asks how they are wound on the tree.
6. If the tree should also be a light in Home Assistant, for dashboards and automations: install and start the app **Mosquitto broker**. In Home Assistant, under **Settings → Devices & services**, MQTT then appears as discovered: press **Add**. Last, on the page of the tree: **Settings → Home Assistant → Connect**. [More about it](home-assistant.md)

Everything the page can do is in the [user guide](guide.md).

### Govee lights that Home Assistant has already

Govee lights send their answers to one fixed port, and only one program on a computer can hear them. If you use the integration *Govee lights local*, Home Assistant is that program. This app then finds no lights, or the page says that another program is using them.

Disable the integration: **Settings → Devices & services → Govee lights local**, the menu with the three dots, **Disable**. Then restart this app. The tree comes back as a light with step 6 above. Its name in Home Assistant is then another one, so automations with the old light have to be changed.

If the tree already runs on another computer, end it there first: only one program can play on a string.

### The page without Home Assistant

If phones and tablets should also open the page without signing in to Home Assistant, switch on **The page also without Home Assistant** on the app's page, under **Configuration**, and restart the app. Then `http://ADDRESS-OF-HOME-ASSISTANT:8765` opens for everybody on your home network. If not everybody on your Wi-Fi should control the tree, set a password on the page of the tree, under **Settings → Password**. In Home Assistant nobody is asked for it.

### Updates, backups and your files

- **Updates** show up under **Settings** in Home Assistant, like all others. The lights stop for some seconds meanwhile. With **Auto update** on the app's page they are installed by themselves.
- **Backups:** the backups of Home Assistant include the app with everything you have set.
- **Your files** are in the app's own folder: under `app_configs` (`addon_configs` in older versions) the one whose name ends in `magic_fairy_tree`. The app *Samba share* shows it on your network. Where these guides speak of the folder `data`, this is the one: effects go into `effects`, drivers into `drivers`.
- **Moving here from another computer:** on the page of the tree there, press **Settings → Save and restore → Save to a file**. End the program there, and restore the file on the same page here. The password of the page, the connection to Home Assistant, the videos of the cards and drivers of your own [do not come along](guide.md#saving-and-restoring-all-settings). If you want everything, stop the program there and the app here, copy everything from the old `data` folder into the app's folder, and start the app.
- **The clock** of the timetable is the time zone you have set in Home Assistant.

### If something does not work

- **No lights are found:** see [Govee](#govee-lights-that-home-assistant-has-already) above. Otherwise add them with their address, under **Add real lights by hand**.
- **The lights stutter:** look at *CPU usage* on the app's page. Every string needs a little of the processor for every picture; with fewer of them (**Settings → Pictures per second** on the page of the tree) it is less. If there is enough of it, look at the Wi-Fi at the tree.
- **The page is still the old one** after an update: it loads itself anew as soon as nobody has touched it for a while. If it does not, close the Home Assistant app on the phone completely and open it again.
- The **Log** on the app's page says what happens with each string. What the lines mean is in the [user guide](guide.md#why-is-a-string-dark).

## Windows

1. **Node.js** runs the program. Download the version marked LTS from [nodejs.org](https://nodejs.org) and install it; every question can stay as it is.
2. **The program:** open the [latest release](https://github.com/henkosch/fairytree/releases/latest) and download *Source code (zip)*. Unpack it into your own user folder (`C:\Users\YOUR-NAME`), not into Downloads: it will run from there. Inside is one more folder, named like `fairytree-1.1.0`. The program's folder is the one where you see `server.js`.
3. **Start it once by hand.** Open the program's folder in the Explorer, click into the address line at the top, type `cmd` and press Enter. In the black window type these two, one after the other:

       npm ci --omit=dev --ignore-scripts
       node server.js

   The first one gets [the packages](#good-to-know) that the program needs from the internet, and takes some seconds. It is needed once.

   Windows asks whether Node.js may use the network. **Allow it on private networks.** Without that no phone can open the page, and the answers of the lights are lost.
4. Open <http://localhost:8765> in the browser. The tree lights up. The page offers to find your lights.
5. **Let it start by itself.** Press Ctrl+C in the black window, then type

       node tools/install.js install

   From now on it starts, without a window, whenever you sign in to Windows, and starts again if it ever crashes. If it should run before anybody signs in, it needs an administrator:
   - Click into the address line of the program's folder and copy the path with Ctrl+C.
   - Type `cmd` into the Start menu, and choose *Run as administrator* for the Command Prompt.
   - That window starts somewhere else, so go to the folder first. Paste your own path between the quotation marks:

         cd /d "C:\Users\YOUR-NAME\fairytree-1.1.0"
         node tools/install.js install

   This also opens Windows' firewall for Node.js, only towards devices in your own network. Use a folder only you can write into, such as your user folder: what runs as administrator should not be changeable by others.

The computer must not go to sleep: *Settings, System, Power, Sleep: Never*.

**The firewall kept it out?** If you once answered the question with No: Windows Security, Firewall, *Allow an app through firewall*, and tick *Private* at Node.js. And your network has to be a *private* one: Settings, Network & internet, your connection, *Private network*.

## Raspberry Pi and Linux

A Raspberry Pi 3 or newer with the 64-bit system. The commands are for Raspberry Pi OS, Debian and Ubuntu.

1. Install Node.js and the rest:

       sudo apt install -y curl
       curl -fsSL https://deb.nodesource.com/setup_26.x | sudo -E bash -
       sudo apt install -y nodejs git ffmpeg

2. Get the program and start it once by hand:

       git clone https://github.com/henkosch/fairytree.git
       cd fairytree
       npm ci --omit=dev --ignore-scripts
       node server.js

   The third line gets [the packages](#good-to-know) that the program needs.

3. Open `http://ADDRESS:8765` on your phone, with the address the program printed (for example <http://192.0.2.20:8765>), or `http://raspberrypi.local:8765`. The tree lights up, and the page offers to find your lights.
4. Let it start by itself. Press Ctrl+C, then

       sudo node tools/install.js install

   That makes a systemd service. It starts with the computer, after the network, and again after a crash; it runs as you, not as root, and ahead of other programs, so the picture does not stutter.

### LEDs wired to the Raspberry Pi

A strip or string of WS2812 (WS2811, SK6812, NeoPixel) or APA102 (SK9822, DotStar) LEDs can hang on the Raspberry Pi itself, without a controller. **Nobody has tried this on a real one yet**, only with a pretended pin. It is for people who have wired LEDs before. If you do not, take a controller with WLED: it costs little, and the search finds it.

1. Wire it with everything switched off. The LEDs get a power supply of their own, strong enough for all of them, with its minus also connected to a GND pin of the Raspberry Pi. The data wire goes to pin 19 (GPIO 10); the clock wire, which only APA102 has, to pin 23 (GPIO 11). LEDs for 5 V usually need a level shifter in between, such as a 74AHCT125, because the Raspberry Pi gives 3.3 V.
2. Switch SPI on: `sudo raspi-config`, *Interface Options*, *SPI*, *Yes*, and restart the Raspberry Pi.
3. On the page: *Set up your lights*, *Add real lights by hand*, *LEDs wired to this Raspberry Pi*. If something is missing, that is where it says what.

Root is not needed. For WS2812 the time of every pulse counts, and two settings may be necessary. Both are from the [guide of rpi_ws281x](https://github.com/jgarff/rpi_ws281x#spi), which lights them the same way:
- **More than 435 LEDs:** add `spidev.bufsiz=32768` to the end of the one line in `/boot/firmware/cmdline.txt`, and restart. Without it the log says that they are too many. That is enough for 3600 LEDs.
- **Wrong or flickering colours:** on a Raspberry Pi 3 add `core_freq=250` to `/boot/firmware/config.txt`, on a Raspberry Pi 4 `core_freq=500` and `core_freq_min=500`, each on a line of its own, and restart.

It works neither in Docker nor as an app of Home Assistant: there the program has neither the pins nor Python.

## Mac

1. Install the LTS version of [Node.js](https://nodejs.org).
2. Download *Source code (zip)* of the [latest release](https://github.com/henkosch/fairytree/releases/latest), unpack it, and move the folder with `server.js` in it to where it can stay, for example into your home folder. (Not into Documents, Desktop or Downloads: a Mac does not let background programs read those.)
3. Open *Terminal*, type `cd ` with a space after it, drag the folder into the window and press Enter. Then these two, one after the other:

       npm ci --omit=dev --ignore-scripts
       node server.js

   The first one gets [the packages](#good-to-know) that the program needs from the internet. It is needed once.

   If the Mac asks whether it may find devices on your local network, allow it: that is how it reaches the lights.
4. Open <http://localhost:8765>. The tree lights up, and the page offers to find your lights.
5. Let it start by itself. Press Ctrl+C, then

       node tools/install.js install

   It starts when you sign in, and again after a crash. With `sudo node tools/install.js install` it starts already with the computer.

If lights are not found: System Settings, Privacy & Security, *Local Network*, and switch on Node (or Terminal). The Mac must not go to sleep: System Settings, Energy.

## Docker

For Linux and Raspberry Pi. Download [compose.yml](../compose.yml) into a folder. On a computer without a screen:

    mkdir magic-fairy-tree && cd magic-fairy-tree
    curl -fsSLO https://raw.githubusercontent.com/henkosch/fairytree/main/compose.yml

**Say where you are:** beside it make a file named `.env` with your time zone in it, for example

    TZ=Europe/Budapest

Otherwise the timetable runs in UTC, so the tree wakes up and goes to sleep hours too early or too late. ([All the names](https://en.wikipedia.org/wiki/List_of_tz_database_time_zones)) Then start it in that folder:

    docker compose up -d

and open `http://ADDRESS:8765`. After changing `.env` give the same command again.

It uses the computer's own network (`network_mode: host`), because the lights are searched by calling to everybody on the network and answer to a fixed port, and neither gets through Docker's.

If you cannot use that network, publish no more than the page (`-p 8765:8765`) and set `TREE_EVERYBODY` to the addresses of your lights, separated by commas: then these are asked instead of everybody. WLED is found and works like this; Twinkly should, too, but nobody has tried it yet. Controllers for DDP and E1.31 get their pictures if you enter their address; without an address E1.31 needs the computer's own network, because it calls to a group. Art-Net also plays, but its answers come to a fixed port (6454, UDP), so the page cannot tell how it is. Govee needs the computer's own network.

**On Windows and Mac run it without Docker.** There Docker lives in a virtual machine with a network of its own, so it would not find the lights, and they could not answer. To only look at the page on the simulated tree, this works everywhere:

    docker run --rm -p 8765:8765 ghcr.io/henkosch/fairytree

## Good to know

**Other ways of the install command**

    node tools/install.js status                  is it running?
    node tools/install.js remove                  does not start by itself any more; your settings stay
    node tools/install.js install --port 8080     if something else uses port 8765
    node tools/install.js install --data FOLDER   settings in another place

If you installed as administrator or with `sudo`, do the others that way too.

**Updating.** Where you used `git clone`: `git pull` in the folder, then the install command once more. If the new version needs other packages, it gets them, and **for that the computer has to be on the internet**; if it is not, the command says so and the tree goes on as before. Without the install command the program gets them itself when it starts the next time with the computer, and until it has them the tree stays dark. If you start the program by hand, call `npm ci --omit=dev --ignore-scripts` after `git pull`; when that is needed, the program says so and does not start before. With a zip: unpack the new one beside the old, copy your old `data` folder into it, and run the install command there, with the internet, for the new folder has no packages yet; it takes the place of the old one, whose folder you can then delete. If you installed with `--port` or `--data`, give them again: the command does not remember them. With Docker: `docker compose pull`, then `docker compose up -d`. Also after installing a new Node.js run the install command again, because its place may have changed.

**The packages** are some fifty small libraries of others (14 MB) around [Fastify](https://fastify.dev), which the server uses to answer the page. The install command gets them by itself if they are missing, damaged or old, and exchanges them only when it has all of them. It is always just the versions this program was tried with (`package-lock.json`), and nothing of them is run while they are installed. In Docker and in the app for Home Assistant they are included. Afterwards the program needs no internet.

**Backups.** On the page, **Settings → Save and restore** puts all your settings into one file, and restores them from it. [What is in it](guide.md#saving-and-restoring-all-settings). A copy of the folder `data` has everything, also the password, clips and drivers of your own.

**Moving to another computer.** The simplest way is that file: save it on the old computer, end the program there, and restore it on the page of the new one. Or take everything along: it is in the folder `data`. End the program, copy the folder into the same place on the other computer, start it there. Into Docker it goes like this, in the folder that holds `data`:

    docker compose down
    docker run --rm --user root -v magic-fairy-tree:/data -v "$PWD/data":/from ghcr.io/henkosch/fairytree \
      sh -c 'cp -r /from/. /data && chown -R node:node /data'
    docker compose up -d

**Several trees** need one installation only, on one computer. The list of trees and *Add a tree* are at the top of *Settings*. From then on you choose at the top of the page which tree it is about, or *All trees*: then what you choose plays on all of them in step. A string can be moved from one tree to another in the same panel. Every string takes a little of the computer's strength, also the simulated ones of a tree that has no lights yet.

**The network ports** matter if you have a firewall with rules of its own. All are UDP but the last:

| Lights | The program sends to | Answers come to |
|---|---|---|
| Govee | 4001, 4003 | 4002 |
| WLED | 5353 (the search), 4048 | a port that changes |
| Twinkly | 5555 (the search), 7777 | a port that changes |
| Art-Net | 6454 | 6454 |
| DDP | 4048 | |
| E1.31 (sACN) | 5568 | |
| WLED, how it is; Twinkly, all but the search and the pictures | 80 (TCP) | |

**ffmpeg** is only needed for measuring the tree with a phone's video, for making clips of your own effects, and for light shows with films or with effects that move to the song. On Windows: `winget install ffmpeg`. On a Mac: `brew install ffmpeg`. In Docker and in the app for Home Assistant it is included.

**The router.** Four things help, all in its settings:
- Give the lights a *fixed address* (DHCP reservation, address reservation). The program finds lights that moved, but this way they never do.
- Give one to the computer too, so the page keeps its address.
- Most light strings only know *2.4 GHz* Wi-Fi. Computer and lights must be in the same network: not one of them in the guest network, and without "client isolation".
- A strong signal at the tree. The picture arrives up to 30 times a second; if it stutters, first look at the Wi-Fi, then connect the computer by cable.

**A password**, a name of your own, a reverse proxy: [security.md](security.md). Never open the page to the internet directly.

## How far this was tried

- **Home Assistant OS** with a real tree: two Govee strings on an ODROID-N2 with Home Assistant 2026.12. The app was installed there from this repository, took over the settings of the one that had run before, and played on. On other computers nobody has installed it yet.
- **Windows** with the same tree.
- **On GitHub's computers with simulated strings:** installing, coming back after a crash, updating from a new folder and removing on Linux, and on Windows as administrator. The same on a Mac (at sign-in and at boot), up to version 1.1.0. On Windows without administrator rights only that the task for signing in is made and removed. The Docker image on a PC, and the one for the Raspberry Pi in an emulation of its processor.

Nobody has restarted a computer yet to see the tree start with it, or tried a real Raspberry Pi. If you do, please [write how it went](https://github.com/henkosch/fairytree/issues/new/choose).
