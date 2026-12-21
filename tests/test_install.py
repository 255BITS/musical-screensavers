"""Exercise updates and removal in a private fake Steam home."""

import base64
import hashlib
import importlib.util
import json
import os
import re
import shlex
import subprocess
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

from tools.install import install, main, write
from tools.package import FILES, check_viewer, pack


def audio_installer():
    path = Path(__file__).resolve().parents[1] / "tools/audio-install.py"
    spec = importlib.util.spec_from_file_location("audio_install", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module.apply


class PackageTests(unittest.TestCase):
    def test_local_links_work_in_the_offline_kit(self):
        root = Path(__file__).resolve().parents[1]
        for name in FILES:
            if not name.endswith(".md"):
                continue
            text = (root / name).read_text(encoding="utf-8")
            for link in re.findall(r"\]\(([^ )]+)", text):
                path = link.partition("#")[0]
                if not path or "://" in path:
                    continue
                with self.subTest(name=name, path=path):
                    if path.endswith("/"):
                        self.assertTrue(any(p.startswith(path) for p in FILES))
                    else:
                        self.assertIn(path, FILES)

    def test_only_release_build_with_matching_digest(self):
        root = Path(__file__).resolve().parents[1]
        html = (root / "dist/midwinter-express/index.html").read_bytes()
        check_viewer(html)
        with self.assertRaisesRegex(ValueError, "release build"):
            check_viewer(b'<meta name="midwinter-debug" content="1">' + html)
        with self.assertRaisesRegex(ValueError, "damaged"):
            check_viewer(html.replace(b"<script>", b"<script> ", 1))
        with self.assertRaisesRegex(ValueError, "damaged"):
            check_viewer(html.split(b"</script>", 1)[0])


class InstallerTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.home = patch.dict(os.environ, HOME=folder.name)
        self.home.start()
        self.addCleanup(self.home.stop)
        steam = self.root / ".steam/root"
        (steam / "steamui/screensavers").mkdir(parents=True)
        self.target = steam / "config/uioverrides/screensavers/midwinter-express"
        self.html = self.target / "index.html"
        self.digest = hashlib.sha256(b"first").hexdigest()
        self.next = hashlib.sha256(b"next").hexdigest()

    @patch("builtins.print")
    def test_atomic_install_and_update(self, _):
        with self.assertRaises(SystemExit):
            install(b"first", "", self.next)
        self.assertFalse(self.target.exists())
        install(b"first", "", self.digest)
        self.assertEqual(self.html.read_bytes(), b"first")
        with self.assertRaises(SystemExit):
            install(b"next", "", self.next)
        self.assertEqual(self.html.read_bytes(), b"first")
        install(b"next", self.digest, self.next)
        self.assertEqual(self.html.read_bytes(), b"next")
        with self.assertRaises(SystemExit):
            install(b"first", "", self.digest, remove=True)
        (self.target / "keep.txt").write_text("retained")
        install(b"next", "", self.next, remove=True)
        self.assertFalse(self.html.exists())
        self.assertEqual((self.target / "keep.txt").read_text(), "retained")

    def test_no_symlinks(self):
        self.target.mkdir(parents=True)
        self.html.symlink_to(self.root / "unrelated")
        with self.assertRaises(SystemExit):
            install(b"first", "", self.digest)
        self.assertFalse((self.root / "unrelated").exists())

    @patch("builtins.print")
    @patch("subprocess.run")
    def test_optional_meter_is_independent(self, run, _):
        apply = audio_installer()
        files = {"meter.py": b"meter", "midwinter-audio.service": b"unit"}
        with self.assertRaises(SystemExit):
            apply(self.root, files, False)
        install(b"first", "", self.digest)
        apply(self.root, files, False)
        self.assertEqual(run.call_args_list[1].args[0][:4], ["systemctl", "--user", "enable", "--now"])
        path = self.root / ".local/share/midwinter-express/meter.py"
        self.assertEqual(path.read_bytes(), b"meter")
        path.write_bytes(b"user-changed")
        with self.assertRaises(SystemExit):
            apply(self.root, files, True)
        path.write_bytes(b"meter")
        (self.target / "bands.json").write_bytes(
            ("[" + ",".join(["0"] * 19) + "]").ljust(112).encode()
        )
        with self.assertRaises(SystemExit):
            install(b"first", "", self.digest, remove=True)
        apply(self.root, files, True)
        self.assertFalse(path.exists())
        self.assertTrue(self.html.exists())
        install(b"first", "", self.digest, remove=True)
        self.assertFalse(self.target.exists())

    @patch("builtins.print")
    def test_meter_upgrades_the_previous_release_only(self, _):
        repo = Path(__file__).resolve().parents[1]
        names = ["meter.py", "midwinter-audio.service"]
        # The release this one replaces, as committed.
        old = {}
        for name in names:
            try:
                old[name] = subprocess.check_output(
                    ["git", "-C", str(repo), "show", "b337277:audio/" + name], stderr=subprocess.DEVNULL
                )
            except (OSError, subprocess.CalledProcessError):
                self.skipTest("Needs the Git history")
        systemctl = patch("subprocess.run")
        run = systemctl.start()
        self.addCleanup(systemctl.stop)
        apply = audio_installer()
        new = {name: (repo / "audio" / name).read_bytes() for name in names}
        self.assertIn(b"Restart=always", new["midwinter-audio.service"])
        install(b"first", "", self.digest)
        paths = [
            self.root / ".local/share/midwinter-express/meter.py",
            self.root / ".config/systemd/user/midwinter-audio.service",
        ]
        apply(self.root, old, False)
        run.reset_mock()
        apply(self.root, new, False)
        self.assertEqual([p.read_bytes() for p in paths], [new[n] for n in names])
        calls = [c.args[0][2] for c in run.call_args_list]
        self.assertEqual(calls, ["daemon-reload", "enable", "restart", "is-active"])
        # One edited file stops the whole update before anything changes.
        paths[0].write_bytes(old["meter.py"])
        paths[1].write_bytes(old["midwinter-audio.service"] + b"# mine\n")
        with self.assertRaises(SystemExit):
            apply(self.root, new, False)
        self.assertEqual(paths[0].read_bytes(), old["meter.py"])
        self.assertTrue(paths[1].read_bytes().endswith(b"# mine\n"))


def release(label):
    """A small stand-in for an installed index and its weights file."""
    weights = json.dumps({"models": {label: label}}).encode()
    name = f"weights-{hashlib.sha256(weights).hexdigest()[:16]}.json"
    html = f'<script>fetch("./{name}")</script>'.encode()
    return html, weights, name, hashlib.sha256(html).hexdigest()


class WeightsInstallTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        home = patch.dict(os.environ, HOME=folder.name)
        home.start()
        self.addCleanup(home.stop)
        silence = patch("builtins.print")
        silence.start()
        self.addCleanup(silence.stop)
        steam = self.root / ".steam/root"
        (steam / "steamui/screensavers").mkdir(parents=True)
        self.target = steam / "config/uioverrides/screensavers/midwinter-express"

    def files(self):
        return {p.name: p.read_bytes() for p in self.target.iterdir()}

    def put(self, edition, previous="", **options):
        html, weights, _, sha = edition
        install(html, previous, sha, weights=weights, **options)

    def expect(self, edition):
        return {"index.html": edition[0], edition[2]: edition[1]}

    def test_upgrade_from_a_single_file_and_between_releases(self):
        old = hashlib.sha256(b"single").hexdigest()
        install(b"single", "", old)
        first, second = release("first"), release("second")
        with self.assertRaises(SystemExit):
            self.put(first)
        self.assertEqual(self.files(), {"index.html": b"single"})
        self.put(first, old)
        self.assertEqual(self.files(), self.expect(first))
        self.put(second, first[3])
        self.assertEqual(self.files(), self.expect(second))

    def test_weights_must_match_the_index(self):
        html, _, _, sha = release("first")
        with self.assertRaisesRegex(SystemExit, "do not match"):
            install(html, "", sha, weights=release("second")[1])
        self.assertFalse(self.target.exists())

    def test_interrupted_update_keeps_the_old_release_working(self):
        first, second = release("first"), release("second")
        self.put(first)

        def stop_at_index(path, data):
            if path.name == "index.html":
                raise OSError("unplugged")
            write(path, data)

        with patch("tools.install.write", stop_at_index), self.assertRaises(OSError):
            self.put(second, first[3])
        self.assertEqual(self.files(), self.expect(first) | {second[2]: second[1]})
        self.put(second, first[3])
        self.assertEqual(self.files(), self.expect(second))

    def test_reinstall_restores_missing_weights(self):
        first = release("first")
        self.put(first)
        (self.target / first[2]).unlink()
        self.put(first)
        self.assertEqual(self.files(), self.expect(first))

    def test_edited_and_linked_weights_are_left_alone(self):
        first, second = release("first"), release("second")
        self.put(first)
        path = self.target / first[2]
        path.write_bytes(b"edited")
        for remove in (False, True):
            with self.assertRaisesRegex(SystemExit, "weights differ"):
                self.put(first, remove=remove)
        self.put(second, first[3])
        self.assertEqual(path.read_bytes(), b"edited")
        (self.target / second[2]).unlink()
        (self.target / second[2]).symlink_to(self.root / "unrelated")
        with self.assertRaisesRegex(SystemExit, "symlink"):
            self.put(second)
        self.assertFalse((self.root / "unrelated").exists())

    def test_remove_takes_both_files(self):
        first = release("first")
        self.put(first)
        (self.target / "bands.json").write_bytes(b"[]")
        with self.assertRaisesRegex(SystemExit, "meter"):
            self.put(first, remove=True)
        self.assertEqual(len(self.files()), 3)
        (self.target / "bands.json").unlink()
        self.put(first, remove=True)
        self.assertFalse(self.target.exists())
        # A removal cut short after the index can be repeated.
        self.put(first)
        (self.target / "index.html").unlink()
        self.put(first, remove=True)
        self.assertFalse(self.target.exists())

    def test_remote_install_sends_both_files_and_checks_them(self):
        first = release("first")
        source = self.root / "kit/dist/midwinter-express"
        source.mkdir(parents=True)
        (source / "index.html").write_bytes(first[0])
        (source / first[2]).write_bytes(first[1])
        script = Path(__file__).resolve().parents[1] / "tools/install.py"
        (self.root / "kit/tools").mkdir()
        (self.root / "kit/tools/install.py").write_bytes(script.read_bytes())
        sent = []
        with (
            patch("tools.install.__file__", str(self.root / "kit/tools/install.py")),
            patch("sys.argv", ["install.py", "--host", "tv"]),
            patch("subprocess.run", lambda *args, **kwargs: sent.append((args[0], kwargs["input"]))),
        ):
            main()
        ((command, payload),) = sent
        remote = [sys.executable, *shlex.split(command[-1])[1:]]

        def receive(data):
            return subprocess.run(remote, input=data, capture_output=True)

        for damaged in (payload[:-1], payload[1:], payload[:-1] + b"?"):
            self.assertIn(b"mismatch", receive(damaged).stderr)
            self.assertFalse(self.target.exists())
        self.assertEqual(receive(payload).returncode, 0)
        self.assertEqual(self.files(), self.expect(first))


class WeightsPackageTests(unittest.TestCase):
    def test_both_editions_and_weights_are_packed_and_summed(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            for name in FILES:
                (root / name).parent.mkdir(parents=True, exist_ok=True)
                (root / name).write_bytes(b"x")
            (root / "package.json").write_text('{"version": "0"}')

            def viewer(script):
                sha = base64.b64encode(hashlib.sha256(script).digest())
                return b"'sha256-" + sha + b"'<script>" + script + b"</script>"

            _, weights, name, _ = release("first")
            dist = root / "dist/midwinter-express"
            (dist / "index.html").write_bytes(viewer(f'"./{name}"'.encode()))
            (dist / "standalone.html").write_bytes(viewer(b"all of it"))
            (dist / name).write_bytes(weights)
            with zipfile.ZipFile(pack(root)) as z:
                sums = z.read("midwinter-express-0/SHA256SUMS").decode()
                for path in ("index.html", "standalone.html", name):
                    key = "dist/midwinter-express/" + path
                    data = z.read("midwinter-express-0/" + key)
                    self.assertIn(f"{hashlib.sha256(data).hexdigest()}  {key}\n", sums)
            (dist / name).write_bytes(b"damaged")
            with self.assertRaisesRegex(ValueError, "Damaged weights"):
                pack(root)
