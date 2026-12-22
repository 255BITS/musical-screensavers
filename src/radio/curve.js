import { clamp, mix } from '../random.js';

// Round the corners of a list of points, except where one is given twice.
export function curve(flat, steps = 8, closed = false) {
  const p = [];
  for (let i = 0; i < flat.length; i += 2) p.push([flat[i], flat[i + 1]]);
  const out = [];
  const n = p.length,
    at = (i) => (closed ? p[(i + n) % n] : p[clamp(i, 0, n - 1)]);
  const same = (a, b) => a[0] === b[0] && a[1] === b[1];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = at(i),
      b = at(i + 1);
    if (same(a, b)) continue;
    const before = same(a, at(i - 1)) ? a : at(i - 1),
      after = same(b, at(i + 2)) ? b : at(i + 2);
    for (let k = 0; k < steps; k++) {
      const t = k / steps,
        s = 1 - t;
      const h = (j) => {
        const u = a[j] + (b[j] - before[j]) / 6,
          v = b[j] - (after[j] - a[j]) / 6;
        return s * s * s * a[j] + 3 * s * s * t * u + 3 * s * t * t * v + t * t * t * b[j];
      };
      out.push([h(0), h(1)]);
    }
  }
  out.push(at(closed ? 0 : n - 1));
  return out;
}
// The same line in n points at equal distances.
export function even(points, n, out = new Float32Array(2 * n)) {
  let total = 0;
  const far = [0];
  for (let i = 1; i < points.length; i++) {
    total += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
    far.push(total);
  }
  for (let i = 0, j = 0; i < n; i++) {
    const want = (total * i) / (n - 1);
    while (j < points.length - 2 && far[j + 1] < want) j++;
    const f = clamp((want - far[j]) / Math.max(1e-6, far[j + 1] - far[j]));
    out[2 * i] = mix(points[j][0], points[j + 1][0], f);
    out[2 * i + 1] = mix(points[j][1], points[j + 1][1], f);
  }
  return out;
}
