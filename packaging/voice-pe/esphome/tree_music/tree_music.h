#pragma once

#ifdef USE_ESP32

#include "bands.h"

// These come first: udp_component.h needs them and does not say so (ESPHome 2026.12).
#include "esphome/core/component.h"
#include "esphome/core/log.h"

#include "esphome/components/microphone/microphone_source.h"
#include "esphome/components/udp/udp_component.h"
#include "esphome/core/helpers.h"

#include <atomic>

namespace esphome::tree_music {

class TreeMusic final : public Component {
 public:
  void setup() override;
  void loop() override;
  void dump_config() override;
  float get_setup_priority() const override { return setup_priority::AFTER_CONNECTION; }

  void set_microphone_source(microphone::MicrophoneSource *source) { this->source_ = source; }
  void set_udp(udp::UDPComponent *udp) { this->udp_ = udp; }

  /// Off at first. Then nothing is worked out or sent; what the first time has taken of the memory for the samples is
  /// kept. It begins as soon as there is a network (loop()), never while the device is still starting: a restored switch
  /// calls this before the Wi-Fi is there, and an error at that time would come back with every start.
  void set_sending(bool sending) { this->is_wanted_ = sending; }
  /// What the switch shows. It goes back to off by itself if there is no memory.
  bool is_wanted() const { return this->is_wanted_; }

 protected:
  /// A quarter of a second. Its size is a power of two, so the place of a sample is its number without the upper bits.
  static constexpr uint32_t KEPT = 4096;

  void begin_();
  void end_();
  /// All the memory it takes, some 18 KB: from PSRAM if there is any, for the wake word needs the internal one.
  bool has_memory_();
  void work_out_();
  /// Runs in the microphone's own task: it only copies. That is an ordinary task and no interrupt, so PSRAM will do.
  void keep_(const int16_t *samples, size_t count);

  microphone::MicrophoneSource *source_{nullptr};
  udp::UDPComponent *udp_{nullptr};

  bool is_wanted_{false};
  std::atomic<bool> is_sending_{false};  // tells the microphone's task that kept_ is there
  RAMUniquePtr<int16_t[]> kept_;         // never given back: that task may just be writing to it
  std::atomic<uint32_t> written_{0};  // so many samples so far; only the microphone's task changes it
  uint32_t read_{0};                  // so many of them were worked out; only loop() changes it
  RAMUniquePtr<Bands> bands_;
};

}  // namespace esphome::tree_music

#endif
