/* Makes a small program of C++ with whatever compiler this computer has, for the parts of the
 * Voice PE's firmware that need no Voice PE. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after } from 'node:test';

/** Microsoft's compiler wants to be led to its own headers first. */
function findVisualStudio() {
  if (process.platform !== 'win32') return null;
  const finder = 'C:/Program Files (x86)/Microsoft Visual Studio/Installer/vswhere.exe';
  if (!fs.existsSync(finder)) return null;
  const { stdout } = spawnSync(finder, ['-latest', '-products', '*', '-property', 'installationPath'], { encoding: 'utf8' });
  const setUp = path.join(stdout.trim(), 'VC', 'Auxiliary', 'Build', 'vcvars64.bat');
  return fs.existsSync(setUp) ? setUp : null;
}

/** Returns the program, which is gone after the tests, or null if there is no compiler. `include`: where its headers are. */
export function compile({ name, source: text, include }) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), `tree-${name}-`));
  after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const source = path.join(folder, `${name}.cpp`);
  const program = path.join(folder, `${name}.exe`);
  fs.writeFileSync(source, text);
  const fits = ({ status, stdout, stderr }) => assert.equal(status, 0, `${stdout}${stderr}`);
  for (const compiler of ['g++', 'clang++']) {
    if (spawnSync(compiler, ['--version']).error) continue;
    const options = ['-std=c++17', '-O2', '-Wall', '-Wextra', '-Werror', `-I${include}`, source, '-o', program];
    fits(spawnSync(compiler, options, { encoding: 'utf8' }));
    return program;
  }
  const setUp = findVisualStudio();
  if (!setUp) return null;
  const script = path.join(folder, 'compile.bat');
  const command = `cl /nologo /std:c++17 /O2 /W4 /WX /EHsc /I"${include}" "${source}" /Fe"${program}"`;
  fs.writeFileSync(script, `@call "${setUp}" >nul\r\n@cd /d "${folder}"\r\n@${command}\r\n`);
  fits(spawnSync('cmd.exe', ['/d', '/c', script], { encoding: 'utf8' }));
  return program;
}
