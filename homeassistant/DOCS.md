# Magic Fairy Tree

## The first start

1. Start the app and switch on **Show in sidebar**. The page opens in Home Assistant and plays on a simulated tree.
2. Get your lights ready. Govee: in the Govee Home app switch on *LAN Control* for each string. Other lights: the page says what they need.
3. On the page: **Settings**, **Set up your lights**. It searches the network, lets every string blink, and asks how they are wound on the tree.

The page is described in the [user guide](https://github.com/henkosch/magic-fairy-tree/blob/main/docs/guide.md) ([magyarul](https://github.com/henkosch/magic-fairy-tree/blob/main/docs/guide.hu.md)).

**Only one program can play on a string.** If the tree already runs on another computer, end it there first.

## The tree as a light in Home Assistant

On the page open **Settings**, **Home Assistant**, choose the language of the names, and press **Connect**. If the app *Mosquitto broker* is running, that is all: the tree appears as a light with all its effects, for dashboards and automations. [What you find there, and examples](https://github.com/henkosch/magic-fairy-tree/blob/main/docs/home-assistant.md)

## Govee lights that Home Assistant has, too

Govee lights send their answers to one fixed port, and only one program on a computer can hear them. If you use the integration *Govee lights local*, Home Assistant is that program: this app then finds no lights, and the page says "port taken". Disable the integration (Settings, Devices & services, Govee lights local, the three dots, Disable), then restart this app.

## Who can open the page

Everybody who has signed in to Home Assistant, also from outside if you can reach your Home Assistant from there.

If you want it on phones and tablets without Home Assistant, too, switch on **The page also without Home Assistant** under *Configuration* and restart the app. Then `http://ADDRESS-OF-HOME-ASSISTANT:8765` opens for everybody on your home network. In the settings of the page you can put a password on it; whoever comes through Home Assistant is not asked for it.

## Your files

Settings, effects and drivers of your own are in the app's folder under `app_configs` (`addon_configs` before Home Assistant renamed its add-ons), which *Samba share* and the file editors of Home Assistant show. Effects go into `effects`, drivers into `drivers`. The backups of Home Assistant include all of it.

To move a tree here from another computer: stop the program there and this app here, copy everything from the old `data` folder into the app's folder, and start the app.

## If something does not work

- **No lights are found.** See Govee above. Otherwise search by address: the page offers it below the list.
- **The lights stutter.** Look at *CPU* on the app's page. Every string needs a little of the processor thirty times a second.
- The *Log* here and the state of every string in the settings of the page say what is wrong. [Report a problem](https://github.com/henkosch/magic-fairy-tree/issues)
