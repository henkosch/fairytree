"""Stands in for the module spidev of a Raspberry Pi. What would go out at the pin is
written into the file FAKE_PI_WIRE names, one line for each transfer: the speed and
the bytes. FAKE_PI_TROUBLE makes it fail as the real one does. Written from the
documentation of py-spidev: https://github.com/doceme/py-spidev
"""
import errno
import os

TROUBLES = {"no spi": errno.ENOENT, "no rights": errno.EACCES}


class SpiDev:
    max_speed_hz = 500000
    mode = 0

    def open(self, bus, device):
        trouble = TROUBLES.get(os.environ.get("FAKE_PI_TROUBLE"))
        if trouble:
            raise OSError(trouble, os.strerror(trouble))
        assert (bus, device) == (0, 0)
        self.wire = os.environ.get("FAKE_PI_WIRE")

    def writebytes2(self, data):
        with open(self.wire, "a", encoding="ascii") as file:
            file.write(f"{self.max_speed_hz} {bytes(data).hex()}\n")

    def close(self):
        self.wire = None
