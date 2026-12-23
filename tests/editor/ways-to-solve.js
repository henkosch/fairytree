/* Ways people may try to solve the tasks of the tutorial, for tasks.test.js: by
 * step, then by what is said about them ('right', a key of code.helps, or
 * 'nothing'). A way is what stands instead of a piece of the step:
 * { 'the piece': 'what is written there' }.
 */

/** The same piece, replaced in several ways: one way for each. */
const instead = (piece, ...others) => others.map(other => ({ [piece]: other }));
const LAST_LINE = '    return settle(picture);';
/** One more line, before the picture is handed over. */
const adding = line => ({ [LAST_LINE]: `    ${line}\n${LAST_LINE}` });
/** One more line after the picture was handed over. */
const addingTooLate = line => ({ [LAST_LINE]: `${LAST_LINE}\n    ${line}` });

const FIRST_COLOUR = '[255, 90, 8]';
const TWO_COLOURS = '[255 * (1 - height), 0, 200 * height]';
const PACE = 'time / 3';
const POWER = '** 3';
const DARK = '[0, 2, 20]';
const SETTINGS_END = 'size_leds: 1.6 }';
const newSetting = name => ({ [SETTINGS_END]: `size_leds: 1.6, ${name}: [120, 20, 160] }` });
/** The light of step 7 a second later, in this colour. */
const following = colour =>
  adding(
    `glow(picture, placesOf(settings), onSurface(settings.speed * (time - 1), 3 + 20 * noise(1, (time - 1) / 4)), 1.6, ${colour}, 1);`,
  );

export const WAYS = {
  // The tree blue, then purple.
  1: {
    right: instead(FIRST_COLOUR, '[255, 0, 255]', '[90, 10, 200]', '[238, 130, 238]', 'rgb(130, 0, 200)'),
    now_purple: instead(FIRST_COLOUR, '[0, 50, 255]'),
    now_pink: instead(FIRST_COLOUR, '[255, 0, 150]', '[255, 105, 180]', '[255, 192, 203]'),
    nothing: instead(FIRST_COLOUR, '[0, 255, 0]', '[255, 0, 0]', '[200, 200, 255]'),
  },
  // Blue at the foot, red at the top.
  2: {
    right: instead(TWO_COLOURS, 'mix([0, 0, 255], [255, 0, 0], height)', '[200 * height, 0, 255 - 255 * height]'),
    swap: instead('200 * height]', '100 * height]'),
    blue_above: instead(TWO_COLOURS, '[255 * height, 0, 200 * 1 - height]'),
    nothing: instead(TWO_COLOURS, '[255 * height, 200 * (1 - height), 0]', '[255 * height, 0, 0]', '[200, 0, 200]'),
  },
  // Half as fast.
  3: {
    right: instead(PACE, 'time * 0.1667', 'time / 3 / 2', 'time / 5.8'),
    larger_number: instead(PACE, 'time * 2'),
    twice_three: instead(PACE, 'time / 4', 'time / 5', 'time / 7', 'time / 8'),
  },
  // Fewer lights that shine strongly.
  4: {
    right: instead(POWER, '** 5', '** 9'),
    larger_power: instead(POWER, '** 2'),
    more_power: instead(POWER, '** 3.5'),
    none_left: instead(POWER, '* 0'),
    nothing: instead('0.3 + 0.5', '0.4 + 0.5'),
  },
  // A second light on the other side.
  5: {
    right: [
      adding('glow(picture, placesOf(settings), onSurface(-2, 9), 1.5, [0, 200, 60], 1);'),
      adding('glow(picture, placesOf(settings), onSurface(4.14, 14), 3, [120, 20, 160], 1);'),
    ],
    other_side: [
      adding('glow(picture, placesOf(settings), onSurface(1.6, 9), 2, [120, 20, 160], 1);'),
      adding('glow(picture, placesOf(settings), onSurface(2.4, 14), 2, [120, 20, 160], 1);'),
    ],
    one_light: instead('point, 2', 'point, 4', 'point, 5'),
    keep_first: instead('onSurface(1, 14)', 'onSurface(4.14, 14)'),
    nothing: [
      ...instead(DARK, '[0, 80, 255]', '[255, 255, 255]'),
      addingTooLate('glow(picture, placesOf(settings), onSurface(4.14, 14), 2, [255, 150, 30], 1);'),
    ],
  },
  // A second light that follows the first, a second later.
  6: {
    right: [
      adding(
        'glow(picture, placesOf(settings), onSurface(0.9 * time - 0.9, 3 + 20 * noise(1, time / 4 - 0.25)), 1.4, [255, 150, 30], 1);',
      ),
    ],
    behind: [
      adding(
        'glow(picture, placesOf(settings), onSurface(0.9 * (time + 1), 3 + 20 * noise(1, (time + 1) / 4)), 1.6, [120, 20, 160], 1);',
      ),
    ],
    height_too: [
      adding(
        'glow(picture, placesOf(settings), onSurface(0.9 * (time - 1), 3 + 20 * noise(1, time / 4)), 1.6, [120, 20, 160], 1);',
      ),
      adding(
        'glow(picture, placesOf(settings), onSurface(0.9 * time - 1, 3 + 20 * noise(1, time - 1 / 4)), 1.6, [120, 20, 160], 1);',
      ),
    ],
    direction_too: [
      adding(
        'glow(picture, placesOf(settings), onSurface(0.9 * time, 3 + 20 * noise(1, (time - 1) / 4)), 1.6, [120, 20, 160], 1);',
      ),
    ],
    keep_first: instead(
      'onSurface(0.9 * time, 3 + 20 * noise(1, time / 4))',
      'onSurface(0.9 * (time - 1), 3 + 20 * noise(1, (time - 1) / 4))',
    ),
    nothing: [
      ...instead('1.6', '4'),
      ...instead(DARK, '[120, 20, 160]'),
      ...instead('settle(picture)', 'blank(settings, [255, 150, 30])'),
    ],
  },
  // A second light once more, its colour a setting.
  7: {
    right: [{ ...newSetting('comet'), ...following('settings.comet') }],
    paint_it: [newSetting('tail'), { ...newSetting('tail'), ...following('settings.lamp') }],
    to_defaults: [following('[120, 20, 160]')],
    behind: [
      {
        ...newSetting('tail'),
        ...adding(
          'glow(picture, placesOf(settings), onSurface(settings.speed * (time + 1), 3 + 20 * noise(1, (time + 1) / 4)), 1.6, settings.tail, 1);',
        ),
      },
    ],
    nothing: [
      { ...newSetting('tail'), 'settings.night': 'settings.tail' },
      adding('glow(picture, placesOf(settings), onSurface(2, 10), 2, [0, 200, 0], 1);'),
    ],
  },
  // The wave begins at the top.
  8: {
    right: instead('onSurface(1, 5)', 'onSurface(4, 26)'),
    to_the_top: instead('onSurface(1, 5)', 'onSurface(1, 14)'),
    nothing: [
      ...instead('onSurface(1, 5)', 'onSurface(3, 5)'),
      // Another wave, but it begins where it did.
      ...instead('speed_leds: 6', 'speed_leds: 12'),
      ...instead('every_s: 5', 'every_s: 2'),
      ...instead('1.5)', '4)'),
    ],
  },
};
