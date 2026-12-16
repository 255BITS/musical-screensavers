#!/usr/bin/env python3
"""Install or remove the optional Bazzite Game Mode meter as the Steam user."""

import argparse
import json
import os
import subprocess
import tempfile
from pathlib import Path


def apply(root, files, remove):
    unit = "midwinter-audio.service"
    steam = root / ".steam/root/config/uioverrides/screensavers/midwinter-express"
    if not remove and not (steam / "index.html").is_file():
        raise SystemExit("Install the screensaver first")
    meter = steam / "bands.json"
    targets = [root / ".local/share/midwinter-express/meter.py", root / ".config/systemd/user" / unit]
    for target in targets:
        if target.is_symlink():
            raise SystemExit("Refusing to replace a symlink")
        if target.exists() and target.read_bytes() != files[target.name]:
            raise SystemExit(f"Review edits in {target} before updating the meter")
    if os.path.lexists(meter):
        if (
            meter.is_symlink()
            or not targets[0].exists()
            or not meter.is_file()
            or meter.stat().st_size != 112
        ):
            raise SystemExit("Different file present at bands.json")
        record = json.loads(meter.read_bytes())
        if not isinstance(record, list) or len(record) not in (7, 19):
            raise SystemExit("Unexpected meter content")

    def service(*args):
        subprocess.run(["systemctl", "--user", *args], check=True)

    if remove:
        if targets[-1].exists():
            service("disable", "--now", unit)
        meter.unlink(missing_ok=True)
        for path in targets:
            path.unlink(missing_ok=True)
        service("daemon-reload")
        return
    for path in targets:
        path.parent.mkdir(mode=0o700, exist_ok=True, parents=True)
        if not path.exists():
            with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
                f.write(files[path.name])
            os.replace(f.name, path)
    service("daemon-reload")
    service("enable", "--now", unit)
    service("is-active", unit)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--remove", action="store_true")
    args = parser.parse_args()
    src = Path(__file__).resolve().parents[1] / "audio"
    files = {name: (src / name).read_bytes() for name in ["meter.py", "midwinter-audio.service"]}
    apply(Path.home(), files, args.remove)
