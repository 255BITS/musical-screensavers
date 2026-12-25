"""The joints of two dancers on every frame of a film, by an open pose network.

    python -I waltz_track.py FRAMES DETECTOR POSE OUT.npz

FRAMES is a folder of numbered .jpg of one 320 x 240 film; DETECTOR and POSE are
folders with the safetensors of RT-DETR (PekingU/rtdetr_r50vd_coco_o365) and ViTPose
(usyd-community/vitpose-plus-large), both Apache 2.0. Keeps up to four people a
frame, best first: box (x0, y0, x1, y1, score), 17 COCO joints in pixels and
their scores. waltz_bars.py finds out who is who.
"""

import sys
from pathlib import Path

import numpy as np
import torch
import torch.nn.functional as F
from PIL import Image
from transformers import AutoImageProcessor, RTDetrForObjectDetection, VitPoseForPoseEstimation

DEVICE = "cuda"
W, H = 192, 256  # what the pose network looks at
OTHER_SIDE = [0, 2, 1, 4, 3, 6, 5, 8, 7, 10, 9, 12, 11, 14, 13, 16, 15]


def grid(rows, columns):
    return torch.meshgrid(torch.arange(rows, device=DEVICE), torch.arange(columns, device=DEVICE), indexing="ij")


def pose(net, img, boxes):
    """img 3 x h x w in 0..1, boxes n x 4 in its pixels."""
    mean = torch.tensor([0.485, 0.456, 0.406], device=DEVICE)[:, None, None]
    std = torch.tensor([0.229, 0.224, 0.225], device=DEVICE)[:, None, None]
    h, w = img.shape[1:]
    y, x = grid(H, W)
    looks, windows = [], []
    for x0, y0, x1, y1 in boxes:
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        bh = max(y1 - y0, (x1 - x0) * H / W) * 1.25
        bw = bh * W / H
        windows.append((cx, cy, bw, bh))
        looks.append(torch.stack([(cx + ((x + 0.5) / W - 0.5) * bw) / w * 2 - 1, (cy + ((y + 0.5) / H - 0.5) * bh) / h * 2 - 1], -1))
    crop = F.grid_sample(img[None].expand(len(looks), -1, -1, -1), torch.stack(looks).float(), mode="bicubic", align_corners=False, padding_mode="border")
    crop = (crop - mean) / std
    heat = lambda v: net(pixel_values=v, dataset_index=torch.zeros(len(v), dtype=torch.long, device=DEVICE)).heatmaps
    q = ((heat(crop) + heat(crop.flip(-1)).flip(-1)[:, OTHER_SIDE]) / 2).clamp(min=0)
    rows, columns = q.shape[2:]
    score, best = q.flatten(2).max(-1)
    px, py = best % columns, best // columns
    # the center of the light within three cells of the brightest one
    yy, xx = grid(rows, columns)
    near = ((xx - px[..., None, None]).abs() <= 3) & ((yy - py[..., None, None]).abs() <= 3)
    light = (q * near) ** 1.5
    total = light.sum((-1, -2)).clamp(min=1e-9)
    windows = torch.tensor(windows, device=DEVICE, dtype=torch.float32)
    at = [((light * v).sum((-1, -2)) / total + 0.5) / n - 0.5 for v, n in ((xx, columns), (yy, rows))]
    return torch.stack([windows[:, None, k] + at[k] * windows[:, None, 2 + k] for k in (0, 1)], -1).cpu().numpy(), score.cpu().numpy()


@torch.no_grad()
def main(frames, detector, poser, out):
    torch.set_num_threads(2)
    look = AutoImageProcessor.from_pretrained(detector)
    find = RTDetrForObjectDetection.from_pretrained(detector, use_safetensors=True).to(DEVICE).eval()
    net = VitPoseForPoseEstimation.from_pretrained(poser, use_safetensors=True).to(DEVICE).eval()
    files = sorted(Path(frames).glob("*.jpg"))
    boxes, joints, scores = [], [], []
    for k in range(0, len(files), 16):
        images = [Image.open(f).convert("RGB") for f in files[k : k + 16]]
        big = [i.resize((960, 720), Image.LANCZOS) for i in images]
        seen = look.post_process_object_detection(find(**look(images=big, return_tensors="pt").to(DEVICE)), target_sizes=torch.tensor([[240, 320]] * len(images)), threshold=0.2)
        for image, r in zip(images, seen):
            person = r["labels"] == 0
            b, s = r["boxes"][person].cpu().numpy(), r["scores"][person].cpu().numpy()
            order = np.argsort(-s)
            order = order[b[order, 3] - b[order, 1] > 50][:4]
            box, key, score = np.full((4, 5), np.nan), np.full((4, 17, 2), np.nan), np.zeros((4, 17))
            n = len(order)
            if n:
                box[:n] = np.c_[b[order], s[order]]
                img = torch.tensor(np.asarray(image).copy(), device=DEVICE).permute(2, 0, 1).float() / 255
                key[:n], score[:n] = pose(net, img, b[order])
            boxes.append(box)
            joints.append(key)
            scores.append(score)
    np.savez(out, box=np.array(boxes), key=np.array(joints), score=np.array(scores))


if __name__ == "__main__":
    main(*sys.argv[1:5])
