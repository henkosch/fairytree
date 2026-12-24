/* Whether the page stands in a frame of another one, as in Home Assistant: then what a phone covers at its edges is
 * not ours to keep away from (css/base.css). Before anything is drawn, so that nothing moves afterwards.
 *
 * Home Assistant leaves a dark strip below the frame for that, unless we ask for the whole screen. Then it tells us
 * how much of it is covered. (Since 2026.8: frontend, src/panels/app/ha-panel-app.ts. Others do not answer.)
 */
{
  const root = document.documentElement;
  const isFramed = window !== window.top;
  /** Below a line of Home Assistant's own nothing is covered at the top. */
  const isBelowSomething = () => {
    try {
      return window.frameElement.getBoundingClientRect().top > 0;
    } catch (e) {
      return false; // a page from elsewhere has the frame
    }
  };
  const keepClear = insets => {
    for (const side of ['top', 'right', 'bottom', 'left']) {
      const isFree = side === 'top' && isBelowSomething();
      const covered = !isFree && /^\d+(\.\d+)?px$/.test(insets[side]) ? insets[side] : '0px';
      root.style.setProperty(`--safe-${side}`, covered);
    }
  };

  root.classList.toggle('framed', isFramed);
  if (isFramed) {
    addEventListener('message', ({ source, origin, data }) => {
      const isAnswer = source === parent && origin === location.origin && data?.type === 'home-assistant/properties';
      if (isAnswer && data.safeAreaInsets) keepClear(data.safeAreaInsets);
    });
    parent.postMessage({ type: 'home-assistant/subscribe-properties', handleSafeArea: true }, location.origin);
  }
}
