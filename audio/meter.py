#!/usr/bin/env python3
"""Local playback meter for Steam. No microphone, port, raw files or IPC server.

A read of the current levels file is the only demand signal. The monitor
runs only while the renderer is still reading AND there is sink playback.
"""

import array
import ctypes as ct
import itertools
import json
import math
import mmap
import os
import selectors
import signal
import stat
import subprocess
import sys
import time
from pathlib import Path

RATE, FFT, HOP = 24000, 1024, 512
CHANNELS = 2
FRAME = HOP * 2 * CHANNELS
RECORD_SIZE = 112
DEMAND_TTL = 1.1
HEARTBEAT = 0.4  # The viewer needs a fresh timestamp at least every 500 ms.
EDGES = (32, 72, 123, 190, 316, 515, 846, 1320, 2150, 3260, 4860, 7100, 10500)
BANDS = tuple(itertools.pairwise(EDGES))
QUIET = (0.0,) * (6 + len(BANDS))


def bound(x):
    return max(0.0, min(1.0, x))


class Spectrum:
    """Stereo Hann-window spectrum. Sum powers so opposite phases don't cancel."""

    def __init__(self):
        self.lib = lib = ct.CDLL("libfftw3f.so.3")
        fp = ct.POINTER(ct.c_float)
        lib.fftwf_plan_dft_r2c_1d.argtypes = [ct.c_int, fp, fp, ct.c_uint]
        lib.fftwf_plan_dft_r2c_1d.restype = ct.c_void_p
        lib.fftwf_execute.argtypes = [ct.c_void_p]
        lib.fftwf_execute.restype = None
        lib.fftwf_destroy_plan.argtypes = [ct.c_void_p]
        lib.fftwf_destroy_plan.restype = None
        self.window = [(0.5 - 0.5 * math.cos(math.tau * i / FFT)) / 32768 for i in range(FFT)]
        self.samples = (ct.c_float * FFT)()
        self.out = (ct.c_float * (FFT + 2))()
        self.plan = lib.fftwf_plan_dft_r2c_1d(FFT, self.samples, self.out, 64)  # FFTW_ESTIMATE
        if not self.plan:
            raise RuntimeError("FFT initialization failed")
        self.bins = [range(max(1, round(lo * FFT / RATE)), round(hi * FFT / RATE)) for lo, hi in BANDS]
        self.previous = bytes(FRAME)

    def close(self):
        if self.plan:
            self.lib.fftwf_destroy_plan(self.plan)
            self.plan = None

    def measure(self, block):
        if len(block) != FRAME:
            raise ValueError("Wrong hop size")
        raw = array.array("h", self.previous + block)
        self.previous = block
        if sys.byteorder != "little":
            raw.byteswap()
        result = [0.0] * len(BANDS)
        for ch in range(CHANNELS):
            for i, a in enumerate(self.window):
                self.samples[i] = a * raw[i * CHANNELS + ch]
            self.lib.fftwf_execute(self.plan)
            y = self.out
            for k, band in enumerate(self.bins):
                result[k] += sum(y[2 * i] ** 2 + y[2 * i + 1] ** 2 for i in band)
        return [math.sqrt(p * 2 / (CHANNELS * 0.375)) / FFT for p in result]


class Envelopes:
    def __init__(self):
        self.detail = [0.0] * len(BANDS)
        self.peaks = [0.002] * len(BANDS)
        self.peak = [0.003] * 3
        self.slow = [0.0] * 3
        self.prev = [0.0] * 3
        self.env = [0.0] * 3
        self.beat = self.edge = self.wait = 0.0

    def feed(self, detail):
        # The narrow bands light sections of the garland independently.
        # Preserve the original broad-band power and onset controls.
        energies = (math.hypot(*detail[:3]), math.hypot(*detail[3:8]), math.hypot(*detail[8:]))
        power = math.hypot(*energies)
        # Relative dynamics are useful at the quiet volume used on HDMI.
        gate = bound((power - 0.000075) / 0.00069)
        ref = max(0.0009, power)
        for i, x in enumerate(detail):
            self.peaks[i] = max(0.00076, self.peaks[i] * 0.9948, x)
            normalized = (x / max(self.peaks[i], ref * (0.165 if i >= 8 else 0.28))) ** 0.85
            target = gate * bound(normalized)
            self.detail[i] += (0.75 if target > self.detail[i] else 0.191) * (target - self.detail[i])
        values = []
        for i, x in enumerate(energies):
            self.peak[i] = max(0.0013, self.peak[i] * 0.9948, x)
            normalized = (x / max(self.peak[i], ref * (0.26 if i == 2 else 0.47))) ** 0.77
            val = gate * bound(normalized)
            self.env[i] += (0.70 if val > self.env[i] else 0.123) * (val - self.env[i])
            self.slow[i] += 0.049 * (val - self.slow[i])
            values.append(val)
        rise = [max(0.0, v - p) for v, p in zip(values, self.prev)]
        self.prev = values
        onset = 1.06 * rise[0] + 0.44 * rise[1] + 0.25 * rise[2]
        transient = max(0.0, values[0] - self.slow[0] - 0.075)
        self.beat *= 0.799
        if self.wait <= 0 and onset + 0.4 * transient > 0.165 and gate > 0.095:
            self.beat = bound(1.51 * onset + 0.94 * transient)
            self.wait = 0.145
        self.wait -= HOP / RATE
        self.edge = max(self.edge * 0.795, bound(2.37 * rise[2] + 0.53 * rise[1]))
        level = gate * bound((math.log10(max(power, 0.000001)) + 4.14) / 2.16)
        return (*self.env, self.beat, level, self.edge, *self.detail)


def record(values):
    row = [time.time_ns() // 1_000_000] + [round(bound(x), 4) for x in values[:6]]
    row.extend(round(255 * bound(x)) for x in values[6:])
    encoded = json.dumps(row, separators=(",", ":"), allow_nan=False).encode()
    if len(encoded) >= RECORD_SIZE or len(values) != len(QUIET):
        raise ValueError("Invalid output record")
    return encoded.ljust(RECORD_SIZE - 1) + b"\n"


def pactl(*args):
    return subprocess.run(
        ["/usr/bin/pactl", *args],
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        text=True,
        check=True,
        timeout=1,
        env=dict(os.environ, LC_ALL="C"),
    ).stdout


def choose_sink(sinks, inputs, default, sources):
    """Match an actual running output and its own monitor. Never auto-select a source."""
    ids = {row.split()[1] for row in inputs.splitlines() if len(row.split()) >= 2}
    monitors = {row.split()[1] for row in sources.splitlines() if len(row.split()) >= 2}
    choices = []
    for line in sinks.splitlines():
        row = line.split()
        if len(row) < 3 or row[0] not in ids or row[-1] != "RUNNING":
            continue
        name = row[1]
        if name + ".monitor" in monitors:
            choices.append(name)
    if not choices:
        return None
    if default in choices:
        return default + ".monitor"
    return next((x for x in choices if "hdmi" in x), choices[0]) + ".monitor"


def playing():
    try:
        inputs = pactl("list", "short", "sink-inputs")
        if not inputs.strip():
            return None
        return choose_sink(
            pactl("list", "short", "sinks"),
            inputs,
            pactl("get-default-sink").strip(),
            pactl("list", "short", "sources"),
        )
    except (OSError, subprocess.SubprocessError):
        return None


def finish_process(proc):
    proc.stdout.close()
    proc.terminate()
    try:
        proc.wait(0.35)
    except subprocess.TimeoutExpired:
        proc.kill()
        proc.wait()


class RouteEvents:
    """React when a player starts, moves or stops. Suspended on dismissal."""

    def __init__(self, selector):
        self.proc = subprocess.Popen(
            ["/usr/bin/pactl", "subscribe"],
            env=dict(os.environ, LC_ALL="C"),
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
        )
        self.fd = self.proc.stdout.fileno()
        os.set_blocking(self.fd, False)
        self.selector = selector
        selector.register(self.fd, selectors.EVENT_READ)

    def changed(self):
        data = os.read(self.fd, 16384)
        if not data:
            raise EOFError
        return any(tag in data for tag in (b"on sink", b"on server", b"on card"))

    def close(self):
        self.selector.unregister(self.fd)
        finish_process(self.proc)


class Publisher:
    """Write live levels. The hops of one capture chunk are spread over the
    time they cover, and a quiet record keeps the timestamp moving without them."""

    def __init__(self, page):
        self.page = page
        self.hops = []
        self.due = 0.0
        self.written = -math.inf

    def write(self, values, now):
        self.page[:] = record(values)
        self.written = now

    def push(self, rows, now):
        """Queue a chunk's hops and publish the first, unless one just went out."""
        if rows:
            # parec's reads hold one to three hops, so the last of three is due
            # as the next chunk lands. Keep one unsent hop; older ones are stale.
            self.hops = self.hops[-1:] + rows
            # Two reads in quick succession must not hide the first behind the second.
            if now >= self.due - HOP / RATE / 2:
                self.publish(now)

    def publish(self, now):
        # Pace from now so a late wakeup cannot release a burst.
        self.due = now + HOP / RATE
        self.write(self.hops.pop(0), now)

    def tick(self, now):
        if self.hops:
            if now >= self.due:
                self.publish(now)
        elif now - self.written >= HEARTBEAT:
            self.write(QUIET, now)

    def deadline(self):
        return self.due if self.hops else self.written + HEARTBEAT

    def reset(self, now):
        self.hops = []
        self.write(QUIET, now)


class Reader:
    def __init__(self, device, selector):
        if not device.endswith(".monitor") or device.startswith("@"):
            raise ValueError("An explicit playback monitor is required")
        self.device = device
        self.spectrum = Spectrum()
        self.envelopes = Envelopes()
        self.pending = bytearray()
        self.proc = subprocess.Popen(
            [
                "/usr/bin/parec",
                "--raw",
                "--format=s16le",
                "--channels=" + str(CHANNELS),
                "--rate=" + str(RATE),
                "--device=" + device,
                "--latency-msec=32",
                "--process-time-msec=16",
                "--property=node.dont-reconnect=true",
                "--property=stream.dont-remix=false",
                "--client-name=Midwinter Express",
                "--stream-name=Christmas lights",
            ],
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
        )
        self.fd = self.proc.stdout.fileno()
        os.set_blocking(self.fd, False)
        self.selector = selector
        selector.register(self.fd, selectors.EVENT_READ)

    def process(self):
        data = os.read(self.fd, FRAME * 12)
        if not data:
            raise EOFError
        self.pending.extend(data)
        # Drop a stale backlog rather than displaying beats from the past.
        if len(self.pending) > FRAME * 4:
            del self.pending[: (len(self.pending) // FRAME - 2) * FRAME]
        rows = []
        while len(self.pending) >= FRAME:
            rows.append(self.envelopes.feed(self.spectrum.measure(bytes(self.pending[:FRAME]))))
            del self.pending[:FRAME]
        return rows

    def close(self):
        self.selector.unregister(self.fd)
        finish_process(self.proc)
        self.spectrum.close()


def demand_file(root):
    status = root.lstat()
    if not stat.S_ISDIR(status.st_mode) or status.st_uid != os.getuid() or status.st_mode & 0o022:
        raise RuntimeError("Expected an owner-controlled local saver directory")
    path = root / "bands.json"
    fd = os.open(path, os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW | os.O_NONBLOCK, 0o600)
    info = os.fstat(fd)
    if not stat.S_ISREG(info.st_mode) or info.st_uid != os.getuid() or info.st_nlink != 1:
        raise RuntimeError("Expected a private ordinary meter file")
    os.fchmod(fd, 0o600)
    os.ftruncate(fd, RECORD_SIZE)
    page = mmap.mmap(fd, RECORD_SIZE)
    os.close(fd)
    page[:] = record(QUIET)
    libc = ct.CDLL(None, use_errno=True)
    events = libc.inotify_init1(os.O_NONBLOCK | os.O_CLOEXEC)
    if events < 0 or libc.inotify_add_watch(events, os.fsencode(path), 0x20) < 0:  # IN_OPEN
        raise OSError(ct.get_errno(), "Unable to watch the meter")
    return page, events


def run():
    # Steam serves a regular sibling of index.html. Reuse one mapped
    # record so writes coalesce. Only the latest levels ever exist.
    # With a viewer the timestamp keeps moving, even in silence, so that a
    # stopped helper can be told apart. After dismissal the page stays clean.
    root = Path.home() / ".steam/root/config/uioverrides/screensavers/midwinter-express"
    page, events = demand_file(root)
    publisher = Publisher(page)
    selector = selectors.DefaultSelector()
    selector.register(events, selectors.EVENT_READ)
    reader = routes = None
    expiry = check = retry = 0.0
    try:
        while True:
            now = time.monotonic()
            if now >= expiry:
                if reader:
                    reader.close()
                    reader = None
                    publisher.reset(now)
                if routes:
                    routes.close()
                    routes = None
                check = 0.0
                timeout = None
            else:
                if routes is None and now >= retry:
                    routes = RouteEvents(selector)
                if now >= check:
                    current = playing()
                    if reader and current != reader.device:
                        reader.close()
                        reader = None
                        publisher.reset(now)
                    if current and not reader:
                        reader = Reader(current, selector)
                    check = now + (9.0 if routes else 0.72)
                now = time.monotonic()
                publisher.tick(now)
                timeout = max(0.001, min(expiry, check, publisher.deadline()) - now)
            for key, _ in selector.select(timeout):
                now = time.monotonic()
                if key.fd == events:
                    os.read(events, 65536)
                    expiry = now + DEMAND_TTL
                elif routes and key.fd == routes.fd:
                    try:
                        if routes.changed():
                            # PipeWire may still be negotiating the new route.
                            check = min(check, now + 0.064)
                    except EOFError:
                        routes.close()
                        routes = None
                        check = 0.0
                        retry = now + 3.0
                elif reader and key.fd == reader.fd:
                    try:
                        rows = reader.process()
                    except EOFError:
                        reader.close()
                        reader = None
                        check = now + 0.56
                        publisher.reset(now)
                        continue
                    publisher.push(rows, time.monotonic())
    finally:
        if reader:
            reader.close()
        if routes:
            routes.close()
        selector.close()
        os.close(events)
        page[:] = record(QUIET)
        page.close()


if __name__ == "__main__":

    def stop(*_):
        raise SystemExit(0)

    signal.signal(signal.SIGTERM, stop)
    run()
