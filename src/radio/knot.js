import { TAU, clamp, mix } from '../random.js';

// One closed line, described by a table of frames. Two strands lie opposite
// each other across a ring and wind about it by an odd number of half turns,
// so the end of the first is the start of the second and the line is a knot:
// one half turn gives a plain loop, three a trefoil, five a five-pointed knot.
// Bring the strands together and their edges meet everywhere: the knot is a
// Moebius band that somebody cut down the middle.
export const samples = 1024;
export const wide = 0.43;
const ring = 1.78,
  reach = 0.9;
const smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));

export class Knot {
  constructor() {
    // centre, half width / across, radius of the wire / normal, how far open
    this.data = new Float32Array(samples * 4 * 3);
    this.line = new Float32Array(samples * 3);
    this.over = new Float32Array(samples);
    this.speed = 0.29;
  }
  // The magnet in the ribbon pulls the bead along. Gravity works against
  // the drive on a climb and adds to it on descent. Sample the tangent in
  // world space so a turn of the knot changes which part is downhill.
  stepWeight(phase, drive, dt) {
    const i = Math.floor((phase % 1) * samples);
    const a = 3 * ((i + samples - 1) % samples);
    const b = 3 * ((i + 1) % samples);
    const dy = this.line[b + 1] - this.line[a + 1];
    const ds = Math.hypot(this.line[b] - this.line[a], dy, this.line[b + 2] - this.line[a + 2]);
    if (ds < 1e-6) return 0; // No ribbon until the first frame.
    const target = Math.max(0.08, drive - 0.24 * dy / ds);
    this.speed += (target - this.speed) * -Math.expm1(-2.2 * dt);
    return (dt * this.speed) / Math.max(5, ds * samples * 0.5);
  }
  // half: half turns. open: 0..1, the seam has parted this far from `from`.
  // wire: 0..1, the band has drawn in to a round wire. roll: turn about the line.
  // figure: another course for the line, with its own frames and widths. The band
  // runs over to it from both ends at once until, at wound = 1, all of it is there.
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
    wound = 0,
    turn,
  }) {
    const { data, line } = this;
    const gap = 0.24;
    const shrink = mix(1, 0.45, wound),
      raise = 1.5 * smooth(1.6 * wound);
    for (let i = 0; i < samples; i++) {
      const u = i / samples,
        a = 2 * TAU * u;
      const away = Math.abs((((((a - from) / TAU) % 1) + 1.5) % 1) - 0.5) * 2;
      const part = smooth((open * (1 + gap) - away) / gap);
      const f = 0.5 * half * a + spin;
      const w = mix(wide, 0.0004, wire);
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
      let over = 0;
      if (wound > 0) {
        // 0 at the end that goes first, 1 halfway round.
        const late = 1 - Math.abs(2 * u - 1);
        over = smooth((wound * (1 + flight) - late) / flight);
        x = mix(x * shrink, figure.line[3 * i], over);
        y = mix(y * shrink + raise, figure.line[3 * i + 1], over);
        z = mix(z * shrink, figure.line[3 * i + 2], over);
      }
      line.set([x, y, z], 3 * i);
      data.set([x, y, z, wound > 0 ? mix(w * mix(1, 0.6, wound), figure.wide[i], over) : w], 4 * i);
      data.set([p, q, s, mix(0.036, 0.15, wire)], 4 * (samples + i));
      data[4 * (2 * samples + i) + 3] = part;
      this.over[i] = over;
    }
    for (let i = 0; i < samples; i++) {
      const a = 3 * ((i + 1) % samples),
        b = 3 * ((i + samples - 1) % samples),
        k = 4 * (samples + i),
        n = 4 * (2 * samples + i),
        over = this.over[i];
      let tx = line[a] - line[b],
        ty = line[a + 1] - line[b + 1],
        tz = line[a + 2] - line[b + 2];
      const l = Math.hypot(tx, ty, tz) || 1;
      tx /= l;
      ty /= l;
      tz /= l;
      const square = (x, y, z) => {
        const d = x * tx + y * ty + z * tz;
        x -= d * tx;
        y -= d * ty;
        z -= d * tz;
        const m = Math.hypot(x, y, z) || 1;
        return [x / m, y / m, z / m];
      };
      const [ex, ey, ez] = over < 1 ? square(data[k], data[k + 1], data[k + 2]) : across(figure, i, square);
      const nx = ty * ez - tz * ey,
        ny = tz * ex - tx * ez,
        nz = tx * ey - ty * ex;
      let v = roll * data[n + 3];
      if (over >= 1) v = 0;
      else if (over > 0) {
        // Turn about the line from the one frame to the other. Where that is half
        // a turn the band could go either way: there it is thin.
        const [px, py, pz] = across(figure, i, square);
        const to = Math.atan2(px * nx + py * ny + pz * nz, px * ex + py * ey + pz * ez);
        const way = (((((to - v) / TAU) % 1) + 1.5) % 1) - 0.5;
        v += TAU * way * over;
        data[4 * i + 3] *= 1 - 3.6 * over * (1 - over) * (0.35 + 0.65 * smooth((Math.abs(way) - 0.3) / 0.18));
      }
      const c = Math.cos(v),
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
// This much of the band is under way at once.
const flight = 0.3;
const across = ({ across: e }, i, square) => square(e[3 * i], e[3 * i + 1], e[3 * i + 2]);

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
