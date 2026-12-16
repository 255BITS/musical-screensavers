#!/usr/bin/env python3
"""Atomic per-user Steam install over SSH, or locally if no host is given.

Does not edit Steam's preferences or built-in files. Replacing an installation
requires the digest of the previously installed index to avoid losing edits.
"""

import argparse
import hashlib
import os
import shlex
import subprocess
import sys
import tempfile
from pathlib import Path

TITLE = "midwinter-express"


def install(data, old, new, remove=False):
    if hashlib.sha256(data).hexdigest() != new:
        raise SystemExit("Transfer hash mismatch")
    steam = Path.home() / ".steam/root"
    if not (steam / "steamui/screensavers").is_dir():
        raise SystemExit("No local Steam Game Mode screensavers directory")
    target = steam / "config/uioverrides/screensavers" / TITLE
    if target.is_symlink():
        raise SystemExit("Refusing to overwrite a symlink")
    if not remove:
        target.mkdir(mode=0o755, parents=True, exist_ok=True)
    path = target / "index.html"
    if path.is_symlink():
        raise SystemExit("Refusing to overwrite a symlink")
    if path.exists():
        digest = hashlib.sha256(path.read_bytes()).hexdigest()
        if remove:
            if digest != new:
                raise SystemExit("Installed HTML differs from this release. Leaving it alone.")
            if os.path.lexists(target / "bands.json"):
                raise SystemExit("Remove the optional meter before removing the screensaver.")
            path.unlink()
            if not any(target.iterdir()):
                target.rmdir()
            print("Removed", path)
            return
        if digest == new:
            print("Already installed", digest)
            return
        if old != digest:
            raise SystemExit(
                "Different version installed. Check its contents before giving --previous."
            )
    if remove:
        print("Already absent", path)
        return
    fd, tmp = tempfile.mkstemp(dir=target, suffix=".tmp")
    try:
        with os.fdopen(fd, "wb") as f:
            os.fchmod(fd, 0o644)
            f.write(data)
            f.flush()
            os.fsync(fd)
        os.replace(tmp, path)
    finally:
        Path(tmp).unlink(missing_ok=True)
    if hashlib.sha256(path.read_bytes()).hexdigest() != new:
        raise SystemExit("Installation hash mismatch")
    print("Installed", path, new)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--host")
    parser.add_argument("--identity", type=Path)
    parser.add_argument("--previous", default="")
    parser.add_argument("--remove", action="store_true")
    parser.add_argument("--stream-sha", help=argparse.SUPPRESS)
    args = parser.parse_args()
    if args.stream_sha:
        install(sys.stdin.buffer.read(), args.previous, args.stream_sha, args.remove)
        return
    src = Path(__file__).resolve().parents[1] / "dist" / TITLE / "index.html"
    data = src.read_bytes()
    sha = hashlib.sha256(data).hexdigest()
    if not args.host:
        install(data, args.previous, sha, args.remove)
        return
    command = [
        "ssh",
        "-T",
        "-oBatchMode=yes",
        "-oStrictHostKeyChecking=yes",
        "-oForwardAgent=no",
        "-oClearAllForwardings=yes",
        "-oConnectTimeout=8",
    ]
    if args.identity:
        command += ["-oIdentitiesOnly=yes", "-i", str(args.identity)]
    # Execute the same installer, with the HTML and its checksum on separate channels.
    remote = [
        "python3",
        "-IB",
        "-c",
        Path(__file__).read_text(),
        "--previous",
        args.previous,
        "--stream-sha",
        sha,
    ]
    if args.remove:
        remote.append("--remove")
    command += ["--", args.host, shlex.join(remote)]
    subprocess.run(command, input=data, check=True)


if __name__ == "__main__":
    main()
