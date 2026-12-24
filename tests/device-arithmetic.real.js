/* The firmware for the Voice PE cannot be run here, but its arithmetic can: bands.h is plain
 * C++. Whatever compiler this computer has makes a small program of it, which hears the
 * same made-up songs as the pretended device of the other tests, and has to say the
 * same. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import { ballad, noise, song } from '../tools/lib/made-up-song.js';
import { readSound } from '../server/sound-port.js';
import { openOurs } from './help/pretended-device.js';

const HEADER = path.join(import.meta.dirname, '..', 'packaging', 'voice-pe', 'esphome', 'tree_music');
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-bands-'));
after(() => fs.rmSync(folder, { recursive: true, force: true }));

/** Reads samples of 16 bits, and writes a packet for every 320 of them. */
const PROGRAM = `
#include "bands.h"
#include <cstdio>
#ifdef _WIN32
#include <fcntl.h>
#include <io.h>
#endif
int main() {
#ifdef _WIN32
  _setmode(_fileno(stdin), _O_BINARY);
  _setmode(_fileno(stdout), _O_BINARY);
#endif
  static esphome::tree_music::Bands bands;
  int16_t samples[esphome::tree_music::STEP];
  uint8_t packet[esphome::tree_music::PACKET_SIZE];
  bands.set_name("0a1b2c");
  while (std::fread(samples, sizeof(int16_t), esphome::tree_music::STEP, stdin) == esphome::tree_music::STEP) {
    bands.take(samples, packet);
    std::fwrite(packet, 1, sizeof(packet), stdout);
  }
}
`;
/** Microsoft's compiler wants to be led to its own headers first. */
function findVisualStudio() {
  if (process.platform !== 'win32') return null;
  const finder = 'C:/Program Files (x86)/Microsoft Visual Studio/Installer/vswhere.exe';
  if (!fs.existsSync(finder)) return null;
  const { stdout } = spawnSync(finder, ['-latest', '-products', '*', '-property', 'installationPath'], { encoding: 'utf8' });
  const setUp = path.join(stdout.trim(), 'VC', 'Auxiliary', 'Build', 'vcvars64.bat');
  return fs.existsSync(setUp) ? setUp : null;
}
/** Returns the program, or null if there is no compiler. */
function compile() {
  const source = path.join(folder, 'bands.cpp');
  const program = path.join(folder, 'bands.exe');
  fs.writeFileSync(source, PROGRAM);
  const fits = ({ status, stdout, stderr }) => assert.equal(status, 0, `${stdout}${stderr}`);
  for (const compiler of ['g++', 'clang++']) {
    if (spawnSync(compiler, ['--version']).error) continue;
    const options = ['-std=c++17', '-O2', '-Wall', '-Wextra', '-Werror', `-I${HEADER}`, source, '-o', program];
    fits(spawnSync(compiler, options, { encoding: 'utf8' }));
    return program;
  }
  const setUp = findVisualStudio();
  if (!setUp) return null;
  const script = path.join(folder, 'compile.bat');
  const command = `cl /nologo /std:c++17 /O2 /W4 /WX /EHsc /I"${HEADER}" "${source}" /Fe"${program}"`;
  fs.writeFileSync(script, `@call "${setUp}" >nul\r\n@cd /d "${folder}"\r\n@${command}\r\n`);
  fits(spawnSync('cmd.exe', ['/d', '/c', script], { encoding: 'utf8' }));
  return program;
}

const program = compile();
const RATE = 16000;
const SECONDS = 8;

test('the firmware works out the same as the pretended device', { skip: !program && 'there is no C++ compiler here' }, () => {
  const sounds = {
    'a song': song({ bpm: 120 }),
    'a quiet ballad': ballad({ loud: 0.02 }),
    noise: noise({ loud: 0.1 }),
    'as loud as can be': time => 2 * Math.sin(700 * time),
  };
  for (const [name, sound] of Object.entries(sounds)) {
    const samples = Int16Array.from({ length: RATE * SECONDS }, (_, i) =>
      Math.round(32767 * Math.max(-1, Math.min(1, sound(i / RATE)))),
    );
    const { stdout, status } = spawnSync(program, [], { input: Buffer.from(samples.buffer), maxBuffer: 1e7 });
    assert.equal(status, 0);
    const device = openOurs(sound, { name: '0a1b2c' });
    assert.equal(stdout.length, 44 * SECONDS * 50, name);
    for (let at = 0; at < stdout.length; at += 44) {
      const [theirs, ours] = [stdout.subarray(at, at + 44), device.next()];
      const second = (at / 44 / 50).toFixed(2);
      assert.equal(theirs.subarray(0, 8).toString('hex'), ours.subarray(0, 8).toString('hex'));
      assert.equal(readSound(theirs).name, '0a1b2c');
      assert.equal(theirs.subarray(34).toString('hex'), ours.subarray(34).toString('hex'));
      assert.deepEqual([theirs[16], theirs[17], theirs.toString('latin1', 34, 36)], [ours[16], ours[17], 'MT'], `${name}, ${second}`);
      for (let band = 18; band < 34; band++) {
        assert.ok(Math.abs(theirs[band] - ours[band]) <= 1, `${name}, second ${second}, band ${band - 18}: ${theirs[band]}, ${ours[band]}`);
      }
      for (const number of [8, 12]) {
        assert.ok(Math.abs(theirs.readFloatLE(number) - ours.readFloatLE(number)) < 0.5, `${name}, second ${second}`);
      }
    }
  }
});
