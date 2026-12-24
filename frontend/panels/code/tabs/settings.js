/* The page with the program's own settings, as sliders and colours. */
import { changed } from '../../../../effects/engine/catalogue/settings.js';
import { el } from '../../../ui/dom.js';
import { t } from '../../../ui/i18n.js';
import { controls, shuffle } from '../../../ui/setting-controls.js';

/** `tune(settings)` gets those that differ from what the program says; `redraw()` draws this page anew. */
export function settingsPage({ runner, tune, redraw }) {
  function shuffled(seeds) {
    const { made, tuned } = runner.live;
    tune({ ...tuned, ...changed(seeds, made.defaults) });
    redraw();
  }
  return {
    draw() {
      const { live } = runner;
      const note = key => el('p', { className: 'note' }, t(key));
      if (!live) return [note('code.run_first')];
      const own = live.made.defaults ?? {};
      const now = { ...own, ...live.tuned };
      const dice = shuffle({ own, set: shuffled });
      const all = controls({ own, now, set: values => tune(changed(values, own)) });
      return [note(dice || all.length ? 'code.settings_note' : 'code.no_settings'), dice, ...all];
    },
  };
}
