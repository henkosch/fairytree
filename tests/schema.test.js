/* The checker for schemas, on small ones: one that never finds anything would let everything through. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { openChecker } from './help/schema.js';

const number = { type: 'number' };
/** A schema, what fits it, and what does not. */
const CASES = [
  [{ type: 'integer', minimum: 5, maximum: 100 }, [5, 100], [4, 101, 5.5, '5', null, NaN]],
  [{ type: ['string', 'null'], maxLength: 3 }, ['', 'abc', '🎄🎄🎄', null], [0, false, undefined, 'abcd']],
  [{ type: 'integer', enum: [10, 20] }, [10], ['10', 0]],
  [{ type: 'boolean', const: true }, [true], [1, false]],
  [{ type: 'string', pattern: '^\\d+$' }, ['12'], [12, '1a', '']],
  [{ type: 'array', items: number, minItems: 1, maxItems: 2 }, [[1], [1, 2]], [[], [1, 2, 3], ['1'], {}]],
  [{ type: 'object', required: ['a'], properties: { a: number } }, [{ a: 1 }], [{}, { a: '1' }, { a: 1, b: 2 }, [], null]],
  [{ type: 'object', additionalProperties: number }, [{}, { b: 1 }], [{ b: 'x' }]],
  [{ type: 'object' }, [{ b: 'x' }], []],
  [{ type: 'array' }, [['x', 1]], ['x']],
  [{ anyOf: [{ type: 'null' }, { type: 'number', minimum: 1 }] }, [null, 1], [0, 'x']],
];

test('every word of a schema is looked at', () => {
  const mistakesIn = openChecker();
  for (const [schema, fine, wrong] of CASES) {
    for (const value of fine) assert.deepEqual(mistakesIn(value, schema), [], JSON.stringify([schema, value]));
    for (const value of wrong) assert.equal(mistakesIn(value, schema).length, 1, JSON.stringify([schema, value]));
  }
  assert.throws(() => mistakesIn(5, { type: 'integer', multipleOf: 2 }), /multipleOf/);
  assert.throws(() => mistakesIn('5', { type: 'string', minimum: 2 }), /says nothing about string/);
});

test('it says where the mistake is, also in a schema that is used in several places', () => {
  const Lamp = { type: 'object', required: ['leds'], properties: { leds: { type: 'integer' } } };
  const mistakesIn = openChecker({ components: { schemas: { Lamp } } });
  const lamps = { type: 'array', items: { $ref: '#/components/schemas/Lamp' } };
  const found = mistakesIn({ lamps: [{ leds: 1 }, { leds: 'x' }, {}] }, { type: 'object', properties: { lamps } });
  assert.deepEqual(found, ['lamps[1].leds: "x" is not integer', 'lamps[2].leds: is missing']);
});
