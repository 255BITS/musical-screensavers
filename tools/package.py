"""Package the Steam installation and the optional offline player kit."""

import hashlib
import json
import zipfile
from pathlib import Path

FILES = (
    "INSTALL.md",
    "audio/meter.py",
    "audio/midwinter-audio.service",
    "dist/midwinter-express/index.html",
    "tools/install.py",
    "tools/attach-player.mjs",
    "PLAYER.md",
    "previews/player-buttons.jpg",
    "examples/playlist.js",
    "models/letterpress/alphabets.bin",
    "src/transport/press.js",
    "src/transport/network.js",
    "src/transport/stamps.js",
    "src/transport/art.js",
    "src/transport/ink.js",
    "src/transport/phrase.js",
    "src/transport/vessels.js",
    "src/transport/seals.js",
    "src/transport/controls.js",
    "tools/audio-install.py",
    "notices/ParticleGAN-MIT.txt",
    "notices/three-MIT.txt",
    "notices/fflate-MIT.txt",
    "notices/lettering.txt",
)


def pack(root):
    info = json.loads((root / "package.json").read_text())
    name = f"midwinter-express-{info['version']}"
    dest = root / f"dist/{name}.zip"
    entries = {p: (root / p).read_bytes() for p in FILES}
    assert b"Midwinter performance" not in entries["dist/midwinter-express/index.html"]
    assert b"window.preview" not in entries["dist/midwinter-express/index.html"]
    entries["SHA256SUMS"] = "".join(
        f"{hashlib.sha256(data).hexdigest()}  {key}\n" for key, data in entries.items()
    ).encode()
    with zipfile.ZipFile(dest.with_suffix(".tmp"), "w") as z:
        for key, data in entries.items():
            header = zipfile.ZipInfo(f"{name}/{key}")
            header.external_attr = 0o100644 << 16
            z.writestr(
                header, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9
            )
    with zipfile.ZipFile(dest.with_suffix(".tmp")) as z:
        assert z.testzip() is None
        assert all(z.read(f"{name}/{p}") == data for p, data in entries.items())
    dest.with_suffix(".tmp").replace(dest)
    return dest


if __name__ == "__main__":
    print(pack(Path(__file__).resolve().parents[1]))
