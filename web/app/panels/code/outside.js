/* What is written goes out of the page: as a file, or as an address. */
import { saveFile } from '../../ui/files.js';
import { t } from '../../ui/i18n.js';
import { packCode } from '../../own/code-links.js';
import { fileName } from '../../own/works.js';

/** `isBroken()`: what is written does not work. */
export function openOutside({ writing, said, page, isBroken }) {
  /** Its address, or null if it is too long for one. */
  async function link() {
    const word = await packCode(writing.now.text).catch(() => null);
    if (word) return page.linkWith(`code=${word}`);
    said.say(t('code.link_long'));
    return null;
  }
  return {
    link,
    save: () => saveFile(fileName(writing.now.name), writing.now.text, 'text/javascript'),
    async share() {
      if (isBroken()) return said.say(t('code.fix_first'));
      const url = await link();
      if (url) page.share(url, writing.now.name);
    },
  };
}
