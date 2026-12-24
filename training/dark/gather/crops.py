"""Choose windows that are filled with vivid skin. crops.py <raw> <out.npz> <sheet.jpg> <count> <clip folder>

Candidates come from colour and detail. A CLIP model then looks at the whole window and at each
quarter of it, and all five must be a wing, a shell or a crystal: no fingers, leaves or sand."""
import sys
from multiprocessing import Pool
from pathlib import Path

import numpy as np
from PIL import Image

SIZE = 256


def windows(f):
    try:
        im = Image.open(f).convert("RGB")
    except OSError:
        return []
    w, h = im.size
    rng = np.random.default_rng(int(f.stem[:8], 16))
    got = []
    for _ in range(110):
        s = int(rng.choice([128, 160, 200, 260, 340]))
        if s > min(h, w):
            continue
        y, x = int(rng.integers(h - s + 1)), int(rng.integers(w - s + 1))
        v = np.asarray(im.resize((64, 64), Image.BOX, (x, y, x + s, y + s)), np.float32) / 255
        sat, light = v.max(-1) - v.min(-1), v @ np.float32([0.3, 0.59, 0.11])
        quarters = [np.s_[i : i + 32, j : j + 32] for i in (0, 32) for j in (0, 32)]
        flat = min(light[q].std() + sat[q].std() for q in quarters)
        full = np.asarray(im.crop((x + s // 4, y + s // 4, x + 3 * s // 4, y + 3 * s // 4)).convert("L"), np.float32) / 255
        if (v.min(-1) > 0.6).mean() > 0.05 or flat < 0.05 or np.abs(np.diff(full, 2, axis=1)).mean() < 0.007:
            continue
        # Brown and leaf green are what the world round the animal is made of.
        r, g, b = v[..., 0], v[..., 1], v[..., 2]
        dull = ((r > g) & (g > b) & (sat < 0.45) & (light > 0.12)).mean() + ((g > r) & (r > 1.25 * b) & (sat < 0.5)).mean()
        dark = min(0.5, (light < 0.14).mean())
        vivid = np.quantile(sat, 0.6) + 0.35 * dark + 0.6 * light.std() - 0.55 * dull
        if vivid > 0.22:
            got.append((float(vivid), y, x, s))
    got.sort(reverse=True)
    return [(np.asarray(im.crop((x, y, x + s, y + s)).resize((SIZE, SIZE), Image.LANCZOS)), f.stem, (y, x, s), v) for v, y, x, s in got[:16]]


good = ["a close-up of the shiny metallic shell of a jewel beetle", "a close-up of a colourful iridescent butterfly wing", "a close-up of the metallic body of a cuckoo wasp or orchid bee", "a close-up of glittering peacock or hummingbird feathers", "a soap film with interference colours", "an iridescent mineral such as labradorite or bismuth", "a close-up of iridescent abalone shell", "a black butterfly wing with glowing coloured bands", "wing veins and scales of a butterfly, macro"]
bad = ["a green leaf with veins", "plants and grass", "soil, sand and small stones", "tree bark or wood", "a human finger or hand", "a flower with petals", "a blurred background", "a plain coloured surface", "legs and antennae of an insect", "a rock", "dry twigs", "fur or hair", "a wire mesh or cloth", "a printed label", "a small insect far away", "blue sky"]

if __name__ == "__main__":
    import torch
    from transformers import CLIPModel, CLIPTokenizer

    F = torch.nn.functional
    files = sorted(Path(sys.argv[1]).glob("*.jpg"))
    with Pool(16) as pool:
        got = [x for r in pool.imap(windows, files, 8) for x in r]
    c, n, b, vivid = (np.array([g[k] for g in got]) for k in range(4))
    print(len(files), "pictures", len(c), "candidates", flush=True)
    model = CLIPModel.from_pretrained(sys.argv[5], use_safetensors=True).cuda().eval()
    words = CLIPTokenizer.from_pretrained(sys.argv[5])(good + bad, padding=True, return_tensors="pt").to("cuda")
    pick = lambda o: o if torch.is_tensor(o) else o.pooler_output
    mean = torch.tensor([0.48145466, 0.4578275, 0.40821073], device="cuda")[None, :, None, None]
    sd = torch.tensor([0.26862954, 0.26130258, 0.27577711], device="cuda")[None, :, None, None]
    with torch.no_grad():
        text = F.normalize(pick(model.get_text_features(**words)), dim=-1)

        def likely(x):
            x = (F.interpolate(x, size=224, mode="bilinear", antialias=True) - mean) / sd
            with torch.autocast("cuda"):
                e = F.normalize(pick(model.get_image_features(pixel_values=x)).float(), dim=-1)
            return (100 * e @ text.T).softmax(-1)[:, : len(good)].sum(-1)

        score = []
        for i in range(0, len(c), 128):
            x = torch.tensor(c[i : i + 128], device="cuda").permute(0, 3, 1, 2).float() / 255
            p = [likely(x)] + [likely(x[:, :, u : u + 144, v : v + 144]) for u in (0, 112) for v in (0, 112)]
            score.append((0.4 * p[0] + 0.6 * torch.stack(p[1:]).amin(0)).cpu())
    p = torch.cat(score).numpy()
    kept, order = {}, []
    for i in np.argsort(-(p + 0.6 * vivid)):
        if p[i] < 0.8:
            continue
        mine, (y, x, s) = kept.setdefault(n[i], []), b[i]
        if len(mine) >= 4 or any(max(abs(y + s / 2 - Y - S / 2), abs(x + s / 2 - X - S / 2)) < 0.4 * max(s, S) for Y, X, S in mine):
            continue
        mine.append((y, x, s))
        order.append(i)
    print(len(order), "pass, from", len(kept), "pictures")
    order = np.array(order[: int(sys.argv[4])])
    np.savez(sys.argv[2], x=c[order], name=n[order])
    k = np.random.default_rng(1).permutation(len(order))[:96]
    s = c[order][k][:, ::2, ::2]
    Image.fromarray(np.concatenate([np.concatenate(list(s[i : i + 16]), 1) for i in range(0, 96, 16)])).save(sys.argv[3])
    print("kept", len(order), "from", len(set(n[order])))
