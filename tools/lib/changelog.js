/* The list of changes as Home Assistant shows it when it offers an update: made from
 * CHANGELOG.md, so there is only one to write.
 *
 * Home Assistant reads it from the main branch, where the program that somebody gets is
 * the last released one. So a version that says "not released yet" in place of its date
 * is left out. It looks for a heading with nothing but the number, to show only what is
 * new since the version in use
 * (async_release_notes in homeassistant/components/hassio/update.py of its core). And it
 * shows the text elsewhere, so every link needs its whole address.
 */
const ADDRESS = 'https://github.com/henkosch/magic-fairy-tree/blob/main/';

export function forHomeAssistant(changelog) {
  const [title, ...versions] = changelog.replaceAll('\r\n', '\n').split(/^(?=## )/m);
  const released = versions.filter(text => !/^## .*(?:not released yet|unreleased)/i.test(text));
  return [title, ...released]
    .join('')
    .replace(/^## (\S+) \((.+)\)$/gm, '## $1\n\n$2')
    .replace(/\]\((?![a-z]+:)([^)\s]+)\)/g, `](${ADDRESS}$1)`);
}
