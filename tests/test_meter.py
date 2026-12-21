"""Playback analysis uses only generated signals in these tests."""

import array
import json
import math
import os
import select
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import patch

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

    def test_every_hop_is_published_one_hop_apart(self):
        page = bytearray(meter.RECORD_SIZE)
        publisher = meter.Publisher(page)
        hop = meter.HOP / meter.RATE
        row = lambda x: (x,) * 18
        level = lambda: json.loads(bytes(page))[5]
        publisher.push([row(0.1), row(0.2)], 10.0)
        self.assertEqual(level(), 0.1)
        self.assertAlmostEqual(publisher.deadline(), 10.0 + hop)
        publisher.tick(10.0 + hop / 2)
        self.assertEqual(level(), 0.1)
        publisher.tick(10.0 + hop)
        self.assertEqual(level(), 0.2)
        # Only the newest unsent hop survives a new chunk, so no backlog can form.
        publisher.push([row(0.3), row(0.4), row(0.5)], 10.043)
        publisher.push([row(0.6), row(0.7)], 10.07)
        self.assertEqual(level(), 0.5)
        self.assertEqual(publisher.hops, [row(0.6), row(0.7)])
        publisher.tick(10.2)
        publisher.tick(10.3)
        self.assertEqual(level(), 0.7)
        self.assertEqual(publisher.hops, [])
        publisher.push([row(0.8), row(0.9)], 11.0)
        publisher.reset(11.001)
        publisher.tick(11.1)
        self.assertEqual(level(), 0.0)

    def test_uneven_reads_lose_no_hop(self):
        # parec at a 2048-frame quantum: every 42.7 ms, reads of one, two and
        # three hops in turn. Then one hop arrives split over two quick reads.
        page = bytearray(meter.RECORD_SIZE)
        publisher = meter.Publisher(page)
        sent = []
        publisher.write = lambda values, now: sent.append((now, values[0]))
        reads = [(i * 0.0426, 1 + i % 3) for i in range(12)] + [(0.6, 1), (0.6001, 2)]
        count = 0
        for at, hops in reads:
            while publisher.hops and publisher.deadline() + 0.001 < at:
                publisher.tick(publisher.deadline() + 0.001)
            publisher.push([(count + i,) for i in range(hops)], at)
            count += hops
        while publisher.hops:
            publisher.tick(publisher.deadline())
        self.assertEqual([x for _, x in sent], list(range(count)))
        self.assertGreater(min(b - a for (a, _), (b, _) in zip(sent, sent[1:])), 0.01)

    def test_heartbeat_without_audio(self):
        page = bytearray(meter.RECORD_SIZE)
        publisher = meter.Publisher(page)
        with patch.object(meter.time, "time_ns", return_value=5_000_000):
            publisher.tick(100.0)
        self.assertEqual(json.loads(bytes(page))[0], 5)
        self.assertLess(publisher.deadline() - 100.0, 0.5)
        with patch.object(meter.time, "time_ns", return_value=9_000_000):
            publisher.tick(100.2)
            self.assertEqual(json.loads(bytes(page))[0], 5)
            publisher.tick(publisher.deadline())
        self.assertEqual(json.loads(bytes(page))[0], 9)

    def test_running_helper_beats_only_while_read(self):
        """The real loop, cut off from the audio server: no playback and no reader."""
        with tempfile.TemporaryDirectory() as home:
            root = Path(home) / ".steam/root/config/uioverrides/screensavers/midwinter-express"
            root.mkdir(parents=True)
            root.chmod(0o700)
            path = root / "bands.json"
            env = dict(os.environ, HOME=home, XDG_RUNTIME_DIR=home, PULSE_SERVER="unix:" + home + "/none")
            proc = subprocess.Popen(
                [sys.executable, "-B", meter.__file__], env=env, stderr=subprocess.DEVNULL
            )
            try:
                stamp = lambda: json.loads(path.read_bytes())[0]
                deadline = time.monotonic() + 5
                while not path.exists() or path.stat().st_size != meter.RECORD_SIZE:
                    self.assertLess(time.monotonic(), deadline)
                    time.sleep(0.02)
                time.sleep(0.3)  # Let the watch be armed, then ask as a viewer does.
                end = time.monotonic() + 2.0
                ages = []
                while time.monotonic() < end:
                    stamp()
                    time.sleep(0.1)
                    ages.append(time.time() * 1000 - stamp())
                self.assertLess(max(ages[1:]), 600)
                time.sleep(meter.DEMAND_TTL + 0.5)
                # This read wakes it again, but returns what it slept on.
                self.assertGreater(time.time() * 1000 - stamp(), 450)
            finally:
                proc.terminate()
                proc.wait(5)
