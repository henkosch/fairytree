// The tree and the voice assistant take turns with one channel of the microphone. This says
// what has to be done for that, and when. Plain C++ without ESPHome, so it can be tried on
// any computer (tests/device-turns.real.js).
//
// The chip between the microphones and the ESP32 cleans the sound for speech, in steps, and
// gives each channel what comes out of one of them. All steps go on working whoever listens,
// so the assistant finds everything as if nobody else had been there. The new step is there
// with the chip's next piece of sound, 15 ms, and the buffers on the way.
#pragma once

#include <cstdint>

namespace esphome::tree_music {

constexpr uint32_t LOOKS_AFTER_MS = 30;     // so long after writing it is read whether the chip has understood
constexpr uint32_t QUICK_TRIES = 5;         // so often it is tried at once, and then
constexpr uint32_t TRIES_AGAIN_MS = 5000;   // only now and then: the assistant needs its channel back
constexpr uint32_t SETTLES_MS = 200;        // until then sound from before the change is still on its way

enum class Step : uint8_t { NOTHING, WRITE, READ };

class Turns {
 public:
  /// What to do now. After READ `has_read` has to be told.
  Step next(bool is_for_tree, uint32_t now) {
    if (is_for_tree != this->is_for_tree_) {
      this->is_for_tree_ = is_for_tree;
      this->is_sure_ = false;
      this->is_written_ = false;
      this->tries_ = 0;
    }
    if (this->is_sure_) {
      return Step::NOTHING;
    }
    if (!this->is_written_) {
      this->is_written_ = true;
      this->written_at_ = now;
      this->tries_ += 1;
      return Step::WRITE;
    }
    const uint32_t wait = this->tries_ > QUICK_TRIES ? TRIES_AGAIN_MS : LOOKS_AFTER_MS;
    return now - this->written_at_ >= wait ? Step::READ : Step::NOTHING;
  }

  /// Whether the chip says what was written. If not, it is written again.
  void has_read(bool is_right) {
    this->is_sure_ = is_right;
    this->is_written_ = is_right;
  }

  /// Whether what comes now is the untouched sound, and nothing else.
  bool is_untouched(uint32_t now) const {
    return this->is_for_tree_ && this->is_sure_ && now - this->written_at_ >= SETTLES_MS;
  }

  /// The chip does not do it for the tree.
  bool is_in_vain() const { return this->is_for_tree_ && !this->is_sure_ && this->tries_ > QUICK_TRIES; }

 protected:
  uint32_t written_at_{0};
  uint32_t tries_{0};
  bool is_for_tree_{false};  // at the start the channel is as its maker wants it, and nothing is written
  bool is_sure_{true};
  bool is_written_{true};
};

}  // namespace esphome::tree_music
