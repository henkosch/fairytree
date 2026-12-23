/* Why an effect somebody wrote cannot be used, in our own words: a key of
 * locales/LANGUAGE/own.js and its values, so the page says it in its language.
 * The log, the tools and whoever has no texts get the English sentence. */
import REASONS from '../locales/en/own.js';

export const why = (reason, values = {}) => ({
  reason,
  values,
  message: REASONS[reason].replace(/\{(\w+)\}/g, (all, name) => values[name] ?? all),
});
/** The same as an error to throw; `known` is what why() says. */
export const refusal = (reason, values) => {
  const known = why(reason, values);
  return Object.assign(new Error(known.message), { known });
};
