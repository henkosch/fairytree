/* Keeps the screen of a phone from going dark. Browsers allow it only to pages that came over https; elsewhere the
 * person has to keep it on. */
export function openStayAwake() {
  let isOn = false;
  let lock = null;
  async function ask() {
    try {
      const given = await navigator.wakeLock.request('screen');
      if (isOn) lock = given;
      else given.release();
    } catch (e) {
      /* then the person has to keep it on */
    }
  }
  // The browser takes it back whenever the page is out of sight.
  document.addEventListener('visibilitychange', () => {
    if (isOn && !document.hidden) ask();
  });
  return {
    start() {
      isOn = true;
      ask();
    },
    stop() {
      isOn = false;
      lock?.release().catch(() => {});
      lock = null;
    },
  };
}
