/* What a Home Assistant would make of our messages, and complain about: just enough of its MQTT integration, written
 * after its source code of 2024.12 and 2026.12 (homeassistant/components/mqtt/: discovery.py, schemas.py,
 * light/schema_json.py, select.py, sensor.py, image.py, entity.py) and its documentation. It listens at a pretended broker (strict-broker.js).
 * It is NOT Home Assistant.
 */
const DISCOVERY = /^homeassistant\/device\/[a-zA-Z0-9_-]+\/config$/;
/** What a part of each kind must have, and what it may have besides; all of it known in both versions, but for the
 * two the older one does not mind. */
const COMMON = ['platform', 'unique_id', 'name', 'icon', 'availability', 'availability_mode', 'entity_category'];
const PLATFORMS = {
  light: {
    needs: ['command_topic', 'state_topic', 'schema', 'brightness', 'effect', 'effect_list', 'supported_color_modes'],
    may: ['brightness_scale', 'transition', 'flash', 'flash_time_short', 'flash_time_long'],
  },
  select: { needs: ['command_topic', 'state_topic', 'options'], may: ['value_template'] },
  button: { needs: ['command_topic'], may: [] },
  switch: { needs: ['command_topic', 'state_topic'], may: ['value_template'] },
  sensor: { needs: ['state_topic'], may: ['value_template', 'json_attributes_topic', 'json_attributes_template'] },
  image: { needs: ['image_topic'], may: ['content_type'] },
  binary_sensor: { needs: ['state_topic'], may: ['value_template', 'device_class'] },
};
/** So long it takes to build a device, or to change one. What it hears meanwhile it reads with the old names. */
const BUILDS_MS = 200;

const ATTRIBUTES = "{{ {'chosen_by': value_json.by_text, 'by': value_json.by, 'show': value_json.show} | tojson }}";
/** So long the state of a sensor may be (homeassistant/const.py, MAX_LENGTH_STATE_STATE). */
const LONGEST_STATE = 255;

/** The templates we use. Whatever else somebody writes there has to be understood here first. */
function render(template, value) {
  const [, name] = /^\{\{ value_json\.(\w+) \}\}$/.exec(template) ?? [];
  if (name) return value[name] === null ? 'None' : String(value[name]);
  if (template === "{{ 'offline' if value_json.timetable is none else 'online' }}") {
    return value.timetable === null ? 'offline' : 'online';
  }
  if (template === ATTRIBUTES) return JSON.stringify({ chosen_by: value.by_text, by: value.by, show: value.show });
  throw new Error(`no template that is known: ${template}`);
}

export class StrictHomeAssistant {
  constructor(broker) {
    this.broker = broker;
    this.problems = []; // what it would write into its log
    this.devices = new Map(); // topic of the description -> { name, parts: { id: { config, state, ... } } }
    this.states = 0; // how many of them it has heard
    broker.listen('homeassistant/device/+/config', (topic, text) => this.describe(topic, text));
    broker.listen('#', (topic, text) => this.hear(topic, text));
  }
  complain(isFine, what) {
    if (!isFine) this.problems.push(what);
  }
  /** The only device, or the one of that name. */
  device(name) {
    const all = [...this.devices.values()];
    return name === undefined ? all[0] : all.find(one => one.name === name);
  }

  describe(topic, text) {
    this.complain(DISCOVERY.test(topic), `it does not look at ${topic}`);
    if (!text) {
      this.devices.delete(topic);
      return;
    }
    const said = JSON.parse(text);
    // A part of which nothing is said but its platform is to be taken away.
    const all = Object.entries(said.components);
    const gone = all.filter(([, config]) => Object.keys(config).join() === 'platform').map(([id]) => id);
    said.components = Object.fromEntries(all.filter(([id]) => !gone.includes(id)));
    this.check(said);
    this.compare(this.devices.get(topic)?.parts ?? {}, said.components, gone);
    const build = () => {
      const old = this.devices.get(topic);
      const parts = Object.entries(said.components).map(([id, config]) => [
        id,
        { ...old?.parts[id], config: { availability: said.availability, ...config } },
      ]);
      this.devices.set(topic, { name: said.device.name, page: said.device.configuration_url, topic, parts: Object.fromEntries(parts) });
      // It asks only for topics it did not know before, and then gets what is kept there.
      if (!old) for (const [kept, last] of [...this.broker.retained]) this.hear(kept, last);
    };
    setTimeout(build, BUILDS_MS);
  }
  check({ device, origin, availability, components, ...rest }) {
    this.complain(!Object.keys(rest).length, `unknown at the root: ${Object.keys(rest)}`);
    this.complain(device.identifiers.length > 0 && device.name, 'a device without an identifier or a name');
    const { configuration_url: page } = device;
    this.complain(page === undefined || /^(https?|homeassistant):\/\/\S+$/.test(page), `no address: ${page}`);
    this.complain(origin.name && /^https:/.test(origin.support_url), 'where it comes from');
    this.complain(
      availability.every(one => one.topic),
      'availability without a topic',
    );
    const ids = Object.values(components).map(one => one.unique_id);
    this.complain(new Set(ids).size === ids.length && ids.every(Boolean), 'ids that are missing or not unique');
    for (const [id, config] of Object.entries(components)) this.checkPart(id, config);
  }
  /** What it had made of an older description. A part is known by its `unique_id`: with another one it would be a new
   * part, and the old one would stay, with everything that uses it. */
  compare(before, now, gone) {
    for (const [id, { config }] of Object.entries(before)) {
      if (gone.includes(id)) continue;
      this.complain(now[id]?.unique_id === config.unique_id, `${id} is left behind`);
      this.complain(now[id]?.platform === config.platform, `${id} cannot become another kind`);
    }
  }
  checkPart(id, config) {
    const { needs, may } = PLATFORMS[config.platform];
    for (const key of needs) this.complain(config[key] !== undefined, `${id} has no ${key}`);
    const known = [...COMMON, ...needs, ...may];
    const unknown = Object.keys(config).filter(key => !known.includes(key));
    this.complain(!unknown.length, `${id}: nobody knows ${unknown}`);
    for (const list of [config.effect_list, config.options].filter(Boolean)) {
      this.complain(new Set(list).size === list.length, `${id}: the same name twice`);
      this.complain(
        list.every(one => typeof one === 'string' && one.trim() === one && one && one.toLowerCase() !== 'none'),
        `${id}: a name that it cannot use`,
      );
    }
  }

  hear(topic, text) {
    for (const { parts } of this.devices.values()) {
      for (const [id, part] of Object.entries(parts)) {
        if (part.config.state_topic === topic && text) this.take(id, part, JSON.parse(text));
        if (part.config.image_topic === topic) this.takePicture(part, text);
      }
    }
  }
  take(id, part, value) {
    const { platform, value_template: template, options, effect_list: effects } = part.config;
    this.states++;
    if (platform === 'light') {
      this.complain(['ON', 'OFF'].includes(value.state), `light: ${value.state}`);
      this.complain(value.brightness >= 1 && value.brightness <= part.config.brightness_scale, 'brightness');
      this.complain(value.effect === null || effects.includes(value.effect), `light: no effect ${value.effect}`);
      part.state = { on: value.state === 'ON', brightness: value.brightness, effect: value.effect };
      return;
    }
    const said = render(template, value);
    if (platform === 'sensor') {
      this.takeSensor(part, said, value);
      return;
    }
    if (said === 'None') part.state = null;
    else {
      const known = options ?? ['ON', 'OFF'];
      this.complain(known.includes(said), `${id}: Invalid option ${said}`);
      part.state = said;
    }
  }

  /** It hands on whatever comes to the browser, also nothing: then there is a broken picture. */
  takePicture(part, bytes) {
    const isJpeg = Buffer.isBuffer(bytes) && bytes.readUInt16BE(0) === 0xffd8 && bytes.readUInt16BE(bytes.length - 2) === 0xffd9;
    this.complain(part.config.content_type === 'image/jpeg' && isJpeg, 'what came is not the picture it was said to be');
    part.picture = bytes;
    part.pictures = (part.pictures ?? 0) + 1;
  }
  takeSensor(part, said, value) {
    this.complain(said.length > 0 && said.length <= LONGEST_STATE, `a sensor cannot say ${said}`);
    const attributes = JSON.parse(render(part.config.json_attributes_template, value));
    const before = JSON.stringify([part.state, part.attributes]);
    part.state = said === 'None' ? null : said;
    part.attributes = attributes;
    // Every change is written into its database.
    if (JSON.stringify([part.state, part.attributes]) !== before) part.written = (part.written ?? 0) + 1;
  }

  /** Whether a part of a device can be used now: all that is asked for has to say `online`. */
  isAvailable(device, id) {
    return device.parts[id].config.availability.every(({ topic, value_template: template }) => {
      const text = this.broker.retained.get(topic);
      if (text === undefined) return false;
      return (template ? render(template, JSON.parse(text)) : text) === 'online';
    });
  }
  /** Somebody uses a part: `text` is sent as it is, anything else as JSON. */
  ask(device, id, what = 'PRESS') {
    const { config } = device.parts[id];
    this.broker.publish(config.command_topic, typeof what === 'string' ? what : JSON.stringify(what));
  }
  /** Says to everybody that it has started. */
  sayStarted() {
    this.broker.publish('homeassistant/status', 'online');
  }
}
