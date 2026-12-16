"""Bazzite integration check. An explicitly addressed silent virtual playback sink."""

import array
import json
import math
import os
import subprocess
import sys
import time
from pathlib import Path

SONG = "--show" in sys.argv
DETAIL = "--detailed" in sys.argv
name = "midwinter_silent_test_" + str(os.getpid())


def pactl(*args):
    return subprocess.check_output(["pactl", *args], text=True).strip()


def play(freq, duration):
    args = [
        "paplay",
        "--raw",
        "--format=s16le",
        "--rate=48000",
        "--channels=2",
        "--device=" + name,
        "--client-name=Midwinter silent test",
        "--property=node.dont-reconnect=true",
        "--latency-msec=45",
    ]

    def wave(k):
        t = k / 48000
        if freq:
            return int(3200 * math.sin(math.tau * freq * t))
        # A soft bass thump every half second and an alternating high note.
        return int(
            3900 * math.sin(math.tau * 80 * t) * math.exp(-9 * (t % 0.5))
            + 1350 * math.sin(math.tau * 620 * t) * math.exp(-8 * ((t + 0.17) % 0.5))
            + 1500 * math.sin(math.tau * 4500 * t) * math.exp(-22 * ((t + 0.25) % 0.5))
        )

    clip = array.array("h", (wave(i) for i in range(48000)))
    stereo = array.array("h", (x for v in clip for x in (v, -v)))
    block = stereo.tobytes() * duration
    player = subprocess.Popen(args, stdin=subprocess.PIPE, stderr=subprocess.DEVNULL)
    import threading

    threading.Thread(target=player.communicate, args=(block,), daemon=True).start()
    return player


def meter_reads(seconds, show):
    path = Path.home() / ".steam/root/config/uioverrides/screensavers/midwinter-express/bands.json"
    start = time.monotonic()
    samples = []
    while time.monotonic() - start < seconds:
        if not show:
            a = json.loads(path.read_bytes())
            elapsed = time.monotonic() - start
            if abs(time.time() * 1000 - a[0]) < 300 and a[5] > 0.17:
                if DETAIL and not samples:
                    print("First response", round(elapsed * 1000), "ms", flush=True)
                    assert elapsed < 1.31
                samples.append(a[1:] if elapsed > 1.3 else None)
        time.sleep(0.04)
    return [s for s in samples if s]


if pactl("list", "short", "sink-inputs"):
    raise SystemExit("Skipping silent test during actual playback")
original = pactl("get-default-sink")
module = pactl(
    "load-module",
    "module-null-sink",
    "sink_name=" + name,
    "sink_properties=device.description=SilentSnowTest priority.session=1 node.virtual=true",
)
try:
    time.sleep(0.3)
    assert pactl("get-default-sink") == original
    assert any(v.split()[1] == name for v in pactl("list", "short", "sinks").splitlines())
    assert any(
        v.split()[1] == name + ".monitor" for v in pactl("list", "short", "sources").splitlines()
    )
    assert not pactl("list", "short", "sink-inputs")
    for i, f in enumerate([None] if SONG else [85, 700, 5400]):
        duration = 20 if SONG else 4
        if DETAIL:
            # Keep the page active in silence, followed by a new player.
            meter_reads(0.74, False)
        player = play(f, duration)
        try:
            data = meter_reads(duration - 0.55, SONG)
            if not SONG:
                assert data, "no levels"
                means = [round(sum(x) / len(x), 3) for x in zip(*data)]
                print(f, "Hz", len(data), "records", means, flush=True)
                assert means[i] > 0.62 and max(means[j] for j in range(3) if i != j) < 0.25
                if DETAIL:
                    assert len(means) == 18
                    assert max(range(12), key=means[6:].__getitem__) == [1, 5, 10][i]
                if i == 0:
                    # Playback must still be alive as the last request expires.
                    player.wait(timeout=3)
                    player = play(f, 3)
                    time.sleep(1.58)
                    assert player.poll() is None
                    assert "Midwinter Express" not in pactl("list", "source-outputs")
                    print("meter stops after requests cease, even with playback", flush=True)
        finally:
            if player.poll() is None:
                player.terminate()
                player.wait(timeout=2)
        time.sleep(1.45)
finally:
    pactl("unload-module", module)
    assert pactl("get-default-sink") == original
    print("Removed silent output. Default sink unchanged.", flush=True)
