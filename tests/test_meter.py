"""Playback analysis uses only generated signals in these tests."""

import array
import json
import math
import os
import select
import subprocess
import tempfile
import time
import unittest
from pathlib import Path

from audio import meter


def tone(frequency, n=10, volume=7911, opposite=True):
    f = math.tau * frequency / meter.RATE
    for k in range(n):
        values = (
            int(volume * math.sin(f * (k * meter.HOP + i))) for i in range(meter.HOP)
        )
        yield array.array(
            "h", (j for v in values for j in (v, -v if opposite else v))
        ).tobytes()


class AudioTests(unittest.TestCase):
    def test_browser_meter(self):
        """The standalone local player should deliver the same cues as the TV."""
        try:
            fft = meter.Spectrum()
        except OSError as exc:
            self.skipTest(str(exc))
        blocks = list(tone(71, 14))
        blocks += list(tone(950, 11, 1500, False))
        blocks += [bytes(meter.FRAME)] * 8 + list(tone(7100, 18, 730))
        blocks += list(tone(173, 10, 12))
        try:
            env = meter.Envelopes()
            tv = [env.feed(fft.measure(block)) for block in blocks]
        finally:
            fft.close()
        probe = """
        import {readFileSync} from 'node:fs';
        import {musicMeter} from './examples/meter.mjs';
        const samples=readFileSync(0), meter=musicMeter();
        const side=ch => Float32Array.from({length:samples.length/4},
          (_,i)=>samples.readInt16LE(4*i+2*ch)/32768);
        const left=side(0),right=side(1),rows=[];
        for(let i=meter.hop;i<=left.length;i+=meter.hop)rows.push([...meter.read(left,right,i)]);
        process.stdout.write(JSON.stringify(rows));
        """
        player = json.loads(
            subprocess.check_output(
                ["node", "--input-type=module", "-e", probe],
                cwd=Path(__file__).resolve().parents[1],
                input=b"".join(blocks),
            )
        )
        self.assertEqual(len(player), len(tv))
        largest = max(
            abs(x - y)
            for a, b in zip(tv, player, strict=True)
            for x, y in zip(a, b, strict=True)
        )
        self.assertLess(largest, 0.00001)

    def test_spectrum(self):
        try:
            analyzer = meter.Spectrum()
        except OSError as exc:
            self.skipTest(str(exc))
        try:
            with self.assertRaises(ValueError):
                analyzer.measure(b"")
            frequencies = [
                46.875,
                94,
                156,
                240,
                400,
                700,
                1050,
                1800,
                2700,
                4100,
                5400,
                9100,
            ]
            for i, f in enumerate(frequencies):
                env = meter.Envelopes()
                for frame in tone(f, 16):
                    measured = analyzer.measure(frame)
                    levels = env.feed(measured)
                self.assertEqual(max(range(12), key=measured.__getitem__), i)
                self.assertEqual(max(range(12), key=levels[6:].__getitem__), i)
                self.assertGreater(levels[6 + i], 0.94)
                self.assertGreater(levels[0 if i < 3 else 1 if i < 8 else 2], 0.94)
                self.assertGreater(levels[4], 0.92)
            for frame in tone(700, 160, 0):
                levels = env.feed(analyzer.measure(frame))
            self.assertLess(max(levels), 0.00001)
        finally:
            analyzer.close()

    def test_transients(self):
        envelope = meter.Envelopes()
        kick = [0.0, 0.146] + [0.0] * 10
        self.assertGreater(envelope.feed(kick)[3], 0.72)
        for i in range(48):
            levels = envelope.feed(kick)
        self.assertLess(levels[3], 0.01)
        cymbal = [0.0] * 11 + [0.116]
        self.assertGreater(envelope.feed(cymbal)[5], 0.71)
        for _ in range(100):
            self.assertEqual(envelope.feed([0.0] * 12)[4], 0.0)
        self.assertGreater(envelope.feed(kick)[3], 0.72)

    def test_playback_only(self):
        sinks = "1 ordinary driver RUNNING\n2 hdmi-tv driver RUNNING\n3 silent driver SUSPENDED"
        sources = (
            "3 microphone input\n4 hdmi-tv.monitor driver\n5 ordinary.monitor driver"
        )
        inputs = "5 1\n7 2\n8 3"
        self.assertEqual(
            meter.choose_sink(sinks, inputs, "ordinary", sources), "ordinary.monitor"
        )
        self.assertEqual(
            meter.choose_sink(sinks, inputs, "missing", sources), "hdmi-tv.monitor"
        )
        self.assertIsNone(meter.choose_sink(sinks, "", "ordinary", sources))
        self.assertIsNone(meter.choose_sink(sinks, inputs, "ordinary", "1 microphone"))
        self.assertIsNone(meter.choose_sink(sinks, "7 3", "silent", "7 silent.monitor"))
        for illegal in [
            "microphone",
            "@DEFAULT_SOURCE@",
            "@DEFAULT@.monitor",
            "alsa_input.test",
        ]:
            with self.assertRaises(ValueError):
                meter.Reader(illegal, None)

    def test_record(self):
        for v in [0.9783, 0.0, 0.0051, 1.0, 4.0, -1.0]:
            r = meter.record([v] * 18)
            self.assertEqual(len(r), 112)
            row = json.loads(r)
            self.assertEqual(len(row), 19)
            self.assertLess(abs(row[0] - time.time() * 1000), 60)
            self.assertTrue(all(0 <= t <= 1 for t in row[1:7]))
            self.assertTrue(all(0 <= t <= 255 and isinstance(t, int) for t in row[7:]))
        with self.assertRaises(ValueError):
            meter.record([0.1] * 7)

    def test_demand(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "bands.json"
            view, events = meter.demand_file(path.parent)
            try:
                self.assertEqual(path.stat().st_mode & 0o777, 0o600)
                self.assertEqual(len(view), 112)
                self.assertFalse(select.select([events], [], [], 0)[0])
                view[:] = meter.record([0.546] * 18)
                self.assertEqual(json.loads(path.read_bytes())[1], 0.546)
                self.assertTrue(select.select([events], [], [], 0.25)[0])
            finally:
                os.close(events)
                view.close()
            path.unlink()
            path.symlink_to(Path(folder) / "another")
            with self.assertRaises(OSError):
                meter.demand_file(path.parent)
            self.assertFalse(path.exists())
