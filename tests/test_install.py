"""Exercise updates and removal in a private fake Steam home."""

import hashlib
import importlib.util
import os
import re
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from tools.install import install
from tools.package import FILES, check_viewer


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
