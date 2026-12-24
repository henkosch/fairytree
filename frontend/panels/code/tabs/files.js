/* The page about files: saving, opening and sharing what is written, and the way of a file to one's own tree. */
import { PROJECT } from '../../../ui/addresses.js';
import { button, el } from '../../../ui/dom.js';
import { current as language, t } from '../../../ui/i18n.js';
import { fileName } from '../../../own/works.js';

/** `save()`, `open()` and `share()` are what the buttons do. */
export function filesPage({ writing, save, open, share }) {
  return {
    draw() {
      const guide = `${PROJECT}/blob/main/docs/effects${language() === 'hu' ? '.hu' : ''}.md`;
      const more = el('a', { href: guide, target: '_blank', rel: 'noopener' }, t('code.to_tree_more'));
      const buttons = [
        button(t('code.save_file'), save),
        button(t('code.open_file'), open),
        button(t('code.share'), share),
      ];
      return [
        el('div', { className: 'row' }, ...buttons),
        el('p', { className: 'note' }, t('code.kept_note')),
        el('h3', {}, t('code.to_tree')),
        el('p', {}, t('code.to_tree_text', { file: fileName(writing.now.name) }), ' ', more),
      ];
    },
  };
}
