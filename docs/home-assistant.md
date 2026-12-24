# Home Assistant

[Magyarul](home-assistant.hu.md)

This page is about the tree as a light in Home Assistant. How the whole program runs there is in [Installation](install.md#home-assistant); it works just as well with the program on another computer.

Your tree can appear in Home Assistant by itself, as a light with all its effects. You can switch it there, and use it in automations. The two talk through MQTT, which nearly every Home Assistant has or can get in a few minutes.

**How far this was tried:** with one real Home Assistant (2026.12) and its Mosquitto broker: the light, its effects, the groups and the buttons. The picture, *Now playing*, an effect for a moment, the card, the blueprint, the example automations below, a broker with encryption and older versions only in tests, against a pretended one. If something is different with yours, please [tell us](https://github.com/henkosch/magic-fairy-tree/issues/new/choose).

You need Home Assistant 2024.11 or newer.

## A card for the dashboard

Once the tree is in Home Assistant ([Setting it up](#setting-it-up)), it can have a place of its own on a dashboard: a picture of what plays, the brightness, your favourite effects, the groups, and the way back to the timetable.

**The short way:** open **Settings → Devices & services → MQTT**, then your tree. **Add to… → Add to a dashboard** puts all its parts there at once (Home Assistant 2026.11 or newer).

**The nicer way,** on a dashboard with sections:

1. Press the pencil at the top right, then **Create section → Manual section**.
2. Press the pencil of the new section, choose **Edit in YAML** in the menu of the dialog, and put this in place of what is there:

```yaml
type: grid
cards:
  - type: picture-entity
    entity: image.christmas_tree_picture
    show_name: false
    show_state: false
    fit_mode: cover
    tap_action: {action: more-info}
    grid_options: {columns: 4, rows: 4}
  - type: tile
    entity: light.christmas_tree
    state_content: [state, effect]
    features:
      - type: light-brightness
      - type: light-effect
        effects: [Candles, Snowfall, Ice Disco]
    grid_options: {columns: 8, rows: 3}
  - type: tile
    entity: sensor.christmas_tree_now_playing
    state_content: [state, chosen_by]
    grid_options: {columns: 8, rows: 1}
  - type: tile
    entity: select.christmas_tree_favourite_group
    features: [{type: select-options}]
    grid_options: {columns: 12}
  - type: tile
    entity: button.christmas_tree_next_effect
    tap_action:
      action: perform-action
      perform_action: button.press
      target: {entity_id: button.christmas_tree_next_effect}
    grid_options: {columns: 6}
  - type: tile
    entity: button.christmas_tree_back_to_the_timetable
    tap_action:
      action: perform-action
      perform_action: button.press
      target: {entity_id: button.christmas_tree_back_to_the_timetable}
    visibility:
      - {condition: state, entity: button.christmas_tree_back_to_the_timetable, state_not: unavailable}
    grid_options: {columns: 6}
```

3. Put your own names in. You find them on the page of the device: tap a part, then the gear, and there is the **Entity ID**. It depends on the name of the tree and on the language, and never changes afterwards, so it may still come from an older name of the part.
4. In `effects`, list those you want at hand, written as in the list of the light. Without this line all of them are offered.

The choice of an effect on the tile (`light-effect`) needs Home Assistant 2026.9. With an older one leave out its two lines; a tap on the tile shows all effects. The last button is only there if the tree has a timetable.

## Setting it up

**If the program runs as an [app of Home Assistant](install.md#home-assistant)**, do step 1 only; you need neither a user nor an address. Then press **Connect** on the page, under **Settings → Home Assistant**: the program is told by Home Assistant where the broker is. If you already use the app Mosquitto broker with the MQTT integration, even step 1 is done. If your broker runs somewhere else, open **Another broker** there and fill in the fields as in steps 2 and 3.

**1. The broker.** This is a small program that passes messages on. If your Home Assistant already has the MQTT integration, go on with step 2.

- In Home Assistant open **Settings → Apps** (in older versions **Add-ons**), install **Mosquitto broker**, and start it.
- Under **Settings → Devices & services**, MQTT now appears as discovered. Add it.

**2. A user for the tree.** Under **Settings → People → Users** add a user, for example `fairytree`, with a password of its own. It needs no administrator rights. If you do not see the users, switch on the advanced mode in your profile. The names `homeassistant` and `addons` are taken by the broker.

Do not use your own user: the program has to keep the password as it is, so whoever can open its data folder can read it.

**3. On the page of the tree** open **Settings → Home Assistant** and fill in:

| Field | What belongs there |
|---|---|
| Address of the broker | The address of Home Assistant, such as `homeassistant.local` or `192.0.2.10`. If the name is not found, use the IP address |
| User name, password | Those of the new user |
| More settings: port | 1883, or 8883 if the connection is encrypted |
| More settings: names in Home Assistant | The language in which effects and groups are listed there |

**Connect.** A few seconds later the page says *Connected*, and the tree is in Home Assistant under **Settings → Devices & services → MQTT**. If not, the page says why.

## What you find there

Every tree is a device with these parts:

| Part | What it does |
|---|---|
| The light, called like the tree | On and off, brightness, and the effects: those of the program and your own |
| Now playing | What the tree shows just now: the effect, or *Off*. Its attributes say who decided that, for a card (`chosen_by`: *By the timetable*, *From the group*, *Chosen by hand*, *Another program*, *For a moment*) and for automations (`by`: `timetable`, `group`, `hand`, `program`, `moment`, the same in every language) |
| Picture | A picture of the effect that is on, the same as on its card on the page; a dark tree while the lights are off. For what has no video, such as an effect of your own that you have not filmed, it is a tree with plain lights |
| Favourite group | Which favourite group takes turns, or *No group*. A group also switches the lights on |
| Next effect | The next one of that group. If none takes turns, nothing happens |
| Timetable | Switches the timetable on and off. Grey as long as the tree has none |
| Back to the timetable | After something was chosen by hand |
| Connection to the lights | Whether all strings answer. A string without power does not make the tree disappear: what you choose meanwhile shows when it is back |

- **It is the same as choosing on the page.** For the timetable it counts as chosen by hand: it stays until the next entry starts. What you change on the page shows in Home Assistant, and the other way round.
- **A scene** with the light off and a group leaves the tree dark, whichever of the two arrives first. But if the light is off already, Home Assistant sends only the group, and that switches it on. So leave the group out of a scene in which the tree is off.
- **For a moment, and then back:** an effect or a brightness can also be asked for only for some seconds. See the [door bell](#example-automations) below.
- **Effects that flash** are missing from the list as long as flashing effects are switched off, and cannot be started by an automation either.
- **Two effects of the same name:** the second gets a number, *Snowfall 2*. The effects of the program keep their names.
- **The brightness** is never below 5%, as on the page.
- **Renamed and removed** trees, groups and effects are so in Home Assistant after a few seconds. Automations that use an old name have to be changed; Home Assistant does not do that by itself.
- **The parts can be renamed** in Home Assistant, too. If one of them gets a better name in a new version of the program, its entity ID stays the one you have, and your automations go on working.
- **To the page of the tree** leads the button **Visit** on the page of the device, if the program runs as an app of Home Assistant (2026.2 or newer). This was only tried against a pretended Home Assistant.

## Example automations

In Home Assistant open **Settings → Automations & scenes → Create automation → Create new automation**, choose **Edit in YAML** in the menu at the top right, and paste one of these. The names of your own tree may differ: you find them on the page of the device, by tapping a part and then the gear.

**At dusk on, with the night group:**

```yaml
alias: The tree at dusk
triggers:
  - trigger: sun
    event: sunset
actions:
  - action: light.turn_on
    target:
      entity_id: light.christmas_tree
    data:
      brightness_pct: 40
  - action: select.select_option
    target:
      entity_id: select.christmas_tree_favourite_group
    data:
      option: Good night
```

**At midnight off:**

```yaml
alias: The tree at midnight
triggers:
  - trigger: time
    at: "00:00:00"
actions:
  - action: light.turn_off
    target:
      entity_id: light.christmas_tree
```

**While the music player plays, an effect that moves to music, and then back to the timetable** (it follows a [separate microphone device](music.md), if there is one):

```yaml
alias: The tree and the music
triggers:
  - trigger: state
    entity_id: media_player.living_room
    to: playing
    id: "on"
  - trigger: state
    entity_id: media_player.living_room
    from: playing
    for: "00:01:00"
    id: "off"
actions:
  - if: "{{ trigger.id == 'on' }}"
    then:
      - action: light.turn_on
        target:
          entity_id: light.christmas_tree
        data:
          effect: Swinging Planes
    else:
      - action: button.press
        target:
          entity_id: button.christmas_tree_back_to_the_timetable
```

**When the door bell rings, a party for 20 seconds, and then back to what was on:**

```yaml
alias: The tree and the door bell
triggers:
  - trigger: state
    entity_id: binary_sensor.door_bell
    to: "on"
actions:
  - action: light.turn_on
    target:
      entity_id: light.christmas_tree
    data:
      effect: Ice Disco
      brightness_pct: 100
      flash: long
```

`flash: long` is for 20 seconds, `flash: short` for 5. Then everything is as it was: the effect with its colours, also if they were not saved, the brightness, the group that takes turns, the timetable, or lights that are off. If somebody rings again, it lasts longer; if somebody chooses another effect meanwhile, that one stays. If the timetable has something new by then, it goes on with that. The page shows until when it lasts, with a button that ends it.

**Without writing anything:** the same is there as a blueprint. Under **Settings → Automations & scenes → Blueprints** press **Import blueprint**, and give this address: `https://github.com/henkosch/magic-fairy-tree/blob/main/packaging/homeassistant/blueprints/automation/moment.yaml`. Then only choose what is to start it, the tree, the effect, how bright, and for how long.

For another length of time, up to an hour, send the message yourself, with the seconds as `flash`. The page of the tree shows what the topic begins with, under **Settings → Home Assistant → Other programs**:

```yaml
actions:
  - action: mqtt.publish
    data:
      topic: magic-fairy-tree/0a1b2c3d/1/set
      payload: '{"effect": "Ice Disco", "brightness": 100, "flash": 60}'
```

**During a film little light, and then as before:**

```yaml
alias: The tree during a film
triggers:
  - trigger: state
    entity_id: media_player.living_room
    to: playing
actions:
  - repeat:
      while:
        - condition: state
          entity_id: media_player.living_room
          state: playing
        - condition: state
          entity_id: light.christmas_tree
          state: "on"
      sequence:
        - action: mqtt.publish
          data:
            topic: magic-fairy-tree/0a1b2c3d/1/set
            payload: '{"brightness": 10, "flash": 3600}'
        - wait_for_trigger:
            - trigger: state
              entity_id: media_player.living_room
              from: playing
              for: "00:02:00"
          timeout: "00:55:00"
  - action: mqtt.publish
    data:
      topic: magic-fairy-tree/0a1b2c3d/1/set
      payload: '{"flash": 0}'
```

This is a moment of an hour that has a brightness and no effect, asked for again as long as the film goes on; `"flash": 0` ends it. Only the brightness changes; the effects, the group and the timetable go on. If an entry of the timetable starts during the film, the tree shows it, just as dim, and afterwards it is as bright as that entry says. If the entry has the lights off, they go off and stay off. A pause of less than two minutes changes nothing. If Home Assistant is restarted during the film, the tree goes back by itself within the hour.

**A message when a string has been gone for ten minutes:**

```yaml
alias: A string of the tree is gone
triggers:
  - trigger: state
    entity_id: binary_sensor.christmas_tree_connection_to_the_lights
    to: "off"
    for: "00:10:00"
actions:
  - action: persistent_notification.create
    data:
      title: Christmas tree
      message: A string does not answer. Does it have power?
```

This one shows under **Notifications** in Home Assistant. For your phone take its own action instead, `notify.mobile_app_` with the name of the phone.

It is best to let one of the two decide when the tree is on: either the timetable of the program, or automations.

## Encrypted connection

Needed only if somebody could listen on your network. Switch on **Encrypted connection (TLS)** under **More settings**; the port is then usually 8883, and the broker needs a certificate.

The program only trusts a certificate that is made out to the address you gave and that a known authority vouches for. If you made your own, put the certificate of your authority into the data folder, as a file named `mqtt-ca.pem`, and press **Save** or **Try again**. In Docker:

    docker compose cp mqtt-ca.pem tree:/data/

As an app of Home Assistant the data folder is [this one](install.md#updates-backups-and-your-files).

## Without Home Assistant

Any program that speaks MQTT can control the tree, for example Node-RED, openHAB or a script. The topics are listed in [contracts/mqtt.md](contracts/mqtt.md). A broker is enough; Home Assistant does not have to be there.

## When something is wrong

| What you see | What to do |
|---|---|
| The page says why there is no connection | Correct it, then **Try again**. If nothing is wrong on your side, wait: the program keeps trying, at least every two minutes |
| *Connected*, but the tree is not in Home Assistant | Is the MQTT integration added, and connected to the same broker? Is discovery switched on there, with the usual prefix `homeassistant`? |
| The tree is there, but grey | The program is not running, or has no connection. The page of the tree says which |
| An automation starts no effect | Is the name written exactly as in the list, in the language you chose? Does the effect flash while flashing effects are switched off? The log (in Home Assistant on the page of the app, otherwise at `http://ADDRESS:8765/api/log`) has a line that begins with `mqtt:` |
| The tree stays in Home Assistant although it was switched off here | Then the broker could not be reached at that moment. Delete the device in Home Assistant |

**Switch off** takes the trees out of Home Assistant again. If you only stop the program, they stay there in grey until it is back.
