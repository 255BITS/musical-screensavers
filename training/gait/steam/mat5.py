"""Just enough of the MATLAB 5 file format to read arrays, cells and structs."""
import struct, zlib
import numpy as np
KIND = {1: "i1", 2: "u1", 3: "i2", 4: "u2", 5: "i4", 6: "u4", 7: "f4", 9: "f8", 12: "i8", 13: "u8", 16: "u1", 17: "u2", 18: "u4"}

def element(b, at):
    tag, size = struct.unpack_from("<II", b, at)
    if tag >> 16:  # a small one: its data stands in the tag
        return tag & 0xFFFF, b[at + 4 : at + 4 + (tag >> 16)], at + 8
    pad = 0 if tag == 15 else -size % 8
    return tag, b[at + 8 : at + 8 + size], at + 8 + size + pad

def parts(b):
    at = 0
    while at < len(b):
        tag, data, at = element(b, at)
        yield tag, data

def matrix(b):
    if not b: return None
    p = list(parts(b))
    flags = struct.unpack_from("<I", p[0][1])[0] & 0xFF
    dims = np.frombuffer(p[1][1], "<i4")
    if flags == 1: return [matrix(d) for _, d in p[3:]]
    if flags == 2:
        n = struct.unpack("<i", p[3][1])[0]
        names = [p[4][1][i : i + n].split(b"\0")[0].decode() for i in range(0, len(p[4][1]), n)]
        vals = [matrix(d) for _, d in p[5:]]
        rows = [dict(zip(names, vals[i : i + len(names)])) for i in range(0, len(vals), len(names))]
        return rows[0] if len(rows) == 1 else rows
    if flags == 4: return "".join(map(chr, np.frombuffer(p[3][1], KIND[p[3][0]])))
    if flags > 15: raise ValueError(f"class {flags}")
    return np.frombuffer(p[3][1], "<" + KIND[p[3][0]]).astype(float).reshape(dims, order="F")

def load(path):
    b = open(path, "rb").read()[128:]
    out = {}
    for tag, data in parts(b):
        if tag == 15: _, data, _ = element(zlib.decompress(data), 0)
        name = [d for _, d in parts(data)][2]
        out[name.decode()] = matrix(data)
    return out
