#pragma once

#ifdef USE_ESP32

#include "bands.h"
#include "turns.h"

// These come first: udp_component.h needs them and does not say so (ESPHome 2026.12).
#include "esphome/core/component.h"
#include "esphome/core/log.h"

#include "esphome/components/microphone/microphone_source.h"
#include "esphome/components/udp/udp_component.h"
#include "esphome/core/helpers.h"
#ifdef USE_TREE_MUSIC_VOICE_KIT
#include "esphome/components/voice_kit/voice_kit.h"
#ifdef USE_VOICE_ASSISTANT
#include "esphome/components/voice_assistant/voice_assistant.h"
#endif
#ifdef USE_MICRO_WAKE_WORD
#include "esphome/components/micro_wake_word/micro_wake_word.h"
#endif
#endif

#include <atomic>

namespace esphome::tree_music {

/// Which sound the tree gets now: none, the one cleaned for speech, or the one as it is.
enum class Hears : uint8_t { NOTHING, CLEANED, UNTOUCHED };

class TreeMusic final : public Component {
 public:
  void setup() override;
  void loop() override;
  void dump_config() override;
  float get_setup_priority() const override { return setup_priority::AFTER_CONNECTION; }

  void set_microphone_source(microphone::MicrophoneSource *source) { this->source_ = source; }
#ifdef USE_TREE_MUSIC_VOICE_KIT
  /// The chip, and what its maker wants on the channel of the voice assistant.
  void set_voice_kit(voice_kit::VoiceKit *voice_kit, voice_kit::PipelineStages usual_stage) {
    this->voice_kit_ = voice_kit;
    this->usual_stage_ = usual_stage;
  }
  void set_untouched_source(microphone::MicrophoneSource *source) { this->untouched_source_ = source; }
#ifdef USE_VOICE_ASSISTANT
  void set_voice_assistant(voice_assistant::VoiceAssistant *assistant) { this->assistant_ = assistant; }
#endif
#ifdef USE_MICRO_WAKE_WORD
  void set_micro_wake_word(micro_wake_word::MicroWakeWord *wake_word) { this->wake_word_ = wake_word; }
#endif
#endif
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
  /// In the log, now and then: whoever chooses the gain can see there whether it is too much.
  void tell_how_loud_();
  void listen_to_(microphone::MicrophoneSource *source, Hears as);
  void hear_(Hears hears);
  /// Sees to it that the tree hears the right thing now, and the voice assistant, too.
  void tend_();
#ifdef USE_TREE_MUSIC_VOICE_KIT
  bool can_take_turns_() const;
  bool is_assistant_busy_();
  /// Home Assistant checks the wake word itself and gets the second and a half before it, too: then the channel of the
  /// assistant is never free.
  bool is_always_needed_() const;
#endif
  /// Runs in the microphone's own task: it only copies. That is an ordinary task and no interrupt, so PSRAM will do.
  void keep_(const int16_t *samples, size_t count);

  microphone::MicrophoneSource *source_{nullptr};
  udp::UDPComponent *udp_{nullptr};

  bool is_wanted_{false};
  bool is_sending_{false};
  std::atomic<Hears> hears_{Hears::NOTHING};  // anything else tells the microphone's task that kept_ is there
  RAMUniquePtr<int16_t[]> kept_;         // never given back: that task may just be writing to it
  std::atomic<uint32_t> written_{0};  // so many samples so far; only the microphone's task changes it
  uint32_t read_{0};                  // so many of them were worked out; only loop() changes it
  RAMUniquePtr<Bands> bands_;
  uint32_t told_at_{0};               // when the log was told how loud it is
  int loudest_{0};                    // of the samples since then
  uint32_t cut_off_{0};               // so many of them were too loud

#ifdef USE_TREE_MUSIC_VOICE_KIT
  voice_kit::VoiceKit *voice_kit_{nullptr};
  voice_kit::PipelineStages usual_stage_{voice_kit::PIPELINE_STAGE_AGC};
  microphone::MicrophoneSource *untouched_source_{nullptr};
#ifdef USE_VOICE_ASSISTANT
  voice_assistant::VoiceAssistant *assistant_{nullptr};
#endif
#ifdef USE_MICRO_WAKE_WORD
  micro_wake_word::MicroWakeWord *wake_word_{nullptr};
#endif
  Turns turns_;
  bool is_in_vain_{false};            // the chip does not do it; until the switch is turned on again
  bool is_called_{false};             // a wake word was heard, and the assistant will start in a moment
  uint32_t called_at_{0};
#endif
};

}  // namespace esphome::tree_music

#endif
