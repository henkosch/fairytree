#include "tree_music.h"

#ifdef USE_ESP32

#include "esphome/components/network/util.h"
#include "esphome/core/helpers.h"
#include "esphome/core/log.h"

namespace esphome::tree_music {

static const char *const TAG = "tree_music";

/// loop() is everybody's: no more than this at a time. Each takes well under a millisecond.
static constexpr uint32_t MOST_AT_ONCE = 2;

void TreeMusic::setup() {
  this->source_->add_data_callback([this](const microphone::AudioCapture &capture) {
    if (this->is_sending_.load(std::memory_order_acquire)) {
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
  this->read_ = this->written_.load(std::memory_order_acquire);
  // From here on the microphone's task may write to kept_.
  this->is_sending_.store(true, std::memory_order_release);
  ESP_LOGI(TAG, "Music for the tree: on");
}

void TreeMusic::end_() {
  this->is_sending_.store(false, std::memory_order_release);
  this->bands_.reset();
  ESP_LOGI(TAG, "Music for the tree: off");
}

void TreeMusic::loop() {
  const bool is_sending = this->is_sending_.load(std::memory_order_relaxed);
  if (is_sending && !this->is_wanted_) {
    this->end_();
  } else if (is_sending) {
    this->work_out_();
  } else if (this->is_wanted_ && network::is_connected()) {
    this->begin_();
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
    }
    this->read_ += STEP;
    uint8_t packet[PACKET_SIZE];
    this->bands_->take(samples, packet);
    if (network::is_connected()) {
      this->udp_->send_packet(packet, PACKET_SIZE);
    }
  }
}

void TreeMusic::dump_config() {
  ESP_LOGCONFIG(TAG,
                "Tree Music:\n"
                "  Every %u ms, %u bytes",
                static_cast<unsigned>(STEP * 1000 / 16000), static_cast<unsigned>(PACKET_SIZE));
}

}  // namespace esphome::tree_music

#endif
