/* The tree and the voice assistant of a Voice PE share a channel of the microphone. When it is
 * whose is plain C++ (turns.h), and is tried here with a chip that is only pretended. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import test from 'node:test';
import { compile } from './help/compile.js';

const FOLDER = path.join(import.meta.dirname, '..', 'packaging', 'voice-pe', 'esphome', 'tree_music');
const PROGRAM = `
#include "turns.h"
#include <cstdio>
#include <cstdlib>
using namespace esphome::tree_music;

struct Trial {
  Turns turns;
  uint32_t now{0xFFFFFF00u};  // the clock of an ESP32 begins again at 0 after 49 days: that is tried, too
  bool is_raw{false};         // what the chip does
  int deaf{0};                // so many times it does not understand
  int writes{0};
  void loop(bool is_for_tree) {
    const Step step = turns.next(is_for_tree, now);
    if (step == Step::WRITE) {
      writes += 1;
      if (deaf > 0) deaf -= 1; else is_raw = is_for_tree;
    }
    if (step == Step::READ) turns.has_read(is_raw == is_for_tree);
  }
  void run(bool is_for_tree, uint32_t ms) {
    for (uint32_t i = 0; i < ms; i += 10, now += 10) loop(is_for_tree);
  }
};
#define SAYS(what) do { if (!(what)) { std::printf("line %d: %s", __LINE__, #what); std::exit(1); } } while (0)

int main() {
  {
    Trial never;
    never.run(false, 60000);
    SAYS(never.writes == 0);
  }
  {
    Trial usual;
    usual.run(true, 150);
    SAYS(usual.is_raw && !usual.turns.is_untouched(usual.now));  // not before it has settled
    usual.run(true, 100);
    SAYS(usual.turns.is_untouched(usual.now) && usual.writes == 1);
    usual.loop(false);  // a wake word: the assistant has its channel back without a delay
    SAYS(!usual.is_raw && !usual.turns.is_untouched(usual.now) && usual.writes == 2);
    usual.run(false, 60000);
    SAYS(usual.writes == 2);
  }
  {
    Trial hasty;  // called again before the chip was asked
    hasty.loop(true);
    hasty.loop(false);
    SAYS(!hasty.is_raw);
    hasty.run(false, 100);
    SAYS(!hasty.is_raw && hasty.writes == 2);
  }
  {
    Trial deaf;
    deaf.run(true, 500);
    deaf.deaf = 8;  // the way back is tried until it succeeds
    deaf.run(false, 500);
    SAYS(deaf.is_raw && !deaf.turns.is_in_vain());
    deaf.run(false, 60000);
    SAYS(!deaf.is_raw);
  }
  {
    Trial vain;
    vain.deaf = 1000;
    vain.run(true, 500);
    SAYS(vain.turns.is_in_vain() && !vain.turns.is_untouched(vain.now));
  }
}
`;

const program = compile({ name: 'turns', source: PROGRAM, include: FOLDER });

test('the assistant gets its channel back at once, and always', { skip: !program && 'there is no C++ compiler here' }, () => {
  const { status, stdout } = spawnSync(program, [], { encoding: 'utf8' });
  assert.equal(status, 0, stdout);
});
