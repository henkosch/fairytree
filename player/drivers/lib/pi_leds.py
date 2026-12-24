"""Lights the LEDs that are wired to this Raspberry Pi. player/drivers/raspberry.js starts
it, for Node cannot reach the pins by itself.

    python3 pi_leds.py --check            can it work here? Says what is missing
    python3 pi_leds.py LEDS CHIP          shows what comes in: three bytes for each LED,
                                          in the order of the wire, picture after picture

The data goes out at the pin for SPI (GPIO 10, pin 19), which needs no root. When
nothing comes any more, because the program has ended or was killed, the LEDs are
switched off.
"""
import signal
import sys

PORT, OUTPUT = 0, 0                      # /dev/spidev0.0
LONGEST_TRANSFER = "/sys/module/spidev/parameters/bufsiz"

# WS2812: every bit is a pulse of 1.25 microseconds, a short one for 0 and a long one
# for 1. Three bits of SPI make such a pulse: 100 or 110. rpi_ws281x does the same.
# A pause of 0.3 ms before and after it says that the picture is complete.
WS2812_SPEED = 2400000
WS2812_PAUSE = bytes(90)

# APA102 has a second wire that says when the next bit comes (GPIO 11, pin 23), so the
# speed matters little. This one is for long wires.
APA102_SPEED = 4000000
APA102_FULL = 0xE0 | 31                  # three bits that are always on, and the brightness of this LED


def pulses(byte):
    bits = "".join("110" if byte & 128 >> i else "100" for i in range(8))
    return int(bits, 2).to_bytes(3, "big")


PULSES = [pulses(byte) for byte in range(256)]


def as_ws2812(colours):
    return WS2812_PAUSE + b"".join(map(PULSES.__getitem__, colours)) + WS2812_PAUSE


def as_apa102(colours):
    """The end is as long as the last LED needs, and right for its copy SK9822 as well:
    https://cpldcpu.wordpress.com/2016/12/13/sk9822-a-clone-of-the-apa102/"""
    leds = len(colours) // 3
    data = bytearray([APA102_FULL, 0, 0, 0] * leds)
    for i in range(3):
        data[i + 1::4] = colours[i::3]
    return bytes(4) + bytes(data) + bytes(4 + leds // 16 + 1)


CHIPS = {"WS2812": (as_ws2812, WS2812_SPEED), "APA102": (as_apa102, APA102_SPEED)}


def open_output(speed):
    import spidev  # comes with Raspberry Pi OS: python3-spidev
    output = spidev.SpiDev()
    output.open(PORT, OUTPUT)
    output.max_speed_hz = speed
    output.mode = 0
    return output


def what_is_missing():
    try:
        open_output(WS2812_SPEED).close()
    except ImportError:
        return "no spidev"
    except PermissionError:
        return "no rights"
    except OSError:
        return "no spi"
    return ""


def longest_transfer():
    """Longer ones are sent in pieces, with a gap that a WS2812 takes for the end."""
    try:
        with open(LONGEST_TRANSFER, encoding="ascii") as file:
            return int(file.read())
    except (OSError, ValueError):
        return 4096


def play(leds, chip):
    encode, speed = CHIPS[chip]
    dark = bytes(leds * 3)
    longest = longest_transfer()
    if chip == "WS2812" and len(encode(dark)) > longest:
        sys.exit(f"{leds} LEDs are too many for this Raspberry Pi as it is set up now "
                 f"(spidev.bufsiz={longest}): docs/install.md says what to change")
    output = open_output(speed)
    while True:
        picture = sys.stdin.buffer.read(len(dark))
        if len(picture) < len(dark):
            break
        output.writebytes2(encode(picture))
    output.writebytes2(encode(dark))
    output.close()


if __name__ == "__main__":
    # The program may still want to say goodbye to the LEDs. It ends us by closing the pipe.
    for ending in (signal.SIGINT, signal.SIGTERM):
        signal.signal(ending, signal.SIG_IGN)
    if sys.argv[1:] == ["--check"]:
        print(what_is_missing())
    else:
        play(int(sys.argv[1]), sys.argv[2])
