# Magic Fairy Tree

## The first start

1. Switch on **Show in sidebar** and **Watchdog**, and start the app. The page opens in Home Assistant and plays on a simulated tree.
2. Get your lights ready. Govee: in the Govee Home app switch on *LAN Control* for each string. Other lights: the page says what they need.
3. On the page of the tree (not in the side bar of Home Assistant): **Settings**, **Set up your lights**. It searches the network, lets every string blink, and asks how they are wound on the tree.

The page is described in the [user guide](https://github.com/henkosch/magic-fairy-tree/blob/main/docs/guide.md) ([magyarul](https://github.com/henkosch/magic-fairy-tree/blob/main/docs/guide.hu.md)). This page [magyarul](https://github.com/henkosch/magic-fairy-tree/blob/main/docs/install.hu.md#home-assistant).

**Only one program can play on a string.** If the tree already runs on another computer, end it there first.

## The tree as a light in Home Assistant

Install and start the app *Mosquitto broker*, and add MQTT, which then appears as discovered under *Settings, Devices & services* of Home Assistant. Then, on the page of the tree, open **Settings**, **Home Assistant**, choose the language of the names, and press **Connect**: the tree appears as a light with all its effects, for dashboards and automations. [What you find there, and examples](https://github.com/henkosch/magic-fairy-tree/blob/main/docs/home-assistant.md)

## Govee lights that Home Assistant has, too

Govee lights send their answers to one fixed port, and only one program on a computer can hear them. If you use the integration *Govee lights local*, Home Assistant is that program: this app then finds no lights, or the page says that another program is using them (in the log: `port taken`). Disable the integration (Settings, Devices & services, Govee lights local, the three dots, Disable), then restart this app.

## Who can open the page

Everybody who has signed in to Home Assistant, also from outside if you can reach your Home Assistant from there.

If you want it on phones and tablets without Home Assistant, too, switch on **The page also without Home Assistant** under *Configuration* and restart the app. Then `http://ADDRESS-OF-HOME-ASSISTANT:8765` opens for everybody on your home network. If not everybody on your Wi-Fi should control the tree, set a password on the page of the tree: **Settings**, **Password**. In Home Assistant nobody is asked for it.

## Your files

Settings, effects and drivers of your own are in the app's folder under `app_configs` (`addon_configs` before Home Assistant renamed its add-ons), which *Samba share* and the file editors of Home Assistant show. Effects go into `effects`, drivers into `drivers`. The backups of Home Assistant include all of it.

To move a tree here from another computer: on the page of the tree there, press **Settings**, **Save and restore**, **Save to a file**, end the program there, and restore the file on the same page here. The password of the page, the connection to Home Assistant, videos and drivers of your own do not come along. If you want everything, stop the program there and this app here, copy everything from the old `data` folder into the app's folder, and start the app.

## If something does not work

- **No lights are found.** See Govee above. Otherwise add them with their address, under **Add real lights by hand**.
- **The lights stutter.** Look at *CPU usage* on the app's page. Every string needs a little of the processor for every picture. Choose fewer of them on the page of the tree: **Settings**, **Pictures per second**.
- **The page is still the old one after an update:** it loads itself anew as soon as nobody has touched it for a while. If it does not, close the Home Assistant app on the phone completely and open it again.
- The *Log* here and the state of every string in the settings of the page say what is wrong. [Report a problem](https://github.com/henkosch/magic-fairy-tree/issues)
