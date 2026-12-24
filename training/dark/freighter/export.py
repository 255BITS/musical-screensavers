"""Write the network for the browser: export.py <best.pt> <folder>

NEB1: the magic, then 6 x u16 (particles, latent, style, layers, 0, 0); f32 particles, and for
each layer the scales of its rows and its bias; then the weights as bytes."""
import hashlib, json, struct, sys
from pathlib import Path
import numpy as np, torch
from nebula import DENSE, FEATURES, Painter, SIDE, look_up

KEEP = 112  # particles with the most colors and holes in them; the others are one fog from end to end, which drowns the ship

got = torch.load(sys.argv[1], map_location="cpu", weights_only=True); out = Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
net = Painter(); net.load_state_dict(got["net"]); z = got["z"]
with torch.no_grad():
    at = torch.rand(1, 4096, 3, generator=torch.Generator().manual_seed(3)); spread = []
    for one in z.split(1):
        dense, color = net.decode(look_up(net.planes(one), at)); v = dense / (3 + dense); w = (v / v.sum())[..., None]
        shown = color.square(); hue = shown / (shown.sum(-1, keepdim=True) + 0.05); spread.append(((hue - (hue * w).sum(1, keepdim=True)).square() * w).sum().sqrt() * v.std())
    kept = torch.stack(spread).topk(KEEP).indices.sort().values
z = z[kept].numpy()
layers = [net.a[0], net.a[2], net.seed, net.open]
for r in net.r: layers += [r.a, r.g, r.b, r.h] + ([r.k] if hasattr(r.k, "weight") else [])
layers += [net.o, net.d1, net.d2]
floats, whole = [z.astype("<f4").ravel()], []
with torch.no_grad():
    for layer in layers:
        w = layer.weight.numpy(); flat = w.reshape(len(w), -1); scale = np.maximum(abs(flat).max(1), 1e-8) / 127
        q = np.clip(np.rint(flat / scale[:, None]), -127, 127).astype(np.int8); bias = np.zeros(len(w)) if layer.bias is None else layer.bias.numpy()
        floats += [scale.astype("<f4"), bias.astype("<f4")]; whole.append(q.ravel()); layer.weight.copy_(torch.tensor((q * scale[:, None]).reshape(w.shape), dtype=torch.float32))
    body = b"NEB1" + struct.pack("<6H", *z.shape, layers[0].weight.shape[0], len(layers), 0, 0) + b"".join(v.tobytes() for v in floats) + b"".join(v.tobytes() for v in whole)
    p = net.planes(torch.tensor(z[[1, -1]])); dense, color = net.decode(torch.stack([p[1, :, 5, 9], p[1, :, 77, 30]]))
(out / "nebula.bin").write_bytes(body)
record = dict(name="nebula", recipe="unified_v21", particlegan="da0ae7bd4eb186fb7d7a91a0857103f9884c8ae8", format="NEB1", count=len(z), z_dim=z.shape[1], side=SIDE, features=FEATURES, dense=DENSE,
              data="ESA/Hubble and ESA/Webb pictures of nebulae, CC BY 4.0, see training/dark/freighter.md", selected=got["step"], validation=got["history"], sha256=hashlib.sha256(body).hexdigest(),
              reference=dict(row=KEEP - 1, planes=[round(float(v), 5) for v in p[1].flatten()[::9973]], dense=[round(float(v), 4) for v in dense], color=[round(float(v), 4) for v in color.flatten()]))
(out / "nebula.json").write_text(json.dumps(record, indent=1) + "\n"); print(len(body), "bytes", len(layers), "layers")
