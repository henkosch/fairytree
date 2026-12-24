import {
  addTo, bell, comeAndGo, distance, mix, placesOf, recent, rise, settle, soft, somewhere,
} from 'magic-fairy-tree';

// A pebble falls into still water: a wave spreads from a point of the tree.
export default {
  title: { en: 'Pebble', hu: 'Kavics a vízben' },
  mood: 'calm',
  defaults: { water: [0, 8, 40], foam: [40, 200, 255], every_s: 3.5, speed_leds: 5, seed: 2 },
  colors(time, settings) {
    const lasts = 6, width = soft(1.3, settings.speed_leds);
    // The pebbles whose waves can still be seen. What chance has to say about
    // one is asked here, once, and not for every light.
    const waves = recent(time, { every: settings.every_s, lasts, seed: settings.seed }).map(({ age, chance }) => ({
      from: somewhere(chance).point,
      radius: settings.speed_leds * age,
      colour: mix([255, 255, 255], settings.foam, rise(age, 0, 0.8)),  // white at first
      strength: 0.9 * comeAndGo(age, lasts, 0.3, 5),  // it begins softly and tires
    }));
    return settle(placesOf(settings).map((place) => {
      const colour = [...settings.water];
      for (const { from, radius, colour: tint, strength } of waves) {
        addTo(colour, tint, strength * bell(distance(place, from) - radius, width));
      }
      return colour;
    }));
  },
};
