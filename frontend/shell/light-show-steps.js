/* A light show among the steps that one can go back to (playback-buttons.js). It lies over what plays, and is a step all
 * the same: of what goes on under it nobody sees anything. Going back to one it stands still, so no music begins.
 *
 * What the tree says comes every few seconds here (connection.js), so some of this is guessed: which show is about to
 * be on (`awaited`, TOLD_MS), and how far it is by now (`told_ms` in history-steps.js). The panel hears of a light
 * show at once, by the event channel. When the state of the tree comes that way, too, the guessing can go.
 */
import { isLightShow, leftNow, lightShowStep, stepOf } from './history-steps.js';
import { isOnLights } from './title.js';

const TOLD_MS = 5000; // so long it may take until the tree says that the light show is on that was asked for

/** `on` and `past` are what the buttons have, the page and the list of the steps, and `failed` the keys of the steps that
 * did not play. `isMoment()` says whether something is seen for a moment only, and noteShow() makes a step of the show
 * that is on. */
export function openLightShowSteps({ on, past, failed, isMoment, noteShow }) {
  let covering = null; // the id of the light show that lay over what plays when the tree was heard last
  let awaited = null; // the light show that was asked for, as long as the tree has not said that it is on: { key, until }

  /** The light show that is seen over what plays, or null. */
  function lightShowOn() {
    const { light_show } = on.state() ?? {};
    return isOnLights(light_show) && on.inStep() ? light_show : null;
  }
  /** Before anything else is on: the step of a light show keeps the place where it is left. */
  function keepPlace() {
    if (isLightShow(past.now)) past.record(leftNow(past.now));
  }
  /** The light show is over, and nobody chose what is seen now. */
  function uncovered() {
    const here = on.here();
    if (here.id === null || isMoment()) return;
    keepPlace();
    past.uncovered(stepOf(here));
  }
  /** Whether that light show is about to be on, or on again. */
  function isExpected(step) {
    const isAwaited = awaited?.key === step.key && Date.now() < awaited.until;
    return isAwaited || (on.inStep() && on.state().light_show?.id === step.lightShow);
  }
  /** `isFirst`: until now none was on. */
  function noteLightShow(step, { isNew, isFirst }) {
    const { now } = past;
    if (now?.key === step.key) {
      awaited = null;
      // While the tree says nothing new its place counts from when it was said.
      if (isNew || now.at_s !== step.at_s) past.record(step);
      return;
    }
    if (!isNew) return; // something was chosen here, and the tree does not know yet
    failed.delete(step.key);
    keepPlace();
    // What it lies over may have come so shortly before it that this page has not seen it alone.
    if (isFirst && on.here().id !== null && !isMoment()) noteShow();
    past.record(step);
  }
  /** The tree has said how it is: a light show may have begun, gone on or ended. */
  function follow() {
    if (!on.state()) return;
    const show = lightShowOn();
    const before = covering;
    covering = show?.id ?? null;
    if (on.guest()) return; // returned() sees to it
    if (show) noteLightShow(lightShowStep(show), { isNew: covering !== before, isFirst: before === null });
    else if (isLightShow(past.now) && !isExpected(past.now)) uncovered();
  }
  return {
    lightShowOn,
    keepPlace,
    follow,
    uncovered,
    /** Whether the last step is a light show that was over already when the tree was heard last. */
    isOver: () => isLightShow(past.now) && covering === null,
    /** What covered the screen was closed. Returns whether a light show is on now, or was before it. */
    returned() {
      const show = lightShowOn();
      covering = show?.id ?? null;
      if (show) past.returned(lightShowStep(show));
      else if (isLightShow(past.now)) follow();
      else return false;
      return true;
    },
    /** Puts a light show on the tree where it was left. Resolves to whether it is there now; null if something else was
     * chosen meanwhile. */
    async showStill(step) {
      const isLatest = on.choosing();
      const guest = on.guest();
      const mine = { key: step.key, until: Infinity };
      awaited = mine;
      try {
        await on.still(step.lightShow, step.at_s);
      } catch (e) {
        if (awaited === mine) awaited = null;
        if (!isLatest() || e.reason === 'changed meanwhile') return null;
        on.say(e.reason === 'flashing' ? 'ui.no_flashing' : 'ui.tree_refused');
        return false;
      }
      mine.until = Date.now() + TOLD_MS;
      if (!isLatest()) return null;
      // Whoever had the screen makes room for it.
      if (guest && on.guest() === guest) on.ended();
      on.say('');
      return true;
    },
  };
}
