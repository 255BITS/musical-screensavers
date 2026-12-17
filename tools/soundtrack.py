"""Analyze original preview scores through the actual Bazzite playback meter."""

import json
import wave
from pathlib import Path

from audio.meter import HOP, Envelopes, Spectrum

RATE = 48000


def render_score(name, pcm):
    out = Path("build")
    out.mkdir(exist_ok=True)
    with wave.open(str(out / (name + ".wav")), "wb") as f:
        f.setparams((2, 2, RATE, len(pcm), "NONE", ""))
        f.writeframes(pcm.tobytes())
    # Use the installed meter's exact signal analysis. Store only this generated
    # score's envelope, for frame-accurate offline preview rendering.
    meter = Spectrum()
    env = Envelopes()
    down = pcm[::2]
    levels = []
    try:
        for j in range(0, len(down) - HOP + 1, HOP):
            row = env.feed(meter.measure(down[j : j + HOP].tobytes()))
            levels.append([round(x, 4) for x in row])
    finally:
        meter.close()
    (out / (name + ".json")).write_text(json.dumps(levels, separators=(",", ":")))
    return len(levels)
