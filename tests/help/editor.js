/* For the tests of the effect editor: our files as it reads them, and its changes to a text. */
import fs from 'node:fs';
import path from 'node:path';
import { EXAMPLES, LESSONS } from '../../web/app/panels/code/lists.js';
import { patched } from '../../web/app/panels/code/source.js';

const ROOT = path.join(import.meta.dirname, '..', '..');
/** The text of a file of web/. */
export const readWeb = async name => fs.readFileSync(path.join(ROOT, 'web', name), 'utf8').replaceAll('\r', '');
export const namesIn = folder => fs.readdirSync(path.join(ROOT, 'web', folder)).sort();
export const GUIDE = fs.readFileSync(path.join(ROOT, 'AGENTS.md'), 'utf8').replaceAll('\r', '');

export const lessonFile = step => `effects/lessons/${step}.js`;
export const STEPS = Array.from({ length: LESSONS }, (_, i) => i + 1);
export const exampleFile = name => `effects/examples/${name}.js`;
/** All texts somebody reads in the editor to learn from. */
export const TEACHING = [...EXAMPLES.map(exampleFile), ...STEPS.map(lessonFile)];

/** A text after the changes the editor would make: one, a list of them, or none. */
export const changed = (text, changes) => (changes ? patched(text, [changes].flat()) : text);
