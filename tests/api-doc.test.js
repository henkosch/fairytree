/* The description of the web API is held to the code: the schemas (server/api/schemas) have the requests that there
 * are, their examples are what they say, and docs/api/openapi.json is made of them. What the server really answers
 * is compared with it in api-doc.real.js. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { document, examplesOf, meant, mistakesIn, requests } from './help/api-doc.js';
import { openWeb } from './help/web.js';
import { HEALTH } from '../server/api/guard.js';
import * as schemas from '../server/api/schemas/index.js';
import { openApiOf } from '../tools/lib/openapi.js';

const { version } = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '..', 'package.json'), 'utf8'));

/** Calls look(thing, place) for every object in `thing`. */
function lookAtAll(look, thing, place = '') {
  if (!thing || typeof thing !== 'object') return;
  look(thing, place);
  for (const [key, inside] of Object.entries(thing)) lookAtAll(look, inside, `${place}/${key}`);
}

test('openapi.json is made of the schemas as they are now', () => {
  const now = JSON.parse(JSON.stringify(openApiOf(version)));
  assert.deepEqual(document, now, '`npm run api-docs` writes it anew');
});

test('every request with a schema has a route; one without a schema does not get in', async t => {
  const { web } = await openWeb(t);
  const isThere = request => {
    const [method, url] = request.split(' ');
    return web.hasRoute({ method, url });
  };
  // This one is answered before anybody looks for a route (server/api/web-server.js).
  assert.deepEqual(Object.keys(schemas.requests).filter(request => !isThere(request)), [`GET ${HEALTH}`]);
  await assert.rejects(openWeb(t, { also: api => api.get('/nobody', () => null) }), /GET \/api\/nobody has no schema/);
});

test('every example is what its schema says', () => {
  let looked = 0;
  function check(example, schema, place) {
    assert.deepEqual(mistakesIn(example, schema), [], place);
    looked++;
  }
  for (const [name, schema] of Object.entries(document.components.schemas)) {
    for (const example of schema.examples ?? []) check(example, schema, name);
  }
  lookAtAll((thing, place) => {
    if (thing.schema) for (const example of examplesOf(thing)) check(example, thing.schema, place);
  }, document.paths);
  assert.ok(looked > 100, `only ${looked}`);
});

/** A schema, and all that are in it. */
function schemasIn(schema) {
  const { properties = {}, items, anyOf = [], additionalProperties, content = {} } = schema;
  const inside = [...Object.values(properties), items, ...anyOf, additionalProperties, ...Object.values(content).map(one => one.schema)];
  return [schema, ...inside.filter(one => typeof one === 'object').flatMap(schemasIn)];
}
const ALL = Object.values(schemas.requests)
  .flatMap(({ querystring, headers, body, response }) => [querystring, headers, body, ...Object.values(response)])
  .concat(schemas.shared)
  .filter(Boolean)
  .flatMap(schemasIn);

test('no schema is missing or left over, and every field has a word about it', () => {
  const shared = Object.fromEntries(schemas.shared.map(({ $id, ...schema }) => [`${$id}#`, schema]));
  const used = new Set(ALL.map(({ $ref }) => $ref).filter(Boolean));
  assert.deepEqual([...used].sort(), Object.keys(shared).sort());
  for (const { properties = {} } of ALL) {
    for (const [name, field] of Object.entries(properties)) assert.ok(field.description ?? shared[field.$ref]?.description, name);
  }
});

test('the schemas say what Ajv wants to hear in its strict mode', () => {
  for (const { type, required = [], properties = {} } of ALL) {
    const isUnion = Array.isArray(type) && (type.length > 2 || !type.includes('null'));
    assert.ok(!isUnion, `anyOf in place of ${type}`);
    for (const name of required) assert.ok(Object.hasOwn(properties, name), `${name} is required and not described`);
  }
});

test('every request has a name, a group, a word about each answer, and something to try it with', () => {
  const ids = requests.map(({ about }) => about.operationId);
  assert.equal(new Set(ids).size, ids.length);
  const tags = document.tags.map(({ name }) => name);
  assert.deepEqual([...new Set(requests.flatMap(({ about }) => about.tags))], tags, 'the groups, in their order');
  for (const { name, about } of requests) {
    assert.ok(about.summary, name);
    for (const [status, response] of Object.entries(about.responses)) assert.ok(response.description, `${name} ${status}`);
    for (const kept of Object.values(about.requestBody?.content ?? {})) {
      const hasExample = examplesOf(kept).length || meant(kept.schema).examples;
      assert.ok(hasExample || kept.schema.format === 'binary', `${name}: no example`);
    }
  }
});
