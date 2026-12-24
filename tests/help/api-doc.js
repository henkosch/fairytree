/* The description of the web API, docs/api/openapi.json, for the tests: its requests, and what checks them. */
import fs from 'node:fs';
import path from 'node:path';
import { openChecker } from './schema.js';

export const document = JSON.parse(
  fs.readFileSync(path.join(import.meta.dirname, '..', '..', 'docs', 'api', 'openapi.json'), 'utf8'),
);
/** What is wrong with a value, by a schema of the document (schema.js). */
export const mistakesIn = openChecker(document);
/** What a `$ref` stands for, or the thing itself. */
export const meant = ({ $ref, ...thing }) => ($ref ? document.components.schemas[$ref.split('/').at(-1)] : thing);

/** Every request: { method, address, name ('POST /api/show'), about }, `about` as in the document. */
export const requests = Object.entries(document.paths).flatMap(([address, methods]) =>
  Object.entries(methods).map(([method, about]) => ({
    method: method.toUpperCase(),
    address,
    name: `${method.toUpperCase()} ${address}`,
    about,
  })),
);
/** The examples beside a schema: `example`, or the values of `examples`. */
export const examplesOf = ({ example, examples = {} }) => [
  ...(example === undefined ? [] : [example]),
  ...Object.values(examples).map(one => one.value),
];
