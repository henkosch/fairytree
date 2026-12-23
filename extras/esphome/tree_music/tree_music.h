#pragma once

#ifdef USE_ESP32

#include "bands.h"

#include "esphome/components/microphone/microphone_source.h"
#include "esphome/components/udp/udp_component.h"
#include "esphome/core/component.h"

#include <array>
#include <atomic>
#include <memory>

namespace esphome::tree_music {

class TreeMusic final : public Component {
 public:
  void setup() override;
  void loop() override;
  void dump_config() override;
  float get_setup_priority() const override { return setup_priority::AFTER_CONNECTION; }

  void set_microphone_source(microphone::MicrophoneSource *source) { this->source_ = source; }
  void set_udp(udp::UDPComponent *udp) { this->udp_ = udp; }

  /// Off at first: then nothing is copied, worked out or sent.
  void set_sending(bool sending);

 protected:
  /// A quarter of a second. Its size is a power of two, so the place of a sample is its number without the upper bits.
  static constexpr uint32_t KEPT = 4096;

  /// Runs in the microphone's own task: it only copies.
  void keep_(const int16_t *samples, size_t count);

  microphone::MicrophoneSource *source_{nullptr};
  udp::UDPComponent *udp_{nullptr};

  std::atomic<bool> sending_{false};
  std::array<int16_t, KEPT> kept_;
  std::atomic<uint32_t> written_{0};  // so many samples so far; only the microphone's task changes it
  uint32_t read_{0};                  // so many of them were worked out; only loop() changes it
  std::unique_ptr<Bands> bands_;
};

}  // namespace esphome::tree_music

#endif
