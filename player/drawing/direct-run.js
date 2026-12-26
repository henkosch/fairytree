/* Draws an effect that came with the program: right here, whenever a picture is
 * asked for. What is returned is a run, see effect-run.js. */

const FPS = 30;

/** On the tree of that layout, whichever is in use otherwise. `draw` and `openEffectHost` are effects/engine/draw.js
 * and effects/engine/effect-host.js, as loaded with the effect. */
export function directRun(effect, layout, { draw, openEffectHost, openToSound }) {
  const host = openEffectHost();
  host.take({ default: effect });
  return {
    leds: draw.onTree(layout, () => draw.strings().map(string => string.length)),
    ready: Promise.resolve({ mood: effect.mood, sound: !!effect.sound, defaults: effect.defaults, titles: {}, stories: {} }),
    closed: null,
    close() {},
    async frames(from, count, params, { fps = FPS, string, to } = {}) {
      const began = performance.now();
      const frames = draw.onTree(layout, () => host.frames({ from, count, params, fps, string, to }));
      return { frames, ms: (performance.now() - began) / count };
    },
    play({ string, params, seconds, start, heard, mayFlash }) {
      /** What draws the string to what a microphone hears. */
      function toSound(settings) {
        const drawers = draw.strings().map((_, s) => draw.drawer(effect, settings, s + 1));
        const drawn = (second, which, sound) => which.map(s => drawers[s](second, sound));
        const pictures = openToSound({ heard, mayFlash, which: [string - 1], draw: drawn });
        return second => pictures(second, start + second)[0];
      }
      const drawnWith = settings => {
        const drawer = effect.sound ? draw.onTree(layout, () => toSound(settings)) : draw.drawer(effect, settings, string);
        const picture = second => draw.onTree(layout, () => drawer(second));
        picture(Math.max(0, seconds()));       // if it makes a mistake, then now, and what is on goes on
        return picture;
      };
      let picture = null;
      return {
        ready: (async () => { picture = drawnWith(params); })(),
        at: second => picture(second),
        async tune(changed) { picture = drawnWith(changed); },
        close() {},
      };
    },
  };
}
