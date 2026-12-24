/* The texts of the editor without a page: englishText('code.wrong.loop'), as t() of frontend/ui/i18n.js. */
import code from '../../shared/locales/en/code.js';
import own from '../../shared/locales/en/own.js';

const FILES = { code, own };
const find = key => key.split('.').reduce((inside, name) => inside?.[name], FILES);

export const hasText = key => typeof find(key) === 'string';
export function englishText(key, values = {}) {
  return find(key).replace(/\{(\w+)\}/g, (all, name) => values[name] ?? all);
}
