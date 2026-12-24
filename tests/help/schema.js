/* Whether a value is what a schema says, for the part of JSON Schema (2020-12) that the web API uses
 * (server/api/schemas). Only for the tests. A word it does not know is an error, so no schema can ask for something
 * that nobody looks at; neither can one for which Ajv would complain in its strict mode, because it says nothing
 * about the type it means. */

/** They say something to people, and nothing about the value. */
const NOTES = new Set(['title', 'description', 'examples', 'default', 'format']);
const isObject = value => typeof value === 'object' && value !== null && !Array.isArray(value);
const IS = {
  null: value => value === null,
  boolean: value => typeof value === 'boolean',
  integer: Number.isInteger,
  number: Number.isFinite,
  string: value => typeof value === 'string',
  array: Array.isArray,
  object: isObject,
};
const isSame = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const letters = text => [...text].length;

/** Words about one type of value: { word: [the types, whether the value is as wanted] }. */
const RULES = {
  minimum: [['number', 'integer'], (value, wanted) => value >= wanted],
  maximum: [['number', 'integer'], (value, wanted) => value <= wanted],
  minLength: [['string'], (value, wanted) => letters(value) >= wanted],
  maxLength: [['string'], (value, wanted) => letters(value) <= wanted],
  pattern: [['string'], (value, wanted) => new RegExp(wanted, 'u').test(value)],
  minItems: [['array'], (value, wanted) => value.length >= wanted],
  maxItems: [['array'], (value, wanted) => value.length <= wanted],
};

/**
 * `root` is the document that a `$ref` ('#/components/...') leads into. Returns mistakesIn(value, schema): what is
 * wrong, as texts such as 'show.id: 5 is not string'; none if all is well. What an object has and its schema does
 * not mention is a mistake, too, unless that says nothing about what is in it, or has `additionalProperties`: so
 * nothing is answered that nobody has described.
 */
export function openChecker(root = {}) {
  const schemaAt = ref => ref.slice(2).split('/').reduce((at, name) => at[name], root);

  function insideObject(value, { required = [], properties, additionalProperties = !properties }, place) {
    const at = name => (place ? `${place}.${name}` : name);
    const missing = required.filter(name => !Object.hasOwn(value, name)).map(name => `${at(name)}: is missing`);
    const wrong = Object.entries(value).flatMap(([name, one]) => {
      if (Object.hasOwn(properties ?? {}, name)) return look(one, properties[name], at(name));
      if (additionalProperties === false) return [`${at(name)}: is not known`];
      return additionalProperties === true ? [] : look(one, additionalProperties, at(name));
    });
    return [...missing, ...wrong];
  }
  function look(value, schema, place) {
    const { $ref, anyOf, type, enum: words, const: only, items, required, properties, additionalProperties, ...others } = schema;
    if ($ref) return look(value, schemaAt($ref), place);
    if (anyOf) {
      const tries = anyOf.map(one => look(value, one, place));
      return tries.some(mistakes => !mistakes.length) ? [] : tries.toSorted((a, b) => a.length - b.length)[0];
    }
    const says = what => [`${place || 'it'}: ${JSON.stringify(value)?.slice(0, 80)} ${what}`];
    const types = [type].flat();
    if (!types.some(one => IS[one](value))) return says(`is not ${types.join(' or ')}`);
    if (words && !words.some(one => isSame(one, value))) return says(`is none of ${words.join(', ')}`);
    if (Object.hasOwn(schema, 'const') && !isSame(only, value)) return says(`is not ${only}`);
    const broken = Object.entries(others).filter(([word, wanted]) => {
      if (NOTES.has(word)) return false;
      const [about, isFine] = RULES[word] ?? [[]];
      if (!about.some(one => types.includes(one))) throw new Error(`${place}: "${word}" says nothing about ${types}`);
      return value !== null && !isFine(value, wanted);
    });
    if (broken.length) return says(`breaks ${broken.map(rule => rule.join(' ')).join(', ')}`);
    if (Array.isArray(value)) return items ? value.flatMap((one, i) => look(one, items, `${place}[${i}]`)) : [];
    return isObject(value) ? insideObject(value, schema, place) : [];
  }
  return (value, schema) => look(value, schema, '');
}
