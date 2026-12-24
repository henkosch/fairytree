#!/usr/bin/env node
/* Changes the tree from the command line, through the running server.
 *
 *   node tools/show.js list
 *   node tools/show.js NAME [--port 8765]     an effect, or the id of a profile (p-...)
 *   node tools/show.js off
 */
import { parseArgs } from 'node:util';
import { shows } from '../effects/engine/catalogue/catalogue.js';

const {
  values: { port },
  positionals: [name],
} = parseArgs({ allowPositionals: true, options: { port: { type: 'string', default: '8765' } } });

if (name === 'list')
  console.log(
    shows()
      .map(s => s.id)
      .join('\n'),
  );
else if (!name) {
  console.error('node tools/show.js list | NAME | off');
  process.exitCode = 2;
} else {
  try {
    const answer = await fetch(`http://localhost:${port}/api/show`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: name === 'off' ? null : name }),
    });
    if (!answer.ok) throw new Error((await answer.json()).error);
  } catch (e) {
    console.error(e.cause ? `no server on port ${port}` : e.message);
    process.exitCode = 1;
  }
}
