/* The ways to something to work on: a new effect, a copy of an example, of one of
 * our effects or of a file on the server, and a file of one's own.
 */
import { chooseFile } from '../../ui/files.js';
import { current as language, t } from '../../ui/i18n.js';
import { ownEffects } from '../../own/effects.js';
import { freeName, titleOf } from '../../ui/names.js';
import { fromServer } from '../../sandbox/program-file.js';
import { LARGEST } from '../../own/code-links.js';
import { titled } from './source.js';
import { fileOf, standingAlone } from './standing-alone.js';

/** What a new effect begins with. */
const NEW_TEXT = `import { paintBy, shade } from 'magic-fairy-tree';

export default {
  title: '@',
  defaults: { warm: [255, 90, 8] },
  colors(time, settings) {
    return paintBy(settings, (height) => shade(settings.warm, 0.1 + 0.5 * height));
  },
};
`;

/** `readFile(name)` gives a file of ours with its comments in the language of the page, `begin(work)` starts with a
 * new work, and `ownFiles()` are the files of the server (`effects` in the state). */
export function openWays({ said, readFile, begin, ownFiles }) {
  /** Another one of these: with a number if there is one of this name already. */
  function beginCopy(title, text) {
    const name = freeName(
      title,
      ownEffects().map(one => one.name),
    );
    begin({ name, trusted: true, text: name === title ? text : titled(text, name, language()) });
  }
  return {
    /** A small one that works. */
    blank() {
      const title = t('lab.unnamed').replace(/'/g, '’');
      begin({ name: '', trusted: true, text: NEW_TEXT.replace('@', title) });
    },
    async example(name) {
      beginCopy(t(`code.examples.${name}.title`), await readFile(`effects/examples/${name}.js`));
    },
    /** One of our own effects, as a file that stands alone. */
    async inside(id) {
      const [file, english] = await Promise.all([fileOf(id, fromServer), import('../../../shared/locales/en/effects.js')]);
      const title = { en: english.default[id].title, [language()]: titleOf(id) };
      const builtOn = other => t('code.from_effect', { name: titleOf(other) });
      beginCopy(titleOf(id), await standingAlone(id, file, { read: fromServer, title, builtOn }));
    },
    /** A copy of a file on the server: this page cannot write there. */
    async ownFile(id) {
      const { version, file } = ownFiles().find(one => one.id === id);
      const answer = await fetch(`own-effects/${version}/${file}`);
      if (!answer.ok) throw new Error(`${file}: ${answer.status}`);
      beginCopy(titleOf(id), await answer.text());
      said.putNote('code.file_copy', { file });
    },
    /** A file of the reader's, perhaps from a stranger. */
    openFile() {
      chooseFile('.js,text/javascript', async file => {
        if (file.size > LARGEST) return said.say(t('code.file_large'));
        const text = (await file.text()).replace(/^\uFEFF/, '').replaceAll('\r', '');
        begin({ name: file.name.replace(/\.js$/, ''), text, trusted: false });
      });
    },
  };
}
