/* Saving all settings as a file and restoring them, on the page in a hidden Chrome, on a
 * phone and from the keyboard: what somebody is told and asked, and that nothing
 * happens before they say yes. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { hasChrome, withChrome } from '../tools/lib/chrome.js';
import { PAGE_IS_READY, openTool } from '../tools/lib/in-page.js';
import { start, stop } from './help/run-server.js';

const HOW = { skip: !hasChrome && 'there is no Chrome here (CHROME names its place)', timeout: 120000 };
const PHONE = { width: 390, height: 844, phone: true };

/** The browser's own windows for files stay closed: `savedFiles` are those the page hands out, and `fileToChoose` is what
 * somebody chooses. */
const FILES = `
  window.savedFiles = [];
  const { createObjectURL } = URL;
  URL.createObjectURL = blob => (window.lastBlob = blob, createObjectURL.call(URL, blob));
  HTMLAnchorElement.prototype.click = function () { savedFiles.push({ name: this.download, blob: window.lastBlob }); };
  HTMLInputElement.prototype.click = function () {
    const files = new DataTransfer();
    files.items.add(new File([window.fileToChoose], 'settings.json'));
    this.files = files.files;
    this.dispatchEvent(new Event('change'));
  };`;
const TEXT = `document.querySelector('#toolBox').textContent`;
const FOCUS = `document.activeElement.textContent`;
const KEY = `document.activeElement.dataset.key`;
/** Presses the button with this key, or with these words. */
const press = what => `{
  const all = [...document.querySelectorAll('#toolBox button')];
  const button = all.find(one => one.dataset.key === '${what}' || one.textContent === '${what}');
  button.focus();
  button.click();
}`;
const choose = text => `window.fileToChoose = ${JSON.stringify(text)}; ${press('choose')}`;

test('somebody saves, looks into the file, says no, says yes, and goes back again', HOW, async () => {
  const tree = await start();
  await tree.playing();
  await tree.post('group', { name: 'Evening', shows: ['candles'] });
  await tree.post('tree', { name: 'Porch' });
  await withChrome(
    async open => {
      const page = await open('./', { ...PHONE, before: FILES });
      await page.wait(PAGE_IS_READY);
      for (const step of openTool('settings', 'preferences.backup')) await page.run(step);
      await page.wait(`${TEXT}.includes('Save to a file')`);
      assert.ok(await page.run(`!${TEXT}.includes('Undo the restore')`), 'there is nothing to go back to yet');
      assert.ok(await page.run('document.documentElement.scrollWidth <= innerWidth'), 'nothing is wider than the phone');

      await page.run(press('save'));
      await page.wait(`savedFiles.length === 1 && ${TEXT}.includes('handed to your browser')`);
      assert.equal(await page.run(KEY), 'save', 'the focus stays');
      assert.match(await page.run('savedFiles[0].name'), /^magic-fairy-tree-\d{4}-\d\d-\d\d\.json$/);
      const file = await page.run('savedFiles[0].blob.text()');
      assert.equal(JSON.parse(file).trees.length, 2);

      // Another one: the tree has to be something else now, so that one sees whether it was restored.
      await tree.post('lights', { brightness: 40 });
      await tree.post('tree/remove', { id: '2' });

      await page.run(choose(file));
      await page.wait(`${TEXT}.includes('Restore these settings?')`);
      assert.equal(await page.run(FOCUS), 'Restore these settings?');
      const question = await page.run(TEXT);
      for (const part of ['Christmas trees: 2', 'Groups of your own: 1', 'They replace everything'])
        assert.ok(question.includes(part), question);
      await page.run(press('Cancel'));
      await page.wait(`${TEXT}.includes('Save to a file')`);
      assert.equal(await page.run(KEY), 'choose');
      assert.equal((await tree.state()).brightness, 40, 'no means no');

      for (const [text, word] of [
        ['a picture of a cat', 'not a file with the settings'],
        ['{"a": 1}', 'not a file with the settings'],
        [file.replace('"format": 1', '"format": 7'), 'newer version'],
        [file.replace('"shows"', '"Shows"'), 'favourites and groups'],
        [' '.repeat(10e6 + 1), 'too large'],
      ]) {
        await page.run(choose(text));
        await page.wait(`${TEXT}.includes(${JSON.stringify(word)})`);
      }
      assert.equal((await tree.state()).brightness, 40);

      await page.run(choose(file));
      await page.wait(`${TEXT}.includes('Restore these settings?')`);
      await page.run(press('Yes, replace everything'));
      await page.wait(`${TEXT}.includes('The settings are restored.')`);
      const restored = await tree.state();
      assert.deepEqual([restored.brightness, restored.trees.length], [100, 2]);
      await page.wait(`${TEXT}.includes('Undo the restore')`);

      await page.run(press('undo'));
      assert.equal((await tree.state()).brightness, 100, 'it asks once more');
      await page.run(press('undo'));
      await page.wait(`${TEXT}.includes('as they were before the restore')`);
      assert.equal((await tree.state()).brightness, 40);
      // What the browser says about the two requests that were refused on purpose is no mistake of the page.
      assert.deepEqual(
        page.errors.filter(error => !/3D|WebGL|settings-backup\/check/.test(error)),
        [],
      );
    },
    { home: tree.url },
  );
  await stop(tree.server);
});

test('the online demo says nothing about it', HOW, async () => {
  const tree = await start();
  await withChrome(
    async open => {
      const page = await open('?demo');
      await page.wait(PAGE_IS_READY);
      await page.run(openTool('settings', 'preferences.backup')[0]);
      await page.wait(`!!document.querySelector('#toolBox .rows')`);
      assert.ok(await page.run(`!${TEXT}.includes('Save and restore')`));
    },
    { home: tree.url },
  );
  await stop(tree.server);
});
