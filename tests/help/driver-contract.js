/* What every driver must do, whatever its lights: run a driver through this in
 * tests/drivers.real.js. `config` is an entry of strings.json; `there` says
 * whether something answers at its address during the test.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

export function contract(driver, config, { there = true } = {}) {
  test(`driver ${driver.id}`, async t => {
    await t.test('says what it is and what it needs to know', () => {
      assert.match(driver.id, /^[a-z0-9_]+$/);
      const isText = text => typeof text === 'string' || typeof text.en === 'string';
      assert.ok(isText(driver.name));
      for (const s of driver.settings) {
        assert.ok(s.key);
        assert.ok(isText(s.label), `${s.key} has a label, in English at least`);
        if (s.note) assert.ok(isText(s.note), s.key);
        if (s.from !== undefined) assert.ok(s.to > s.from, s.key);
        if (s.preset !== undefined && s.choices) assert.ok(s.choices.includes(s.preset), s.key);
      }
      for (const s of driver.settings)
        if (s.required) assert.ok(config[s.key], `${s.key} is required, so the test must give it`);
      if (driver.help) assert.ok(driver.help.en?.length, 'help is there in English at least');
      for (const steps of Object.values(driver.help ?? {}))
        assert.ok(
          steps.every(step => step && typeof step === 'string'),
          'help is a list of steps',
        );
    });

    await t.test('looks for lights no longer than it is told', async () => {
      const began = performance.now();
      const found = await driver.discover({ timeout: 300, address: config.address });
      assert.ok(performance.now() - began < 1500);
      for (const f of found) {
        assert.ok('id' in f);
        assert.ok(f.name);
        assert.ok('address' in f);
        assert.ok('leds' in f);
      }
    });

    const string = await driver.open(config);
    const frame = new Uint8Array(string.leds * 3);

    await t.test('knows its length and speed', () => {
      assert.ok(Number.isInteger(string.leds));
      assert.ok(string.leds > 0);
      assert.ok(string.fps > 0 && string.fps <= 120);
    });

    await t.test('takes frames without waiting for the lights', async () => {
      await string.start();
      await string.start();
      const before = frame.fill(200).slice();
      const began = performance.now();
      for (let i = 0; i < 30; i++) assert.equal(string.paint(frame), undefined, 'paint returns nothing, not a promise');
      assert.ok(performance.now() - began < 300, '30 frames in under 0.3 s');
      assert.deepEqual(frame, before, 'the frame is left as it was');
      await new Promise(r => setTimeout(r, 100)); // so many at once may drown the next question
    });

    await t.test(
      'corrects colours into a new frame, and black stays black',
      { skip: !string.correct && 'has no correction' },
      () => {
        frame.fill(100);
        const out = string.correct(frame);
        assert.ok(out instanceof Uint8Array && out !== frame);
        assert.equal(out.length, frame.length);
        assert.ok(
          frame.every(v => v === 100),
          'the frame is left as it was',
        );
        assert.ok(string.correct(frame.fill(0)).every(v => v === 0));
      },
    );

    await t.test('says how the lights are, and never throws', async () => {
      const health = await string.health({ timeout: 300 });
      assert.equal(typeof health.ok, 'boolean');
      assert.equal(typeof health.detail, 'string');
      assert.equal(health.ok, there);
      if (driver.silent && health.ok) assert.equal(health.unsure, true, 'lights that never answer say so');
      if (!health.ok) assert.ok(health.detail, 'says why not');
      // What only one process can hold goes to the player's string as JSON.
      if (health.session !== undefined) string.adopt(JSON.parse(JSON.stringify(health.session)));
    });

    await t.test(
      'can be switched off, says so, and shows pictures again after start()',
      { skip: (!string.switchOff || !there) && 'cannot be, or is not there' },
      async () => {
        await string.switchOff();
        await string.switchOff();
        assert.equal((await string.health({ timeout: 300 })).on, false);
        await string.start();
        for (let i = 0; i < 20; i++) {
          string.paint(frame);
          await new Promise(r => setTimeout(r, 40));
        }
        const { on, ready } = await string.health({ timeout: 300 });
        assert.deepEqual([on, ready], [true, true]);
      },
    );

    await t.test(
      'takes a colour of its own in the middle of the pictures, and says which it has if it can',
      { skip: (!string.setOwnColour || !there) && 'has none, or is not there' },
      async () => {
        await string.setOwnColour([20, 8, 1]);
        for (let i = 0; i < 20; i++) {
          string.paint(frame);
          await new Promise(r => setTimeout(r, 40));
        }
        const { own, ready } = await string.health({ timeout: 300 });
        assert.equal(ready, true, 'the pictures are back by themselves');
        if (own !== undefined) assert.deepEqual(own, [20, 8, 1]);
        if (!string.switchOff) return;
        await string.switchOff();
        await string.setOwnColour([8, 3, 1]);
        const { on, own: dark } = await string.health({ timeout: 300 });
        assert.equal(on, false, 'a colour does not switch them on');
        if (dark !== undefined) assert.deepEqual(dark, [8, 3, 1]);
      },
    );

    await t.test('ends cleanly', async () => {
      await string.stop();
      string.close();
    });
  });
}
