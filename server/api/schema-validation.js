/* Checks what comes in against the schemas (server/api/schemas), and says what is wrong with it.
 * How Fastify asks for that: https://fastify.dev/docs/latest/Reference/Validation-and-Serialization/#validator-compiler */
import Ajv from 'ajv/dist/2020.js';
import { shared } from './schemas/index.js';

/** `refusal` is a word of our own (api/schemas/index.js). A `format` is only for whoever reads. */
const HOW = { schemas: shared, keywords: ['refusal'], validateFormats: false };
/** Nothing in a body is taken for something else: "5" is no number there. In an address everything is a text. */
const ofBody = new Ajv(HOW), ofAddress = new Ajv({ ...HOW, coerceTypes: true });

export const schemaValidator = ({ schema, httpPart }) => (httpPart === 'body' ? ofBody : ofAddress).compile(schema);
/** For a route that checks its body itself, because its answer says more than a schema can: which string it is, or which
 * part of a file. */
export const byItself = { validatorCompiler: () => () => true };

/** The word for what does not fit: that of the field it is in, or of the whole, or else the name of the field. */
export function refusalFor({ validation: [{ instancePath, params }], validationContext }, schema) {
  const { properties = {}, refusal } = schema[validationContext];
  const field = instancePath.split('/')[1] ?? params.missingProperty;
  return properties[field]?.refusal ?? refusal ?? field;
}
