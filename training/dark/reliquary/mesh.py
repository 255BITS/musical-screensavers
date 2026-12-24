"""Turn a scan (STL, OBJ, zipped or not) into points with normals sampled evenly over its surface.
    python -I mesh.py RAW NAME OUT.npz [POINTS]"""
import io, sys, zipfile
import numpy as np

def stl(b):
    n = int(np.frombuffer(b[80:84], "<u4")[0])
    if len(b) == 84 + 50 * n:
        t = np.frombuffer(b, np.dtype([("n", "<f4", 3), ("v", "<f4", (3, 3)), ("a", "<u2")]), n, 84)
        return t["v"].astype(np.float32)
    rows = [l.split()[1:4] for l in b.splitlines() if l.strip().startswith(b"vertex")]
    return np.array(rows, np.float32).reshape(-1, 3, 3)

def obj(b):
    v, f = [], []
    for l in b.splitlines():
        if l.startswith(b"v "): v.append(l.split()[1:4])
        elif l.startswith(b"f "):
            c = [int(x.split(b"/")[0]) for x in l.split()[1:]]
            for i in range(1, len(c) - 1): f.append((c[0], c[i], c[i + 1]))
    v, f = np.array(v, np.float32), np.array(f, np.int64)
    f = np.where(f > 0, f - 1, f + len(v))
    return v[f]

def ply(b):
    head, body = b.split(b"end_header\n", 1); raise SystemExit("ply")

def read(path):
    b = open(path, "rb").read()
    if b[:2] == b"PK":
        z = zipfile.ZipFile(io.BytesIO(b))
        names = [i for i in z.infolist() if i.filename.lower().endswith((".stl", ".obj")) and "__MACOSX" not in i.filename]
        i = max(names, key=lambda i: i.file_size)
        assert i.file_size < 3e9
        return read_bytes(z.read(i), i.filename)
    return read_bytes(b, path)

def read_bytes(b, name):
    return obj(b) if name.lower().endswith(".obj") or b.lstrip()[:1] in b"#vmog" and not b[:5] == b"solid" and b"\nv " in b[:4000] else stl(b)

def sample(tri, n, seed=0):
    g = np.random.default_rng(seed)
    e = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]).astype(np.float64)
    a = np.sqrt((e ** 2).sum(1)); ok = a > 0
    tri, e, a = tri[ok], e[ok], a[ok]
    c = np.cumsum(a)
    i = np.minimum(np.searchsorted(c, (np.arange(n) + g.random(n)) / n * c[-1]), len(a) - 1)
    u = g.random((n, 2)); s = np.sqrt(u[:, :1])
    t = tri[i]
    p = t[:, 0] * (1 - s) + t[:, 1] * (s * (1 - u[:, 1:])) + t[:, 2] * (s * u[:, 1:])
    return p.astype(np.float32), (e[i] / a[i, None]).astype(np.float32)

if __name__ == "__main__":
    tri = read(sys.argv[1])
    p, m = sample(tri, int(sys.argv[4]) if len(sys.argv) > 4 else 2000000)
    lo, hi = np.quantile(p, .0005, 0), np.quantile(p, .9995, 0)
    print(sys.argv[2], len(tri), "size", (hi - lo).round(3), flush=True)
    np.savez(sys.argv[3], p=p, n=m, size=hi - lo)
