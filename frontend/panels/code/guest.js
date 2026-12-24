/* The program as it has borrowed the screen (../../shell/screen-owner.js). */
import { t } from '../../ui/i18n.js';

/** `runner()` runs it, `link()` resolves to its address, and `tune()` shows its settings. */
export const guestFor = ({ writing, runner, link, tune }) => ({
  name: () => writing.now.name || t('code.unnamed'),
  link,
  tune,
  /** For going back to it (shell/playback-buttons.js). The steps of the tutorial are one. */
  step() {
    const { live } = runner();
    const { key, name, lesson } = writing.now;
    return live ? { work: lesson ? 'lessons' : key, noted: key, lesson: !!lesson, name, text: live.text } : null;
  },
  again: () => runner().goOn(),
});
