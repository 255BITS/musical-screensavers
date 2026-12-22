import { TAU, clamp, mix } from '../random.js';

// One closed line, described by a table of frames. Two strands lie opposite
// each other across a ring and wind about it by an odd number of half turns,
// so the end of the first is the start of the second and the line is a knot:
// one half turn gives a plain loop, three a trefoil, five a five-pointed knot.
// Bring the strands together and their edges meet everywhere: the knot is a
// Moebius band that somebody cut down the middle.
export const samples = 512;
export const wide = 0.43;
const ring = 1.78,
  reach = 0.9;
const smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));

export class Knot {
  constructor() {
    // centre, half width / across, radius of the wire / normal, how far open
    this.data = new Float32Array(samples * 4 * 3);
    this.line = new Float32Array(samples * 3);
  }
  // half: half turns. open: 0..1, the seam has parted this far from `from`.
  // wire: 0..1, the band has drawn in to a round wire. roll: turn about the line.
  build({
    half,
    open,
    wire,
    from = 0,
    roll = 0.9,
    spin = 0,
    swell = 0,
    breath = [0, 0, 0],
    figure,
    blend = 0,
    turn,
  }) {
    const { data, line } = this;
    const w = mix(mix(wide, 0.17, blend), 0.0004, wire),
      tube = mix(0.036, 0.15, wire);
    const gap = 0.24;
    for (let i = 0; i < samples; i++) {
      const u = i / samples,
        a = 2 * TAU * u;
      const away = Math.abs((((((a - from) / TAU) % 1) + 1.5) % 1) - 0.5) * 2;
      const part = smooth((open * (1 + gap) - away) / gap);
      const f = 0.5 * half * a + spin;
      const r =
        mix(w, reach + swell, part) +
        part * (breath[0] * Math.sin(a) + breath[1] * Math.cos(2 * a) + breath[2] * Math.sin(3 * a));
      const cx = Math.cos(a),
        cy = Math.sin(a),
        ex = Math.cos(f),
        ez = Math.sin(f);
      let x = cx * (ring + r * ex),
        y = cy * (ring + r * ex),
        z = r * ez;
      [x, y, z] = turn(x, y, z);
      const [p, q, s] = turn(cx * ex, cy * ex, ez);
      if (blend > 0) {
        x = mix(x, figure[3 * i], blend);
        y = mix(y, figure[3 * i + 1], blend);
        z = mix(z, figure[3 * i + 2], blend);
      }
      line.set([x, y, z], 3 * i);
      data.set([x, y, z, w], 4 * i);
      data.set([p, q, s, tube], 4 * (samples + i));
      data[4 * (2 * samples + i) + 3] = part;
    }
    for (let i = 0; i < samples; i++) {
      const a = 3 * ((i + 1) % samples),
        b = 3 * ((i + samples - 1) % samples),
        k = 4 * (samples + i),
        n = 4 * (2 * samples + i);
      let tx = line[a] - line[b],
        ty = line[a + 1] - line[b + 1],
        tz = line[a + 2] - line[b + 2];
      const l = Math.hypot(tx, ty, tz) || 1;
      tx /= l;
      ty /= l;
      tz /= l;
      let ex = data[k],
        ey = data[k + 1],
        ez = data[k + 2];
      if (blend > 0.5) [ex, ey, ez] = figure.across(tx, ty, tz);
      const d = ex * tx + ey * ty + ez * tz;
      ex -= d * tx;
      ey -= d * ty;
      ez -= d * tz;
      const m = Math.hypot(ex, ey, ez) || 1;
      ex /= m;
      ey /= m;
      ez /= m;
      const nx = ty * ez - tz * ey,
        ny = tz * ex - tx * ez,
        nz = tx * ey - ty * ex;
      const v = blend > 0.5 ? 0 : roll * data[n + 3],
        c = Math.cos(v),
        s = Math.sin(v);
      data[k] = c * ex + s * nx;
      data[k + 1] = c * ey + s * ny;
      data[k + 2] = c * ez + s * nz;
      data[n] = c * nx - s * ex;
      data[n + 1] = c * ny - s * ey;
      data[n + 2] = c * nz - s * ez;
    }
  }
}

// Smooth closed curve through a list of [x, y] control points.
export function trace(points, out, place) {
  const n = points.length,
    at = [0];
  for (let i = 0; i < n; i++) {
    const a = points[i],
      b = points[(i + 1) % n];
    at.push(at[i] + Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])) ** 1.6 + 1e-4);
  }
  let k = 0;
  const count = out.length / 3;
  for (let i = 0; i < count; i++) {
    const s = (i / count) * at[n];
    while (at[k + 1] < s) k++;
    const t = (s - at[k]) / (at[k + 1] - at[k]);
    const [a, b, c, d] = [-1, 0, 1, 2].map((j) => points[(k + j + n) % n]);
    const f = (j) =>
      0.5 *
      (2 * b[j] +
        (c[j] - a[j]) * t +
        (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t +
        (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
    out.set(place(f(0), f(1), b.length > 2 ? f(2) : 0), 3 * i);
  }
  return out;
}
