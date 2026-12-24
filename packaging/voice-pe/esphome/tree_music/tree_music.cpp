#include "tree_music.h"

#ifdef USE_ESP32

#include "esphome/components/network/util.h"
#include "esphome/core/helpers.h"
#include "esphome/core/log.h"

#include <cstdlib>

namespace esphome::tree_music {

static const char *const TAG = "tree_music";

/// loop() is everybody's: no more than this at a time. Each takes well under a millisecond.
static constexpr uint32_t MOST_AT_ONCE = 2;

/// From the wake word to the start of the assistant: that plays a sound first and waits 300 ms.
static constexpr uint32_t CALLED_MS = 3000;
static constexpr uint32_t TELLS_EVERY_MS = 30000;

void TreeMusic::setup() {
  this->listen_to_(this->source_, Hears::CLEANED);
#ifdef USE_TREE_MUSIC_VOICE_KIT
  this->listen_to_(this->untouched_source_, Hears::UNTOUCHED);
#ifdef USE_MICRO_WAKE_WORD
  if (this->wake_word_ != nullptr) {
    // This comes before what the maker does with it, so the assistant has its channel back when it starts.
    this->wake_word_->add_on_wake_word_detected_callback([this](const micro_wake_word::DetectionEvent &) {
      this->is_called_ = true;
      this->called_at_ = millis();
      this->tend_();
    });
  }
#endif
#endif
}

void TreeMusic::listen_to_(microphone::MicrophoneSource *source, Hears as) {
  source->add_data_callback([this, as](const microphone::AudioCapture &capture) {
    if (this->hears_.load(std::memory_order_acquire) == as) {
      this->keep_(reinterpret_cast<const int16_t *>(capture.data.data()), capture.data.size() / sizeof(int16_t));
    }
  });
}

void TreeMusic::keep_(const int16_t *samples, size_t count) {
  const uint32_t from = this->written_.load(std::memory_order_relaxed);
  for (size_t i = 0; i < count; i++) {
    this->kept_[(from + i) % KEPT] = samples[i];
  }
  this->written_.store(from + count, std::memory_order_release);
}

bool TreeMusic::has_memory_() {
  if (this->kept_ == nullptr) {
    this->kept_ = RAMAllocator<int16_t>().make_unique_array_for_overwrite(KEPT);
  }
  if (this->bands_ == nullptr) {
    this->bands_ = RAMAllocator<Bands>().make_unique();
  }
  return this->kept_ != nullptr && this->bands_ != nullptr;
}

void TreeMusic::begin_() {
  if (!this->has_memory_()) {
    ESP_LOGE(TAG, "Not enough memory: no music for the tree");
    this->bands_.reset();
    this->is_wanted_ = false;
    return;
  }
  char mac[MAC_ADDRESS_BUFFER_SIZE];
  get_mac_address_into_buffer(mac);
  this->bands_->set_name(mac + 6);  // ESPHome ends the name of the device with the same six (Application::pre_setup)
  this->is_sending_ = true;
#ifdef USE_TREE_MUSIC_VOICE_KIT
  this->is_in_vain_ = false;
#endif
  ESP_LOGI(TAG, "Music for the tree: on");
}

void TreeMusic::end_() {
  this->is_sending_ = false;
  this->hear_(Hears::NOTHING);
  this->bands_.reset();
  ESP_LOGI(TAG, "Music for the tree: off");
}

void TreeMusic::hear_(Hears hears) {
  if (this->hears_.load(std::memory_order_relaxed) == hears) {
    return;
  }
  // From here on the microphone's task may write to kept_, or no more.
  this->hears_.store(hears, std::memory_order_release);
  this->read_ = this->written_.load(std::memory_order_acquire);
  if (hears != Hears::NOTHING) {
    ESP_LOGD(TAG, "The tree hears the %s sound", hears == Hears::UNTOUCHED ? "untouched" : "cleaned");
  }
}

#ifdef USE_TREE_MUSIC_VOICE_KIT
// The voice assistant sends its channel to Home Assistant only from its start on, and what it heard before is of no use
// to anybody. So until then the tree has that channel, with the sound as it is. It gets it back as soon as a wake word is
// heard or the assistant does anything at all (the button, a question from Home Assistant), and keeps it until it is
// idle again, however that came about. Nothing of the maker's automations is touched. When the ESP32 starts, the chip
// starts, too, and has the maker's settings (voice_kit).

bool TreeMusic::can_take_turns_() const { return !this->is_in_vain_ && !this->is_always_needed_(); }

bool TreeMusic::is_always_needed_() const {
#ifdef USE_VOICE_ASSISTANT
  return this->assistant_ != nullptr && this->assistant_->is_wake_word_audio_active();
#else
  return false;
#endif
}

bool TreeMusic::is_assistant_busy_() {
  if (this->is_called_ && millis() - this->called_at_ > CALLED_MS) {
    this->is_called_ = false;
  }
#ifdef USE_VOICE_ASSISTANT
  if (this->assistant_ != nullptr && this->assistant_->is_running_or_continuous()) {
    return true;
  }
#endif
  return this->is_called_;
}

void TreeMusic::tend_() {
  if (this->voice_kit_->is_failed()) {
    this->hear_(this->is_sending_ ? Hears::CLEANED : Hears::NOTHING);
    return;
  }
  const uint32_t now = millis();
  const bool is_for_tree = this->is_sending_ && this->can_take_turns_() && !this->is_assistant_busy_();
  if (!is_for_tree && this->hears_.load(std::memory_order_relaxed) == Hears::UNTOUCHED) {
    this->hear_(Hears::NOTHING);
  }
  const voice_kit::PipelineStages stage = is_for_tree ? voice_kit::PIPELINE_STAGE_NONE : this->usual_stage_;
  switch (this->turns_.next(is_for_tree, now)) {
    case Step::WRITE:
      this->voice_kit_->set_channel_0_stage(stage);
      this->voice_kit_->write_pipeline_stages();
      break;
    case Step::READ:
      this->turns_.has_read(this->voice_kit_->read_pipeline_stage(voice_kit::MICROPHONE_CHANNEL_0) == stage);
      break;
    case Step::NOTHING:
      break;
  }
  if (this->turns_.is_in_vain()) {
    ESP_LOGW(TAG, "The chip does not give the untouched sound; the tree takes the cleaned one");
    this->is_in_vain_ = true;
  }
  if (this->is_sending_ && !this->can_take_turns_()) {
    this->hear_(Hears::CLEANED);
  } else if (is_for_tree) {
    this->hear_(this->turns_.is_untouched(now) ? Hears::UNTOUCHED : Hears::NOTHING);
  } else {
    this->hear_(Hears::NOTHING);
  }
}
#else
void TreeMusic::tend_() { this->hear_(this->is_sending_ ? Hears::CLEANED : Hears::NOTHING); }
#endif

void TreeMusic::loop() {
  if (this->is_sending_ && !this->is_wanted_) {
    this->end_();
  } else if (!this->is_sending_ && this->is_wanted_ && network::is_connected()) {
    this->begin_();
  }
  this->tend_();
  if (this->hears_.load(std::memory_order_relaxed) != Hears::NOTHING) {
    this->work_out_();
  }
}

void TreeMusic::work_out_() {
  const uint32_t written = this->written_.load(std::memory_order_acquire);
  // Something held the loop up. What was heard meanwhile is of no use any more, and would soon be written over.
  if (written - this->read_ > KEPT / 2) {
    this->read_ = written - STEP;
  }
  for (uint32_t i = 0; i < MOST_AT_ONCE && written - this->read_ >= STEP; i++) {
    int16_t samples[STEP];
    for (size_t k = 0; k < STEP; k++) {
      samples[k] = this->kept_[(this->read_ + k) % KEPT];
      const int loud = std::abs(static_cast<int>(samples[k]));
      this->loudest_ = std::max(this->loudest_, loud);
      this->cut_off_ += loud >= INT16_MAX ? 1 : 0;
    }
    this->read_ += STEP;
    uint8_t packet[PACKET_SIZE];
    this->bands_->take(samples, packet);
    if (network::is_connected()) {
      this->udp_->send_packet(packet, PACKET_SIZE);
    }
  }
  this->tell_how_loud_();
}

void TreeMusic::tell_how_loud_() {
  if (millis() - this->told_at_ < TELLS_EVERY_MS) {
    return;
  }
  this->told_at_ = millis();
  ESP_LOGD(TAG, "The loudest was %.0f dB of what fits in; %u samples were cut off",
           20.0f * std::log10(std::max(1, this->loudest_) / 32768.0f), static_cast<unsigned>(this->cut_off_));
  this->loudest_ = 0;
  this->cut_off_ = 0;
}

void TreeMusic::dump_config() {
  ESP_LOGCONFIG(TAG,
                "Tree Music:\n"
                "  Every %u ms, %u bytes",
                static_cast<unsigned>(STEP * 1000 / 16000), static_cast<unsigned>(PACKET_SIZE));
}

}  // namespace esphome::tree_music

#endif
