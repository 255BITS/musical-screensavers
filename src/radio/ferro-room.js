// What the liquid keeps to itself: how far a spike may reach before it would
// pierce the pool, hang out over the rim or run into the body of the liquid,
// and the splash where a shape that sank strikes the pool. Plain geometry, but
// for the course of the splash in time, which is the recorded knock of
// contact.js (a thrown cube, not a liquid).
const { sqrt, max, min, PI, cbrt, exp } = Math;
const smooth = (x) => {
  const k = max(0, min(1, x));
  return k * k * (3 - 2 * k);
};

const stride = 5; // Points of the line to a segment tried against

// The room along the normal (nr, ny) from the point (r, y) of the line, whose
// points are [r, y] pairs running from the rim to the middle.
export function room(line, r, y, nr, ny, rim) {
  let far = 9;
  if (ny < -0.05) far = min(far, max(0, y) / -ny);
  if (nr > 0.05) far = min(far, max(0, rim + 0.08 - r) / nr);
  if (nr < -0.05) far = min(far, r / -nr);
  const last = line.length / 2 - 1;
  for (let i = 0; i < last; i += stride) {
    const j = min(last, i + stride),
      ax = line[2 * i],
      ay = line[2 * i + 1],
      dx = line[2 * j] - ax,
      dy = line[2 * j + 1] - ay;
    // Only what faces the spike: the far side has spikes of its own, so half the way.
    const facing = nr * dy - ny * dx;
    if (facing > -1e-6) continue;
    // Cross(ray, segment) is -facing.
    const t = ((ax - r) * dy - (ay - y) * dx) / facing,
      u = ((ax - r) * ny - (ay - y) * nr) / facing;
    if (t > 0.08 && u >= 0 && u <= 1) far = min(far, 0.55 * t);
  }
  return far;
}

// How much liquid stands above the pool along the line, 0 to 1.
export function bulk(line) {
  let volume = 0;
  for (let i = 0; i < line.length - 2; i += 2) {
    const r = (line[i] + line[i + 2]) / 2;
    volume += PI * r * r * max(0, line[i + 3] - line[i + 1]);
  }
  return min(1, cbrt(volume) / 2);
}

const out = [0, 0, 0],
  middle = [0, 0, 0],
  grid = 48;
export class Splash {
  constructor(touch) {
    this.touch = touch;
    this.since = -9;
    this.until = -1;
    this.answer = null;
    this.hits = 0;
    this.crown = new Float64Array(grid);
  }
  strike(amount, t, calm) {
    const touch = this.touch;
    if (!touch || amount < 0.15) return;
    touch.step(t, calm);
    this.answer = touch.knock('sink' + this.hits++, { vn: 1.2 * amount, size: 0.5, slow: 1.1 }, this.answer);
    if (touch.mark(middle, 1.5 * amount, 0.55, this.answer, 2.3, t) >= 0) {
      this.since = t;
      this.until = t + 2.8;
    }
  }
  // How much the liquid's own grain and spikes are hushed, 0 to 1.
  hush(t) {
    const age = t - this.since;
    return age < 0 || age > 2.8 ? 0 : smooth(age / 0.45) * smooth((2.8 - age) / 1.3);
  }
  // A rounded crown that runs out to the rim and thins, and a short jet where the
  // mass went in. Their course in time is the knock's.
  raise(line, t, rim, calm) {
    if (t > this.until) return;
    this.touch.step(t, calm);
    const h = this.crown,
      cell = rim / (grid - 1);
    for (let j = 0; j < grid; j++) {
      this.touch.touched(j * cell, 0, 0, t, out);
      h[j] = max(0, -1.3 * out[1]) * min(1, (grid - 1 - j) / 8);
    }
    // Liquid has no corners: spread it, and let no flank stand up like a wall.
    for (let pass = 0; pass < 24; pass++) {
      let before = h[1];
      for (let j = 0; j < grid - 1; j++) {
        const here = h[j];
        h[j] = 0.25 * before + 0.5 * here + 0.25 * h[j + 1];
        before = here;
      }
    }
    for (let j = 1; j < grid; j++) h[j] = min(h[j], h[j - 1] + 0.4 * cell);
    for (let j = grid - 2; j >= 0; j--) h[j] = min(h[j], h[j + 1] + 0.4 * cell);
    this.touch.touched(0, 0, 0, t, out);
    const jet = max(0, -out[0]);
    for (let i = 0; i < line.length; i += 2) {
      const r = line[i],
        x = max(0, min(grid - 1.001, r / cell)),
        j = x | 0,
        low = smooth((0.9 - line[i + 1]) / 0.8);
      line[i + 1] += (h[j] + (h[j + 1] - h[j]) * (x - j) + jet * exp(-((r / 0.2) ** 2))) * low;
    }
  }
}
