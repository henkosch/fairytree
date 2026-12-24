// Turns sound into what the tree wants to know of it: how strong 16 bands of pitches
// are. Plain C++ without ESPHome, so it can be tried on any computer
// (tests/device-arithmetic.real.js holds it against the same in JavaScript,
// tests/help/pretended-device.js).
//
// What comes out is a packet of WLED's "UDP Sound Sync", version 2, as
// `audioSyncPacket` in WLED describes it (usermods/audioreactive_v1/audio_reactive.cpp):
//
//    0  char[6]    "00002"
//    6  2 bytes    not used
//    8  float      volume now, 0 to 255
//   12  float      volume, smoothed
//   16  uint8      1: a peak
//   17  uint8      counts the packets (as MoonModules does it; WLED leaves it at 0)
//   18  uint8[16]  the bands, 0 to 254
//   34  2 bytes    "MT": it is one of ours, and the bands are scaled as below. WLED does not use them
//   36  char[3], 0, char[3], 0   the last six digits of the device's MAC address, "0a1" and "b2c": its name in Home
//                  Assistant ends with them, too. WLED has two floats here, the strongest pitch. With a zero at the end
//                  of each they are next to nothing for other lights that listen
//
// A band is 254 times the square root of its amplitude, 1 being as loud as can be: so a
// byte is enough for whispers and for drums. The tree takes it back from there
// (effects/engine/hearing/device-ear.js).
#pragma once

#include <algorithm>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <cstring>

namespace esphome::tree_music {

constexpr size_t PIECE = 512;        // samples looked at together: 32 ms
constexpr size_t STEP = 320;         // so many new ones are in each piece: 20 ms, so a beat is told soon
constexpr size_t PACKET_SIZE = 44;
constexpr size_t BAND_COUNT = 16;
/// The pitches at which the bands begin, and the last one ends; as many Hz as WLED has them, as far as 16 kHz reach.
constexpr uint16_t EDGES[BAND_COUNT + 1] = {1, 3, 4, 7, 10, 14, 18, 26, 36, 45, 61, 77, 96, 119, 143, 227, 256};
constexpr size_t DEEP_BANDS = 3;     // those of a kick drum
constexpr uint32_t PEAK_REST = 5;    // no two peaks are closer together, in steps

class Bands {
 public:
  Bands() {
    const double turn = 2.0 * 3.14159265358979323846 / PIECE;
    for (size_t i = 0; i < PIECE; i++) {
      this->fades_[i] = static_cast<float>(0.5 - 0.5 * std::cos(turn * i));
    }
    for (size_t i = 0; i < PIECE / 2; i++) {
      this->cosines_[i] = static_cast<float>(std::cos(turn * i));
      this->sines_[i] = static_cast<float>(-std::sin(turn * i));
    }
  }

  /// The six characters that tell this device from others.
  void set_name(const char *name) {
    std::memcpy(this->name_, name, 3);
    std::memcpy(this->name_ + 4, name + 3, 3);
  }

  /// STEP new samples; writes PACKET_SIZE bytes.
  void take(const int16_t *samples, uint8_t *packet) {
    std::memmove(this->latest_, this->latest_ + STEP, (PIECE - STEP) * sizeof(float));
    float loud = 0;
    for (size_t i = 0; i < STEP; i++) {
      const float sample = samples[i] / 32768.0f;
      this->latest_[PIECE - STEP + i] = sample;
      loud += sample * sample;
    }
    this->transform_();
    this->write_(std::sqrt(loud / STEP), packet);
  }

 protected:
  /// The fast Fourier transform of the latest piece, after a soft window.
  void transform_() {
    for (size_t i = 0, j = 0; i < PIECE; i++) {
      this->real_[j] = this->latest_[i] * this->fades_[i];
      this->imaginary_[j] = 0;
      size_t bit = PIECE >> 1;
      while (bit && (j & bit)) {
        j ^= bit;
        bit >>= 1;
      }
      j |= bit;
    }
    for (size_t half = 1; half < PIECE; half *= 2) {
      const size_t step = PIECE / (2 * half);
      for (size_t begin = 0; begin < PIECE; begin += 2 * half) {
        for (size_t k = 0; k < half; k++) {
          const size_t low = begin + k, high = low + half;
          const float c = this->cosines_[k * step], s = this->sines_[k * step];
          const float re = this->real_[high] * c - this->imaginary_[high] * s;
          const float im = this->real_[high] * s + this->imaginary_[high] * c;
          this->real_[high] = this->real_[low] - re;
          this->imaginary_[high] = this->imaginary_[low] - im;
          this->real_[low] += re;
          this->imaginary_[low] += im;
        }
      }
    }
  }

  static uint8_t as_byte_(float amplitude) {
    return static_cast<uint8_t>(254.0f * std::sqrt(std::min(1.0f, amplitude)) + 0.5f);
  }
  static void put_(uint8_t *packet, size_t at, float value) { std::memcpy(packet + at, &value, sizeof(value)); }

  void write_(float loud, uint8_t *packet) {
    constexpr float WHOLE = 4.0f / PIECE;  // the window lets half of it through, and each pitch is there twice
    std::memset(packet, 0, PACKET_SIZE);
    std::memcpy(packet, "00002", 5);
    std::memcpy(packet + 34, "MT", 2);
    std::memcpy(packet + 36, this->name_, sizeof(this->name_));
    float deep = 0;
    for (size_t band = 0; band < BAND_COUNT; band++) {
      float power = 0;
      for (size_t i = EDGES[band]; i < EDGES[band + 1]; i++) {
        const float re = this->real_[i] * WHOLE, im = this->imaginary_[i] * WHOLE;
        power += re * re + im * im;
      }
      if (band < DEEP_BANDS) {
        deep += power;
      }
      packet[18 + band] = as_byte_(std::sqrt(power));
    }
    const float volume = 255.0f * std::sqrt(std::min(1.0f, loud));
    this->smooth_ += (volume - this->smooth_) * 0.12f;
    put_(packet, 8, volume);
    put_(packet, 12, this->smooth_);
    packet[16] = this->is_peak_(deep) ? 1 : 0;
    packet[17] = this->count_++;
  }

  /// A simple one, for other lights that listen: the bass is much stronger than it was on average. The tree finds the
  /// beats itself.
  bool is_peak_(float deep) {
    this->rests_ += 1;
    const bool is_peak = deep > 1e-6f && deep > 4.0f * this->usual_ && this->rests_ > PEAK_REST;
    this->usual_ += (deep - this->usual_) * 0.03f;
    if (is_peak) {
      this->rests_ = 0;
    }
    return is_peak;
  }

  float fades_[PIECE], cosines_[PIECE / 2], sines_[PIECE / 2];
  float latest_[PIECE] = {}, real_[PIECE], imaginary_[PIECE];
  float smooth_{0}, usual_{0};
  uint32_t rests_{0};
  uint8_t count_{0};
  char name_[8] = {};
};

}  // namespace esphome::tree_music
