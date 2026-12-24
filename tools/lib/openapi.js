/* Makes the OpenAPI document of the web API from its schemas (server/api/schemas), by the same rules as the plugin
 * @fastify/swagger: they are written the way it reads them. */
import { aboutApi, requests, shared } from '../../server/api/schemas/index.js';

/** 'State#' is '#/components/schemas/State' there. The word for a refusal is only for the server: here it stands with the
 * answers. */
function withPlaces(value) {
  if (Array.isArray(value)) return value.map(withPlaces);
  if (!value || typeof value !== 'object') return value;
  const all = Object.entries(value).map(([key, one]) => [key, withPlaces(one)]);
  const { $ref, refusal, ...rest } = Object.fromEntries(all);
  return typeof $ref === 'string' ? { $ref: $ref.replace(/^(.+)#$/, '#/components/schemas/$1'), ...rest } : { ...rest };
}
/** One example stands by itself, several have names: those of errors are the errors. */
function namedExamples(examples = []) {
  if (examples.length < 2) return examples.length ? { example: examples[0] } : {};
  return { examples: Object.fromEntries(examples.map((value, i) => [value?.error ?? `example${i + 1}`, { value }])) };
}
/** What stands beside a schema in OpenAPI, and is written into it here. */
const beside = ({ examples, ...schema }) => ({ schema, ...namedExamples(examples) });
const contentOf = content => Object.fromEntries(Object.entries(content).map(([type, { schema }]) => [type, beside(schema)]));

const parametersIn = (place, { required = [], properties } = {}) =>
  Object.entries(properties ?? {}).map(([name, { description, ...schema }]) => (
    { name, in: place, ...(required.includes(name) && { required: true }), description, ...beside(schema) }
  ));
function requestBody({ description, content, ...schema }) {
  if (content) return { required: true, ...(description && { description }), content: contentOf(content) };
  // Without a body it is as if it were {}.
  const isNeeded = schema.required || schema.$ref;
  return { ...(isNeeded && { required: true }), content: contentOf({ 'application/json': { schema } }) };
}
function responseOf({ description, headers, content, ...schema }) {
  const named = Object.entries(headers ?? {}).map(([name, { description: what, ...rest }]) => [name, { description: what, ...beside(rest) }]);
  const isEmpty = schema.type === 'null';
  return {
    description,
    ...(headers && { headers: Object.fromEntries(named) }),
    ...(!isEmpty && { content: contentOf(content ?? { 'application/json': { schema } }) }),
  };
}
function operationOf({ querystring, headers, body, response, ...about }) {
  const parameters = [...parametersIn('query', querystring), ...parametersIn('header', headers)];
  return {
    ...about,
    ...(parameters.length && { parameters }),
    ...(body && { requestBody: requestBody(body) }),
    responses: Object.fromEntries(Object.entries(response).map(([status, one]) => [status, responseOf(one)])),
  };
}

/** The whole document. */
export function openApiOf(version) {
  const { components, ...about } = aboutApi(version), paths = {};
  for (const [request, schema] of Object.entries(requests)) {
    const [method, address] = request.split(' ');
    paths[address] = { ...paths[address], [method.toLowerCase()]: operationOf(schema) };
  }
  const schemas = Object.fromEntries(shared.map(({ $id, ...schema }) => [$id, schema]));
  return withPlaces({ ...about, paths, components: { ...components, schemas } });
}

const WIDTH = 120;
/** JSON as people read it: what fits on a line stays on one. `before` is how much of the line is taken already. */
export function written(value, indent = '', before = 0) {
  const line = onOneLine(value);
  if (!value || typeof value !== 'object' || indent.length + before + line.length <= WIDTH) return line;
  const inner = `${indent}  `;
  const [open, close, parts] = Array.isArray(value)
    ? ['[', ']', value.map(one => written(one, inner))]
    : ['{', '}', Object.entries(value).map(([key, one]) => `${JSON.stringify(key)}: ${written(one, inner, key.length + 4)}`)];
  return `${open}\n${parts.map(part => inner + part).join(',\n')}\n${indent}${close}`;
}
function onOneLine(value) {
  if (Array.isArray(value)) return `[${value.map(onOneLine).join(', ')}]`;
  if (!value || typeof value !== 'object') return JSON.stringify(value);
  const parts = Object.entries(value).map(([key, one]) => `${JSON.stringify(key)}: ${onOneLine(one)}`);
  return parts.length ? `{ ${parts.join(', ')} }` : '{}';
}
