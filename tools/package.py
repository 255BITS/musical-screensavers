"""Package the Steam installation and the optional offline player kit."""

import base64
import hashlib
import json
import re
import zipfile
from pathlib import Path

FILES = (
    "INSTALL.md",
    "audio/meter.py",
    "audio/midwinter-audio.service",
    "dist/midwinter-express/index.html",
    "dist/midwinter-express/standalone.html",
    "tools/install.py",
    "tools/attach-player.mjs",
    "PLAYER.md",
    "previews/player-buttons.jpg",
    "previews/gravity-string.png",
    "examples/playlist.js",
    "examples/meter.mjs",
    "models/letterpress/alphabets.bin",
    "models/faces/faces.bin",
    "models/grafts/grafts.bin",
    "src/refraction.js",
    "src/transport/press.js",
    "src/transport/network.js",
    "src/transport/stamps.js",
    "src/transport/art.js",
    "src/transport/ink.js",
    "src/transport/phrase.js",
    "src/transport/exposure.js",
    "src/transport/flight.js",
    "src/transport/flourishes.js",
    "src/transport/glass.js",
    "src/transport/inlay.js",
    "src/transport/light.js",
    "src/transport/lightwriting.js",
    "src/transport/materials.js",
    "src/transport/nibs.js",
    "src/transport/inertia.js",
    "src/transport/links.js",
    "src/transport/release.js",
    "src/transport/wake.js",
    "src/transport/groove.js",
    "src/transport/pressure.js",
    "src/transport/quills.js",
    "src/transport/setting.js",
    "src/transport/contour.js",
    "src/transport/vessels.js",
    "src/transport/seals.js",
    "src/transport/controls.js",
    "src/transport/cast/archive.js",
    "src/transport/cast/casts.js",
    "src/transport/cast/engine.js",
    "src/transport/cast/field.js",
    "src/transport/cast/glsl.js",
    "src/transport/cast/graft.js",
    "src/transport/cast/hearths.js",
    "src/transport/cast/kinetic.js",
    "src/transport/cast/living.js",
    "src/transport/cast/nights.js",
    "src/transport/cast/optics.js",
    "src/transport/cast/reef.js",
    "src/transport/cast/sculpture.js",
    "src/transport/cast/seasons.js",
    "src/transport/cast/space.js",
    "src/transport/cast/writing.js",
    "tools/audio-install.py",
    "notices/ParticleGAN-MIT.txt",
    "notices/three-MIT.txt",
    "notices/fflate-MIT.txt",
    "notices/lettering.txt",
    "notices/faces.txt",
)


def check_viewer(html):
    # The viewer itself is compressed. Development builds are marked
    # outside the payload so they cannot slip into the installer ZIP.
    header, opening, rest = html.partition(b"<script>")
    script, closing, _ = rest.partition(b"</script>")
    if b'name="midwinter-debug"' in header or b"window.preview" in script:
        raise ValueError("Use a release build of Midwinter Express")
    digest = base64.b64encode(hashlib.sha256(script).digest())
    if not opening or not closing or b"'sha256-" + digest + b"'" not in header:
        raise ValueError("Missing or damaged viewer script")


def weights_file(root, html):
    """The installed index names its weights after their digest."""
    names = set(re.findall(rb"weights-[0-9a-f]{16}\.json", html))
    if len(names) != 1:
        raise ValueError("The installed viewer must name one weights file")
    name = "dist/midwinter-express/" + names.pop().decode()
    data = (root / name).read_bytes()
    if not name.endswith(f"weights-{hashlib.sha256(data).hexdigest()[:16]}.json"):
        raise ValueError("Damaged weights file")
    return name, data


def pack(root):
    info = json.loads((root / "package.json").read_text())
    name = f"midwinter-express-{info['version']}"
    dest = root / f"dist/{name}.zip"
    entries = {p: (root / p).read_bytes() for p in FILES}
    for key in ("index.html", "standalone.html"):
        check_viewer(entries["dist/midwinter-express/" + key])
    key, data = weights_file(root, entries["dist/midwinter-express/index.html"])
    entries[key] = data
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
