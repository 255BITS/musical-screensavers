"""How far the animal stands from where it stood in the first frame used.

    python -B training/gait/register.py SCANS

Each camera of a plate stood elsewhere along the track, so the animal sits a
little differently in every frame, by more than a mark made by eye can follow.
A patch of the rump and one of the shoulder (TRUNK, in frame pixels) are found
again in each frame by normalized correlation, frame by frame from the one
before. It prints the lines of SHIFTS in animal_marks.py: rump dx,dy and
shoulder dx,dy of every frame.
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).parent))
import animal_frames  # noqa: E402

# plate: (frames to follow, rump box, shoulder box) on the first of them
TRUNK = {
    "736": (range(16), (170, 120, 360, 390), (480, 170, 680, 370)),
    "737": (range(16), (150, 190, 340, 400), (480, 180, 660, 390)),
}


def load(scans, plate, i):
    """Half size, high passed: exposure differs from camera to camera."""
    im = animal_frames.frame(scans, plate, i)
    a = np.asarray(im.convert("L").resize((500, im.height // 2), Image.LANCZOS), float)
    pad = np.pad(a, 8, mode="edge").cumsum(0).cumsum(1)
    pad = np.pad(pad, ((1, 0), (1, 0)))
    w = 17
    mean = (pad[w:, w:] - pad[:-w, w:] - pad[w:, :-w] + pad[:-w, :-w]) / w**2
    out = a - mean[: a.shape[0], : a.shape[1]]
    return np.clip(out, -40, 40)


def find(image, patch, at, reach=60):
    """Where `patch`, last seen with its corner at `at`, is now."""
    h, w = patch.shape
    t = patch - patch.mean()
    best = (-2, at)
    for dy in range(-reach // 3, reach // 3 + 1):
        for dx in range(-reach, reach + 1):
            x, y = at[0] + dx, at[1] + dy
            if x < 0 or y < 0 or x + w > image.shape[1] or y + h > image.shape[0]:
                continue
            q = image[y : y + h, x : x + w]
            q = q - q.mean()
            score = float((q * t).sum() / np.sqrt((q * q).sum() * (t * t).sum() + 1e-9))
            # a small leaning to stay: the grid behind repeats
            score -= 2e-5 * (dx * dx + dy * dy) ** 0.5
            if score > best[0]:
                best = (score, (x, y))
    return best


def follow(scans, plate, frames, box):
    x0, y0, x1, y1 = (v // 2 for v in box)
    last = load(scans, plate, frames[0])
    at, out, scores = (x0, y0), [(0, 0)], []
    for i in frames[1:]:
        image = load(scans, plate, i)
        y1_, x1_ = min(at[1] + y1 - y0, last.shape[0]), min(at[0] + x1 - x0, last.shape[1])
        score, at = find(image, last[at[1] : y1_, at[0] : x1_], at)
        out.append(((at[0] - x0) * 2, (at[1] - y0) * 2))
        scores.append(score)
        last = image
    return out, min(scores)


def main(scans, plates):
    for plate in plates or TRUNK:
        frames, rump, shoulder = TRUNK[plate]
        a, sa = follow(scans, plate, list(frames), rump)
        b, sb = follow(scans, plate, list(frames), shoulder)
        print('SHIFTS["%s"] = """' % plate)
        print("\n".join("%d,%d %d,%d" % (*p, *q) for p, q in zip(a, b)))
        print('"""  # weakest match %.2f rump, %.2f shoulder' % (sa, sb))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2:])
