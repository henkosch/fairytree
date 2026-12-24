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
/** Whatever the page posts gets the answer `answerWith`, [status, body], if there is one. */
const ANSWERS = `{
  const { fetch } = window;
  window.fetch = async (address, options) => {
    if (!window.answerWith || options?.method !== 'POST') return fetch(address, options);
    const [status, body] = window.answerWith;
    return new Response(JSON.stringify(body), { status });
  };
}`;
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

      // What goes wrong is said as it is, and not that the file is to blame.
      await page.run(ANSWERS);
      for (const [status, error, words] of [
        [500, 'failed', 'Something went wrong in the program'],
        [409, 'nothing to undo', 'nothing to go back to'],
        [409, 'the lights are not played from here', 'not run by this computer'],
        [507, 'not saved', 'could not be saved'],
      ]) {
        await page.run(`window.answerWith = [${status}, { error: '${error}' }]`);
        for (let taps = 0; taps < 2; taps++) await page.run(press('undo'));
        await page.wait(`${TEXT}.includes('${words}')`);
        assert.ok(await page.run(`!${TEXT}.includes('not a file with')`), words);
      }
      const about = { saved: '2026-12-23T17:00:00Z', version: '1', trees: 1, strings: 0, leds: 0 };
      const obstacle = { part: 'strings', name: 'Porch', reason: 'string 1: unknown kind of lights' };
      await page.run(`window.answerWith = [200, ${JSON.stringify({ ...about, no_way_back: obstacle })}]`);
      await page.run(choose(file));
      await page.wait(`${TEXT}.includes('This cannot be undone') && ${TEXT}.includes('strings (Porch)')`);
      assert.ok(await page.run(`!${TEXT}.includes('you can go back to it')`));
      await page.run('window.answerWith = null');
      await page.run(press('Cancel'));

      await page.run(press('undo'));
      assert.equal((await tree.state()).brightness, 100, 'it asks once more');
      await page.run(press('undo'));
      await page.wait(`${TEXT}.includes('as they were before the restore')`);
      assert.equal((await tree.state()).brightness, 40);
      // What the browser says about the two requests that were refused on purpose is no mistake of the page.
      assert.deepEqual(
        page.errors.filter(error => !/3D|WebGL|settings-backup\/(?:check|undo)/.test(error)),
        [],
      );
    },
    { home: tree.url },
  );
  await stop(tree.server);
});

test('two people at it: "undo" never takes what somebody else has restored since', HOW, async () => {
  const home = await start();
  await home.playing();
  const file = await home.get('settings-backup'), restore = brightness => (
    home.post('settings-backup/restore', { ...file, trees: [{ ...file.trees[0], brightness }] })
  );
  await restore(30);
  await withChrome(
    async open => {
      const pages = [await open('./', PHONE), await open('./', PHONE)];
      for (const page of pages) {
        await page.wait(PAGE_IS_READY);
        for (const step of openTool('settings', 'preferences.backup')) await page.run(step);
        await page.wait(`${TEXT}.includes('Undo the restore')`);
      }
      const undo = async page => {
        for (let taps = 0; taps < 2; taps++) await page.run(press('undo'));
      };
      const [first, second] = pages, brightness = async () => (await home.state()).brightness;
      await restore(40);
      await undo(second);
      await second.wait(`${TEXT}.includes('Other settings were restored meanwhile')`);
      assert.equal(await brightness(), 40, 'nothing was undone');
      // Now it shows what there is, so that can be undone.
      await undo(second);
      await second.wait(`${TEXT}.includes('as they were before the restore')`);
      assert.equal(await brightness(), 30);
      await undo(first);
      await first.wait(`${TEXT}.includes('Other settings were restored meanwhile')`);
      assert.equal(await brightness(), 30);
    },
    { home: home.url },
  );
  await stop(home.server);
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
