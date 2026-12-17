import { clamp, mix, TAU } from './random.js';
const { cos, sin } = Math;
const range = (x) => clamp(x * 0.5 + 0.5);

// Each draw describes a whole family of branches. Replicate one generated
// arm six times, so even rare growth patterns still look like ice crystals.
export function growCrystal(models, rng, count) {
  const c = models.nets.lace.sample(rng, 0.42);
  const segments = [];
  let total = 0;
  function line(x, y, u, v, z = 0, endZ = z) {
    total += Math.hypot(u - x, v - y);
    segments.push([x, y, u, v, z, endZ, total]);
  }
  const length = mix(0.121, 0.328, range(c[0])),
    angle = mix(0.58, 1.44, range(c[1]));
  const n = 2 + Math.floor(range(c[2]) * 3.99),
    core = 0.13 + range(c[3]) * 0.28;
  const tips = range(c[4]),
    split = range(c[5]),
    thick = 0.48 + 0.47 * range(c[6]);
  const lace = c[7] > 0;
  line(0, 0, 0, 1);
  for (const side of [-1, 1]) {
    line(0, core * 0.74, side * core * 0.54, core * 0.9);
    if (lace) line(0, core * 1.4, side * core * 0.54, core * 0.9);
    if (tips > 0.47) line(0, 0.992, side * 0.033, 0.935);
    for (let j = 0; j < n; j++) {
      const u = j / (n - 1),
        y = mix(core + 0.054, 0.868, u);
      const len = Math.min(length * (1.06 - u * (0.82 - 0.22 * tips)), y * 0.471);
      const phi = angle + (0.24 * split - 0.12) * u;
      const x = side * len * sin(phi),
        dy = len * cos(phi);
      line(0, y, x, y + dy, 0, 0.069 * u);
      if (j < n - 1 || tips > 0.7) {
        const v = 0.37 + split * 0.32;
        const root = v * x,
          base = y + dy * v;
        line(root, base, root + side * 0.028, base + len * thick * 0.57, 0.069 * u, 0.062);
        if (lace) line(root, base, x * 0.87, y - 0.043, 0.032, -0.055);
      }
    }
  }
  const out = new Float32Array(count * 3);
  const tilt = (rng() - 0.5) * 0.73;
  const arm = Array.from({ length: Math.ceil(count / 6) }, (_, i) => {
    const dist = ((i + rng()) / Math.ceil(count / 6)) * total;
    const j = segments.findIndex((s) => s[6] >= dist);
    const [x, y, u, v, z, w, end] = segments[j];
    const prev = j ? segments[j - 1][6] : 0;
    const f = clamp((dist - prev) / (end - prev));
    return [mix(x, u, f), mix(y, v, f), mix(z, w, f)];
  });
  for (let i = 0; i < count; i++) {
    const [x, y, z] = arm[Math.floor(i / 6)];
    const a = ((i % 6) * TAU) / 6 + tilt;
    out[3 * i] = cos(a) * x + sin(a) * y;
    out[3 * i + 1] = -sin(a) * x + cos(a) * y;
    out[3 * i + 2] = z + 0.052 * (rng() - 0.5);
  }
  return out;
}

// Decorations for a rotating conical tree, distributed by the double ribbon.
export function helix(models, rng, n) {
  const out = new Float32Array(n * 3),
    v = new Float32Array(2);
  const twist = TAU * (3.8 + 2.64 * rng()),
    spin = rng() < 0.5 ? -1 : 1;
  for (let i = 0; i < n; i++) {
    if (i < n * 0.08) {
      models.nets.star.sample(rng, 0.016, v);
      out[3 * i] = v[0] * 0.14;
      out[3 * i + 1] = 0.91 + 0.14 * v[1];
      out[3 * i + 2] = 0.026 * rng();
    } else {
      models.nets.ribbon.sample(rng, 0.08, v);
      const h = clamp(0.5 + v[0] * 0.482);
      const r = 0.044 + 0.822 * h + v[1] * 0.044;
      const a = (h * twist + (v[1] > 0.1 ? 1.2 : 0) + v[1] * 0.64) * spin;
      out[3 * i] = sin(a) * r;
      out[3 * i + 1] = 0.813 - 1.704 * h + v[1] * 0.12;
      out[3 * i + 2] = cos(a) * r;
    }
  }
  return out;
}

export const motifs = [
  'crystal',
  'stag',
  'star',
  'bauble',
  'fir',
  'bell',
  'cane',
  'gift',
  'snowman',
  'gingerbread',
  'dove',
  'stocking',
  'sleigh',
  'lace',
  'helix',
];
const colors = {
  crystal: [0x75caff, 0xd6faff, 0x5df9ee],
  stag: [0xff9336, 0xffdb75, 0xe98149],
  star: [0xffba19, 0xffe4a1, 0xf77021],
  bauble: [0xff1e33, 0xea1a58, 0xf14b23],
  fir: [0x2bf09e, 0x14e5b7, 0x72ae42],
  lace: [0x56d9ff, 0xb694ff, 0x9deafa],
  bell: [0xff920b, 0xffe084, 0xff7941],
  cane: [0xf21d43, 0xff6942, 0xee3063],
  gift: [0xff2a56, 0x40cfa2, 0xff5e12],
  snowman: [0x81d5ff, 0xc3f4ff, 0x4cc7ee],
  gingerbread: [0xff9b3a, 0xf47412, 0xffca76],
  dove: [0xffeeb2, 0x89eaff, 0xffbd84],
  stocking: [0xff1437, 0x35ea9d, 0xff3855],
  sleigh: [0xffae35, 0xff344a, 0xffdb80],
  helix: [0xffb420, 0x38efba, 0xff3a18],
};
export function pose(models, name, rng, count, verse) {
  const palette = colors[name];
  const tint = palette[Math.floor(rng() * palette.length)];
  if (name === 'lace') return { name, tint, xyz: growCrystal(models, rng, count) };
  if (name === 'helix') return { name, tint, xyz: helix(models, rng, count) };
  // Keep the same point budget for a duet. Both bells get their own
  // latent draws, with a shared suspension angle and spacing from Verse.
  if (name === 'bell' && verse?.[10] > 0) {
    const xyz = new Float32Array(count * 3);
    const split = Math.floor(count / 2);
    const lean = 0.31 + 0.113 * verse[8];
    const gap = 0.48 + 0.055 * verse[10];
    for (const side of [-1, 1]) {
      const offset = side < 0 ? 0 : split * 3;
      const part = pose(models, name, rng, side < 0 ? split : count - split).xyz;
      for (let i = 0; i < part.length; i += 3) {
        const x = part[i],
          y = part[i + 1];
        xyz[offset + i] = gap * side + 0.565 * (x * cos(lean) - side * y * sin(lean));
        xyz[offset + i + 1] = 0.565 * (y * cos(lean) + side * x * sin(lean));
        xyz[offset + i + 2] = part[i + 2] * 0.66;
      }
    }
    return { name, tint, xyz, gap };
  }
  const net = models.nets[name],
    xyz = new Float32Array(count * 3);
  const start = Math.floor(rng() * net.count),
    stride = 1 + 2 * Math.floor(rng() * (net.count / 2));
  const tilt = ['star', 'crystal'].includes(name) ? (rng() - 0.5) * 0.85 : (rng() - 0.5) * 0.141;
  const mirror = ['stag', 'cane', 'dove', 'sleigh', 'stocking'].includes(name) && rng() < 0.5 ? -1 : 1;
  const width = 0.942 + rng() * 0.105,
    depth = 0.04 + rng() * 0.148;
  for (let i = 0; i < count; i++) {
    const a = (start + stride * i) % net.count;
    net.between(a, Math.floor(rng() * net.count), rng() * 0.021, xyz, 3 * i);
    const x = xyz[3 * i] * mirror,
      y = xyz[3 * i + 1];
    xyz[3 * i] = width * (x * cos(tilt) + y * sin(tilt));
    xyz[3 * i + 1] = -x * sin(tilt) + y * cos(tilt);
    xyz[3 * i + 2] = (rng() - 0.5) * depth;
  }
  return { name, tint, xyz, mirror };
}
