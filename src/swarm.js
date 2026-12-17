import { clamp, mix, smooth, TAU, random } from './random.js';
import { pose, motifs } from './sculptures.js';
import { listen, quiet, verseIndex } from './score.js';
const { sin, cos, sqrt, floor, exp } = Math;
const SIDE = 36,
  DEPTH = 8,
  CELLS = SIDE * SIDE * DEPTH;
export const dances = ['ripple', 'pendulum', 'sail', 'braid', 'rivers', 'flight'];

// Route nearby lights together when a new sculpture is chosen. Each
// destination is used once. The generated sculpture itself stays intact.
export function arrange(start, end) {
  const count = start.length / 3;
  const from = Uint16Array.from({ length: count }, (_, i) => i);
  const to = from.slice();
  const points = new Float32Array(end.length);
  function divide(i, j, axis) {
    if (j - i <= 1) {
      const a = from[i] * 3,
        b = to[i] * 3;
      points[a] = end[b];
      points[a + 1] = end[b + 1];
      points[a + 2] = end[b + 2];
      return;
    }
    from.subarray(i, j).sort((a, b) => start[a * 3 + axis] - start[b * 3 + axis]);
    to.subarray(i, j).sort((a, b) => end[a * 3 + axis] - end[b * 3 + axis]);
    const middle = (i + j) >>> 1;
    divide(i, middle, 1 - axis);
    divide(middle, j, 1 - axis);
  }
  divide(0, count, 0);
  return points;
}

// Integrate in world space. No starting trajectory or frame index is
// needed to keep flying. The velocity grid lets neighbors carry one another
// through turns without a quadratic scan of the flock.
export class Swarm {
  constructor(models, seed, n = 2048) {
    this.models = models;
    this.rng = random(seed);
    this.n = n;
    this.pos = new Float32Array(n * 3);
    this.velocity = new Float32Array(n * 3);
    this.origin = new Float32Array(n * 3);
    this.traits = new Float32Array(n * 8);
    this.delay = new Float32Array(n);
    this.color = new Float32Array(n);
    this.cell = new Int32Array(n);
    this.grid = new Float32Array(CELLS * 6);
    this.hits = new Uint16Array(CELLS);
    this.route = new Float32Array(12);
    this.seen = [];
    this.moves = [];
    this.age = 0;
    this.speed = 0;
    this.turn = 0;
    this.yaw = 0;
    this.spin = 0;
    this.verse = listen(models.nets.verse, this.rng, quiet);
    this.hold = 4.04 + 1.53 * this.verse[6];
    this.isMoving = false;
    this.count = 0;
    this.target = this.pick();
    this.previous = this.target.tint;
    const rng = this.rng;
    for (let i = 0; i < n; i++) {
      models.nets.kindle.sample(rng, 0.26, this.traits, i * 8);
      this.delay[i] = rng();
      this.color[i] = 1;
      for (let j = 0; j < 3; j++) {
        this.pos[3 * i + j] = this.target.xyz[3 * i + j] * 3.35 + (rng() - 0.5) * 0.19;
        this.velocity[3 * i + j] = this.traits[i * 8 + j] * 1.24;
      }
    }
    this.loose = 0;
    this.progress = 1;
    this.pressure = 0;
    this.orbits = [];
  }
  pick() {
    const options = motifs.filter(
      (name) => !this.seen.includes(name) && (this.models.nets[name] || name === 'lace' || name === 'helix')
    );
    const name = options[verseIndex(this.verse, options.length)];
    this.seen.unshift(name);
    this.seen.length = Math.min(3, this.seen.length);
    return pose(this.models, name, this.rng, this.n, this.verse);
  }
  depart(air) {
    const rng = this.rng,
      nets = this.models.nets;
    this.count++;
    this.age = 0;
    this.isMoving = true;
    this.previous = this.target.tint;
    this.origin.set(this.pos);
    const v = listen(nets.verse, rng, air.phrase.sound, this.verse);
    this.target = this.pick();
    this.target.xyz = arrange(this.origin, this.target.xyz);
    nets.flight.sample(rng, 0.37, this.route);
    const p = nets.draft.sample(rng, 0.36);
    const candidates = dances.filter((m) => !this.moves.includes(m));
    this.mode = candidates[floor(clamp(0.5 + 0.19 * p[4] + 0.44 * v[11], 0, 0.9999) * candidates.length)];
    this.moves.unshift(this.mode);
    this.moves.length = Math.min(2, this.moves.length);
    this.sign = p[5] + air.rotation * 0.6 + v[7] < 0 ? -1 : 1;
    this.duration = clamp(3.64 + 0.68 * p[0] - 0.61 * v[5] - 0.29 * air.energy, 2.67, 4.88);
    this.hold = clamp(4.78 + 0.91 * p[7] + 2.39 * v[6], 3.03, 7.16);
    this.orbits = Array.from({ length: 3 + floor(rng() * 5) }, () => nets.flight.sample(rng, 0.44));
    this.spin = TAU * (0.68 + 0.31 * v[5]) * this.sign;
    this.waves = 2 + floor(1.925 + 1.9 * v[9]);
    this.pressure = 0;
    this.progress = 0;
    for (let i = 0; i < this.n; i++) {
      const offset = 3 * i,
        k = 8 * i;
      nets.kindle.sample(rng, 0.33, this.traits, k);
      this.delay[i] = clamp(0.5 + rng() * 0.19 + this.traits[k + 3] * 0.34 + this.pos[offset] * p[2] * 0.059);
      this.color[i] = 0;
    }
  }
  updateGrid() {
    const { grid, hits, pos, cell, velocity } = this;
    grid.fill(0);
    hits.fill(0);
    for (let i = 0; i < this.n; i++) {
      const j = i * 3;
      const k =
        clamp(floor(pos[j] * 2.62 + 18), 0, 35) +
        SIDE *
          (clamp(floor(pos[j + 1] * 2.62 + 18), 0, 35) + SIDE * clamp(floor(pos[j + 2] * 1.19 + 4), 0, 7));
      cell[i] = k;
      hits[k]++;
      const c = k * 6;
      grid[c] += pos[j];
      grid[c + 1] += pos[j + 1];
      grid[c + 2] += pos[j + 2];
      grid[c + 3] += velocity[j];
      grid[c + 4] += velocity[j + 1];
      grid[c + 5] += velocity[j + 2];
    }
  }
  step(dt, air) {
    this.age += dt;
    const music = air.spectrum;
    if (!this.isMoving) {
      this.pressure += dt * (1 + 0.37 * air.energy);
      if (air.justBeat) this.pressure += 0.23 + air.pulse * 0.14;
      if (
        this.age > 2.58 &&
        (this.pressure > this.hold || (air.justBeat && this.pressure > this.hold * 0.66))
      )
        this.depart(air);
    }
    const moving = this.isMoving;
    const u = moving ? clamp(this.age / this.duration) : 1;
    this.progress = u;
    const free = moving ? smooth(0, 0.32, u) * (1 - smooth(0.55, 0.976, u)) : 0;
    this.loose = free;
    this.turn += dt * (air.rotation * 0.34 + air.wind * 0.21 + 0.12);
    this.yaw += dt * (this.target.name === 'helix' ? 0.72 : 0.117) * (0.7 + air.energy * 0.48);
    const yaw = this.target.name === 'helix' ? this.yaw : 0.19 * sin(this.yaw);
    const ca = cos(yaw),
      sa = sin(yaw);
    const cx = 0.53 * sin(this.turn) + air.wind * 0.24,
      cy = 0.14 * cos(air.phase * 0.69) + air.response[5] * 0.11;
    const scale =
      3.29 +
      0.094 * sin(air.phase * 1.31) +
      0.087 * music.bass +
      0.172 * air.accent.body +
      0.066 * air.pulse +
      0.14 * air.response[8] * air.level;
    const p = this.pos,
      v = this.velocity,
      id = this.traits,
      target = this.target.xyz;
    const drag = exp(-dt * (7.15 - 0.47 * free));
    const mode = this.mode,
      time = air.t,
      path = this.route;
    const angleOffset = this.spin * u;
    const count = this.n;
    let err = 0,
      totalSpeed = 0;
    this.updateGrid();
    for (let i = 0; i < count; i++) {
      const k = i * 8,
        j = 3 * i;
      const x = p[j],
        y = p[j + 1],
        z = p[j + 2];
      let vx = v[j],
        vy = v[j + 1],
        vz = v[j + 2];
      const phase = this.delay[i];
      const a = target[j] * ca + target[j + 2] * sa,
        c = target[j + 2] * ca - target[j] * sa;
      const pulse = 0.021 * (1 + air.sparkle * 0.58) * sin(time * 2.04 + i * 3.134);
      let gx = cx + a * scale + pulse,
        gy = cy + target[j + 1] * scale + id[k] * 0.036 * cos(time * 1.7 + phase * 18),
        gz = c * scale;
      if (this.target.name === 'stag') gy += 0.085 * sin(time * 2.82 + target[j] * 1.18);
      if (this.target.name === 'dove') {
        const wing =
          smooth(0.15, 0.86, target[j + 1]) * (1 - smooth(0.02, 0.36, target[j] * this.target.mirror));
        const flap = sin(time * (2.8 + 0.47 * this.verse[5]) + air.travel * 0.18);
        gy += 0.128 * flap + wing * (0.302 * flap - 0.18);
        gz += wing * (0.55 + 0.41 * cos(time * 2.8));
      }
      if (this.target.name === 'sleigh') gy += 0.185 * sin(time * 1.8 + target[j] * this.target.mirror);
      if (this.target.name === 'stocking' || this.target.name === 'bell') {
        const side = this.target.gap ? Math.sign(target[j]) : 1;
        const top = this.target.gap ? 0.58 : 0.9;
        const swing = sin(time * (2.27 + this.verse[7] * 0.39)) * 0.115 + air.accent.body * 0.185;
        gx += side * (top - target[j + 1]) * swing;
      }
      if (this.target.name === 'lace' || this.target.name === 'crystal') {
        const angle = this.turn * 0.33 + air.wind * 0.051;
        const ox = gx - cx,
          oy = gy - cy;
        gx = cx + ox * cos(angle) - oy * sin(angle);
        gy = cy + ox * sin(angle) + oy * cos(angle);
      }
      const band = music.detail?.[clamp(floor(6 + 1.82 * y), 0, 11)] || 0;
      const intensity = air.pulse * (0.48 + 0.52 * phase) + band * 0.294;
      gx += band * (0.034 * x + 0.054 * id[k] * phase);
      gz += band * 0.235 * id[k + 2];
      const swirl = 0.24 * air.wind + 0.18 * air.rotation;
      const lag = moving ? clamp((u - 0.18 * phase) / 0.82) : 1;
      const blend = smooth(0, 1, lag);
      const d = 4 * blend * (1 - blend);
      this.color[i] = blend;
      if (moving && blend < 1) {
        const begin = this.origin;
        const sx = begin[j],
          sy = begin[j + 1],
          sz = begin[j + 2];
        const route = this.orbits[i % this.orbits.length];
        const f = lag,
          b = 1 - f;
        // Every intermediate pose is carried by the nearby contours. A
        // passing current bends them, with zero kick at either endpoint.
        const ax =
          b * b * b * route[0] + 3 * b * b * f * route[3] + 3 * b * f * f * route[6] + f * f * f * route[9];
        const ay =
          b * b * b * route[1] + 3 * b * b * f * route[4] + 3 * b * f * f * route[7] + f * f * f * route[10];
        const az =
          b * b * b * route[2] + 3 * b * b * f * route[5] + 3 * b * f * f * route[8] + f * f * f * route[11];
        let x0 = mix(sx, gx, blend),
          y0 = mix(sy, gy, blend);
        const bend = angleOffset + 0.58 * path[1];
        const lane = 0.66 * sx + 0.29 * sy;
        if (mode === 'ripple') {
          y0 += d * 0.51 * sin(lane * 1.83 + bend);
        } else if (mode === 'pendulum') {
          const theta = d * (0.14 + 0.13 * path[0]) * this.sign;
          const xx = x0 * cos(theta) - y0 * sin(theta);
          y0 = x0 * sin(theta) + y0 * cos(theta);
          x0 = xx;
        } else if (mode === 'sail') {
          x0 += 0.44 * d * sin(0.78 * sy + bend);
          y0 += 0.51 * d * (1 - 0.072 * sx * sx);
        } else if (mode === 'braid') {
          y0 += d * 0.29 * sin(lane * this.waves + bend);
          x0 += d * 0.34 * cos(lane + this.sign * bend);
        } else if (mode === 'rivers') {
          const j0 = ((i * 563) % this.models.nets.ribbon.count) * 2;
          x0 += d * 0.24 * this.models.ribbon[j0];
          y0 += d * (0.32 * this.models.ribbon[j0 + 1] + 0.59 * sin(lane + bend));
        } else {
          x0 += d * 0.81 * path[6];
          y0 += d * 0.73 * path[7];
        }
        gx = x0 + d * 0.32 * ax;
        gy = y0 + d * 0.36 * ay;
        gz = mix(sz, gz, blend) + d * (0.69 * az + 0.47 * sin(lane + bend));
      }
      const ex = gx - x,
        ey = gy - y,
        ez = gz - z;
      err += ex * ex + ey * ey + ez * ez;
      const mass = 1 + 0.29 * id[k + 3] + 0.06 * id[k + 4];
      const spring = (19.8 + 5.6 * d + 2.4 * air.level) / mass;
      let fx = spring * ex,
        fy = spring * ey,
        fz = spring * ez;
      const cell = this.cell[i],
        n = this.hits[cell],
        first = cell * 6,
        grid = this.grid;
      if (n > 1) {
        // Alignment plus a short-range pressure term in crowded cells.
        const follow = 0.49 + d * 2.92;
        const repel = Math.min(9, n * 0.9) * (0.62 + d * 0.615);
        fx += (grid[first + 3] / n - vx) * follow + (x - grid[first] / n) * repel;
        fy += (grid[first + 4] / n - vy) * follow + (y - grid[first + 1] / n) * repel;
        fz += (grid[first + 5] / n - vz) * follow + (z - grid[first + 2] / n) * repel;
      }
      let flowX = 0,
        flowY = 0;
      for (const t of air.cells) {
        const ox = x - t[2],
          oy = y - t[3];
        const omega = (t[4] * t[7] * t[0]) / (0.58 + ox * ox + oy * oy);
        flowX -= omega * oy;
        flowY += omega * ox;
      }
      const flowStrength = 1.12 + d * 4.7 + air.pulse * 1.33;
      fx += flowX * flowStrength + air.wind * 0.78 + id[k] * intensity * 2.71 - y * swirl;
      fy += flowY * flowStrength + id[k + 1] * intensity * 2.71 + x * swirl;
      fz += id[k + 2] * (0.42 + intensity * 6.31) + d * azimuth(time, phase) * 2.22;
      vx = vx * drag + fx * dt;
      vy = vy * drag + fy * dt;
      vz = vz * drag + fz * dt;
      const speed2 = vx * vx + vy * vy + vz * vz;
      const limit = speed2 > 21.16 ? 4.6 / sqrt(speed2) : 1;
      vx *= limit;
      vy *= limit;
      vz *= limit;
      if (y < -4.38 && vy < 0) vy *= -0.62;
      if (Math.abs(x) > 6.2 && vx * x > 0) vx *= -0.65;
      p[j] = x + vx * dt;
      p[j + 1] = y + vy * dt;
      p[j + 2] = z + vz * dt;
      v[j] = vx;
      v[j + 1] = vy;
      v[j + 2] = vz;
      totalSpeed += vx * vx + vy * vy + vz * vz;
    }
    this.speed = sqrt(totalSpeed / count);
    this.error = sqrt(err / count);
    // A gust or a bass transient can delay settling. Start the next
    // dwell only after convergence, with a safety cap on travel time.
    if (moving && u >= 1 && (this.error < 0.235 || this.age > this.duration + 1.48)) {
      this.isMoving = false;
      this.age = 0;
      this.pressure = 0;
      this.progress = 1;
    }
  }
}
function azimuth(t, a) {
  return Math.sin(t * 1.732 + a * TAU);
}
