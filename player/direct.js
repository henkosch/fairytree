/* Draws an effect that came with the program: right here, whenever a picture is
 * asked for. What is returned is a run, see run.js. */

const FPS = 30;

/** On the tree of that layout, whichever is in use otherwise. `draw` and `openInside` are effects/engine/draw.js
 * and effects/engine/inside.js, as loaded with the effect. */
export function directRun(effect, layout, { draw, openInside }) {
  const inside = openInside();
  inside.take({ default: effect });
  return {
    leds: draw.onTree(layout, () => draw.strings().map(string => string.length)),
    ready: Promise.resolve({ mood: effect.mood, defaults: effect.defaults, titles: {}, stories: {} }),
    closed: null,
    close() {},
    async frames(from, count, params, { fps = FPS, string } = {}) {
      const began = performance.now();
      const frames = draw.onTree(layout, () => inside.frames({ from, count, params, fps, string }));
      return { frames, ms: (performance.now() - began) / count };
    },
    play({ string, params, seconds }) {
      const drawnWith = settings => {
        const drawer = draw.drawer(effect, settings, string);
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
