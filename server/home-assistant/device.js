/* A tree as Home Assistant wants it described: "MQTT discovery", one message for the whole device.
 * https://www.home-assistant.io/integrations/mqtt/#device-discovery-payload, there since Home Assistant 2024.11.
 *
 * All its parts but the picture read the same message, the tree's state (state.js), each its own piece of it.
 */
import { ORDER } from './orders.js';

const PROGRAM = 'Magic Fairy Tree', PROJECT = 'https://github.com/henkosch/magic-fairy-tree';
/** Our brightness is a percentage. */
const FULL = 100;
/** `flash: short` and `long` of the action light.turn_on: something for a moment, and then back (moment.js). */
const SHORT_S = 5, LONG_S = 20;
const piece = name => `{{ value_json.${name} }}`;
/** Beside the name of what plays. Nothing that changes with every message: Home Assistant would write it down each time. */
const ABOUT_PLAYING = "{{ {'chosen_by': value_json.by_text, 'by': value_json.by, 'show': value_json.show} | tojson }}";

/**
 * topics    of the tree, and `status` of the home (topics.js)
 * name      of the tree
 * effects   the names of all shows that can be chosen, and `groups` those of the groups, with the one for none
 * music     the names of the effects that follow music
 * text      finds a text by its key (names.js)
 * page      where our page is in Home Assistant (supervisor.js), or null
 */
export function deviceOf({ topics, status, name, effects, groups, music, text, version, page }) {
  const { device, state, picture, set } = topics;
  const hears = { state_topic: state };
  const part = (platform, id, more) => ({ platform, unique_id: `${device}-${id}`, ...more });
  // These two only make sense if the tree has a timetable. Without one Home Assistant shows them in grey.
  const withTimetable = {
    availability: [
      { topic: status },
      { topic: state, value_template: "{{ 'offline' if value_json.timetable is none else 'online' }}" },
    ],
    availability_mode: 'all',
  };
  return {
    device: {
      identifiers: [device], name, manufacturer: PROGRAM, model: text('entities.tree'), sw_version: version,
      ...(page && { configuration_url: page }),
    },
    origin: { name: PROGRAM, sw_version: version, support_url: PROJECT },
    availability: [{ topic: status }],
    components: {
      // Without a name of its own it is called like the tree.
      light: part('light', 'light', {
        ...hears, name: null, icon: 'mdi:pine-tree', schema: 'json', command_topic: set(ORDER.LIGHT),
        brightness: true, brightness_scale: FULL, supported_color_modes: ['brightness'],
        effect: true, effect_list: effects,
        transition: false, flash: true, flash_time_short: SHORT_S, flash_time_long: LONG_S,
      }),
      playing: part('sensor', 'playing', {
        ...hears, name: text('entities.playing'), icon: 'mdi:creation', value_template: piece('playing'),
        json_attributes_topic: state, json_attributes_template: ABOUT_PLAYING,
      }),
      picture: part('image', 'picture', {
        name: text('entities.picture'), image_topic: picture, content_type: 'image/jpeg',
      }),
      group: part('select', 'group', {
        ...hears, name: text('entities.group'), icon: 'mdi:shuffle-variant', command_topic: set(ORDER.GROUP),
        value_template: piece('group'), options: groups,
      }),
      next: part('button', 'next', {
        name: text('entities.next'), icon: 'mdi:skip-next', command_topic: set(ORDER.NEXT),
      }),
      timetable: part('switch', 'timetable', {
        ...hears, name: text('entities.timetable'), icon: 'mdi:clock-outline', command_topic: set(ORDER.TIMETABLE),
        value_template: piece('timetable'), ...withTimetable,
      }),
      follow: part('button', 'follow', {
        name: text('entities.follow'), icon: 'mdi:clock-start', command_topic: set(ORDER.FOLLOW), ...withTimetable,
      }),
      music: part('switch', 'music', {
        ...hears, name: text('entities.music'), icon: 'mdi:music-note', command_topic: set(ORDER.MUSIC),
        value_template: piece('music'),
      }),
      music_effect: part('select', 'music_effect', {
        ...hears, name: text('entities.music_effect'), icon: 'mdi:music-box-multiple', command_topic: set(ORDER.MUSIC_EFFECT),
        value_template: piece('music_effect'), options: music,
      }),
      lights: part('binary_sensor', 'lights', {
        ...hears, name: text('entities.lights'), device_class: 'connectivity', entity_category: 'diagnostic',
        value_template: piece('lights'),
      }),
    },
  };
}
