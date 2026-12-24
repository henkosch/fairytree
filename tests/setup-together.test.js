/* Two pages set up lights at the same time (server/trees/setup.js). The player takes its time to look at the settings,
 * and whoever is later has to hear of what the other one did meanwhile. */
import assert from 'node:assert/strict';
import dns from 'node:dns/promises';
import test from 'node:test';
import { openSetup } from '../server/trees/setup.js';
import { sameLights } from '../shared/same-lights.js';

const LAMP = { name: '', driver: 'pretended', address: '169.254.2.1', id: 'one', leds: 50 };
const OTHER = { ...LAMP, address: '169.254.2.2', id: 'two' };
/** Trees with these strings, { id: [string] }, and what the player was asked. */
function home(hung) {
  const checked = [];
  const player = {
    listDrivers: async () => [{ id: 'pretended', settings: ['address', 'id', 'leds'].map(key => ({ key })) }],
    availableDrivers: async () => ({ pretended: true }),
    async checkString(string) {
      checked.push(string.id);
      await new Promise(done => setTimeout(done, 20));
      return null;
    },
    findOverlaps: async strings => strings.map(() => []),
  };
  const setupOf = id => openSetup({
    id,
    player,
    strings: () => hung[id],
    layout: () => null,
    isPlayed: () => true,
    elsewhere: string => Object.keys(hung).find(other => other !== id && hung[other].some(one => sameLights(one, string))),
    onOtherTrees: () => Object.keys(hung).filter(other => other !== id).map(other => ({ id: other, strings: hung[other] })),
    async hang(strings) {
      for (const other of Object.keys(hung)) hung[other] = hung[other].filter(one => !strings.some(string => sameLights(one, string)));
      hung[id] = strings;
    },
  });
  return { hung, checked, setups: Object.fromEntries(Object.keys(hung).map(id => [id, setupOf(id)])) };
}
async function save(setup, strings) {
  const { revision } = await setup.look();
  return setup.save({ revision, strings });
}

test('the same lights on two trees at once: the second page is asked whether they are to move', async () => {
  const { hung, setups } = home({ 1: [OTHER], 2: [{ ...OTHER, id: 'three', address: '169.254.2.3' }] });
  const [first, second] = await Promise.allSettled([save(setups[1], [LAMP]), save(setups[2], [LAMP])]);
  assert.equal(first.status, 'fulfilled');
  assert.deepEqual([second.reason?.status, second.reason?.more.key, second.reason?.more.tree], [400, 'elsewhere', '1']);
  assert.deepEqual([hung[1], hung[2].length], [[LAMP], 1]);
  await save(setups[2], [{ ...LAMP, move: true }]);
  assert.deepEqual(hung, { 1: [], 2: [LAMP] });
});

test('whoever sets up one tree does not have the lights of the others opened', async () => {
  const { setups, checked } = home({ 1: [LAMP], 2: [OTHER] });
  await save(setups[1], [{ ...LAMP, name: 'Low' }]);
  assert.deepEqual(checked, ['one']);
});

test('a search under a name asks at the address that was looked at, however often the name is asked for', async t => {
  const leadsTo = ['169.254.2.1', '192.0.2.1'], asked = [];
  t.mock.method(dns, 'lookup', async () => ({ address: leadsTo.shift() }));
  const player = {
    async searchLights({ address }) {
      asked.push(address);
      return { found: [{ ...LAMP, address }], port_taken: false };
    },
  };
  const setup = openSetup({ player, isPlayed: () => true, elsewhere: () => null });
  const { found } = await setup.search('tree.lan');
  assert.deepEqual([asked, found[0].address], [['169.254.2.1'], '169.254.2.1']);
  await assert.rejects(setup.search('tree.lan'), { status: 400 }, 'now it leads out of the home');
  await assert.rejects(setup.search('tree.example.com'), { status: 400 });
  assert.equal(asked.length, 1);
});
