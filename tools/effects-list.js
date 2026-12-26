#!/usr/bin/env node
/* Writes docs/contracts/effects-list.md: all effects with what one sees and what can be set, for whoever writes a light
 * show and does not have the program, such as an AI in a chat. A test says when it has to be written anew.
 *
 *   npm run effects-list
 */
import fs from 'node:fs';
import path from 'node:path';
import { effectsList } from './lib/effects-list.js';

fs.writeFileSync(path.join(import.meta.dirname, '..', 'docs', 'contracts', 'effects-list.md'), effectsList());
