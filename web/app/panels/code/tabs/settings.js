/* The page with the program's own settings, as sliders and colours. */
import { changed } from '../../../../shared/settings.js';
import { el } from '../../../dom.js';
import { t } from '../../../i18n.js';
import { controls, shuffle } from '../../../tuning.js';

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
      const all = [
        ...shuffle({ own, t, set: shuffled }),
        ...controls({ own, now, t, set: values => tune(changed(values, own)) }),
      ];
      return [note(all.length ? 'code.settings_note' : 'code.no_settings'), ...all];
    },
  };
}
