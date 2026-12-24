/* Writes packaging/homeassistant/CHANGELOG.md, what Home Assistant shows beside an update, from
 * CHANGELOG.md. A test says when it has to be done again.
 *
 *   npm run changelog
 */
import fs from 'node:fs';
import path from 'node:path';
import { forHomeAssistant } from './lib/changelog.js';

const ROOT = path.join(import.meta.dirname, '..');
const text = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8');
fs.writeFileSync(path.join(ROOT, 'packaging', 'homeassistant', 'CHANGELOG.md'), forHomeAssistant(text));
