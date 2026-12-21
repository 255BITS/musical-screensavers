#!/usr/bin/env python3
"""Atomic per-user Steam install over SSH, or locally if no host is given.

Does not edit Steam's preferences or built-in files. Replacing an installation
requires the digest of the previously installed index to avoid losing edits.
The index names its weights file after that file's digest. It is written first,
so an interrupted update leaves the previous installation working.
"""

import argparse
import hashlib
import os
import re
import shlex
import subprocess
import sys
import tempfile
from pathlib import Path

TITLE = "midwinter-express"
WEIGHTS = re.compile(r"weights-([0-9a-f]{16})\.json")


def referenced(html):
    """The weights file an index asks for. A single-file index has none."""
    names = {m.group().decode() for m in re.finditer(WEIGHTS.pattern.encode(), html)}
    if len(names) > 1:
        raise SystemExit("The HTML names more than one weights file")
    return names.pop() if names else None


def intact(path):
    """A weights file of ours, still matching the digest in its name."""
    match = WEIGHTS.fullmatch(path.name)
    if not match or path.is_symlink() or not path.is_file():
        return False
    return hashlib.sha256(path.read_bytes()).hexdigest().startswith(match[1])


def write(path, data):
    fd, tmp = tempfile.mkstemp(dir=path.parent, suffix=".tmp")
    try:
        with os.fdopen(fd, "wb") as f:
            os.fchmod(fd, 0o644)
            f.write(data)
            f.flush()
            os.fsync(fd)
        os.replace(tmp, path)
    finally:
        Path(tmp).unlink(missing_ok=True)
    # Make the rename durable before anything which depends on it.
    folder = os.open(path.parent, os.O_RDONLY)
    try:
        os.fsync(folder)
    finally:
        os.close(folder)
    if path.read_bytes() != data:
        raise SystemExit("Installation hash mismatch")


def prune(target, keep=None):
    if not target.is_dir():
        return
    for path in target.iterdir():
        if path.name == keep or not WEIGHTS.fullmatch(path.name):
            continue
        if intact(path):
            path.unlink()
        else:
            print("Leaving an edited or linked file", path)


def install(data, old, new, remove=False, weights=b""):
    if hashlib.sha256(data).hexdigest() != new:
        raise SystemExit("Transfer hash mismatch")
    name = referenced(data)
    if name and not remove:
        if name != f"weights-{hashlib.sha256(weights).hexdigest()[:16]}.json":
            raise SystemExit("Weights do not match the HTML")
    steam = Path.home() / ".steam/root"
    if not (steam / "steamui/screensavers").is_dir():
        raise SystemExit("No local Steam Game Mode screensavers directory")
    target = steam / "config/uioverrides/screensavers" / TITLE
    if target.is_symlink():
        raise SystemExit("Refusing to overwrite a symlink")
    if not remove:
        target.mkdir(mode=0o755, parents=True, exist_ok=True)
    path = target / "index.html"
    table = target / name if name else None
    if path.is_symlink() or (table and table.is_symlink()):
        raise SystemExit("Refusing to overwrite a symlink")
    if table and table.exists() and not intact(table):
        raise SystemExit("Installed weights differ from this release. Leaving them alone.")
    digest = hashlib.sha256(path.read_bytes()).hexdigest() if path.exists() else None
    if remove:
        if digest is not None:
            if digest != new:
                raise SystemExit("Installed HTML differs from this release. Leaving it alone.")
            if os.path.lexists(target / "bands.json"):
                raise SystemExit("Remove the optional meter before removing the screensaver.")
            path.unlink()
        prune(target)
        if target.is_dir() and not any(target.iterdir()):
            target.rmdir()
        print("Removed" if digest else "Already absent", path)
        return
    if digest not in (None, new, old):
        raise SystemExit("Different version installed. Check its contents before giving --previous.")
    if table and not table.exists():
        write(table, weights)
    if digest != new:
        write(path, data)
    prune(target, name)
    print("Already installed" if digest == new else f"Installed {path}", new)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--host")
    parser.add_argument("--identity", type=Path)
    parser.add_argument("--previous", default="")
    parser.add_argument("--remove", action="store_true")
    parser.add_argument("--stream-sha", help=argparse.SUPPRESS)
    parser.add_argument("--stream-split", type=int, help=argparse.SUPPRESS)
    parser.add_argument("--weights-sha", help=argparse.SUPPRESS)
    args = parser.parse_args()
    if args.stream_sha:
        payload = sys.stdin.buffer.read()
        data, weights = payload[: args.stream_split], payload[args.stream_split :]
        if hashlib.sha256(weights).hexdigest() != args.weights_sha:
            raise SystemExit("Transfer hash mismatch")
        install(data, args.previous, args.stream_sha, args.remove, weights)
        return
    src = Path(__file__).resolve().parents[1] / "dist" / TITLE
    data = (src / "index.html").read_bytes()
    sha = hashlib.sha256(data).hexdigest()
    name = referenced(data)
    weights = (src / name).read_bytes() if name else b""
    if not args.host:
        install(data, args.previous, sha, args.remove, weights)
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
    # Execute the same installer. The HTML and weights share stdin, split at the
    # HTML length, with their checksums on a separate channel.
    remote = [
        "python3",
        "-IB",
        "-c",
        Path(__file__).read_text(),
        "--previous",
        args.previous,
        "--stream-sha",
        sha,
        "--stream-split",
        str(len(data)),
        "--weights-sha",
        hashlib.sha256(weights).hexdigest(),
    ]
    if args.remove:
        remote.append("--remove")
    command += ["--", args.host, shlex.join(remote)]
    subprocess.run(command, input=data + weights, check=True)


if __name__ == "__main__":
    main()
