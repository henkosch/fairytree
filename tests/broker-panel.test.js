/* What somebody types into the panel of Home Assistant, as the server gets it. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { addressIn, portFor, toSend } from '../frontend/panels/homeassistant/typed.js';

test('an address may be copied with everything around it', () => {
  assert.deepEqual(addressIn(' 192.0.2.10 '), { address: '192.0.2.10' });
  assert.deepEqual(addressIn('mqtt://broker.lan:1884/'), { address: 'broker.lan', port: 1884 });
  assert.deepEqual(addressIn('broker.lan:1884'), { address: 'broker.lan', port: 1884 });
  assert.deepEqual(addressIn('http://homeassistant.local:8123/lovelace/0'), { address: 'homeassistant.local' });
  assert.deepEqual(addressIn('2001:db8::10'), { address: '2001:db8::10' });
  assert.deepEqual(addressIn('mqtt://[2001:db8::10]:1884'), { address: '2001:db8::10', port: 1884 });
  assert.deepEqual(addressIn(''), { address: '' });
});

test('the usual port follows the encryption, one of somebody’s own stays', () => {
  assert.deepEqual([portFor(true, 1883), portFor(false, 8883), portFor(true, 1884)], [8883, 1883, 1884]);
});

test('the password is only sent when it was typed, and taken away with the name', () => {
  const form = { address: 'broker.lan', port: '1883', tls: false, name: ' fairy ', password: '', language: 'hu' };
  const place = { address: 'broker.lan', port: 1883, tls: false };
  const sent = { on: true, automatic: false, ...place, name: 'fairy', language: 'hu' };
  assert.deepEqual(toSend(form), sent);
  assert.deepEqual(toSend({ ...form, password: ' with spaces ' }), { ...sent, password: ' with spaces ' });
  assert.deepEqual(toSend({ ...form, name: '' }), { ...sent, name: '', password: null });
  assert.deepEqual(toSend({ ...form, address: 'broker.lan:1884' }).port, 1884);
});
