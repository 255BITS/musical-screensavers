import { clamp, mix, smooth, TAU, random } from './random.js';
import { pose, motifs } from './sculptures.js';
const { sin, cos, sqrt, floor, exp } = Math;
const SIDE = 36,
  DEPTH = 8,
  CELLS = SIDE * SIDE * DEPTH;
export const dances = ['braid', 'spiral', 'bloom', 'cascade', 'rivers', 'flight'];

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
    this.hold = 2.5 + this.rng() * 2.8;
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
    // A growing lace crystal or rotating tree occasionally returns with a
    // fresh structure between visits to the more recognizable silhouettes.
    if (options.includes('lace')) options.push('lace');
    const name = options[floor(this.rng() * options.length)];
    this.seen.unshift(name);
    this.seen.length = Math.min(3, this.seen.length);
    return pose(this.models, name, this.rng, this.n);
  }
  depart(air) {
    const rng = this.rng,
      nets = this.models.nets;
    this.count++;
    this.age = 0;
    this.isMoving = true;
    this.previous = this.target.tint;
    this.target = this.pick();
    nets.flight.sample(rng, 0.37, this.route);
    const p = nets.draft.sample(rng, 0.36);
    const candidates = dances.filter((m) => !this.moves.includes(m));
    this.mode =
      candidates[floor(clamp(0.5 + 0.37 * p[4] + 0.26 * (rng() - 0.5), 0, 0.9999) * candidates.length)];
    if (air.justBeat && rng() < 0.44 && candidates.includes('bloom')) this.mode = 'bloom';
    this.moves.unshift(this.mode);
    this.moves.length = Math.min(2, this.moves.length);
    this.sign = p[5] + air.rotation * 0.6 < 0 ? -1 : 1;
    this.duration = clamp(3.22 + 1.16 * p[0] + rng() * 1.65 - 0.61 * air.energy, 2.32, 5.64);
    this.hold = clamp(2.85 + 1.53 * p[7] + rng() * 2.86, 2.12, 6.41);
    this.orbits = Array.from({ length: 3 + floor(rng() * 5) }, () => nets.flight.sample(rng, 0.44));
    this.spin = TAU * (0.36 + 0.65 * rng()) * this.sign;
    this.waves = 2 + floor(rng() * 4);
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
      if (air.justBeat) this.pressure += 0.49 + air.pulse * 0.3;
      if (
        this.age > 1.92 &&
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
      0.18 * music.bass +
      0.21 * air.pulse +
      0.14 * air.response[8] * air.level;
    const p = this.pos,
      v = this.velocity,
      id = this.traits,
      target = this.target.xyz;
    const drag = exp(-dt * (6.7 - 3.48 * free));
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
      const pulse = 0.046 * (1 + air.sparkle * 1.45) * sin(time * 2.04 + i * 3.134);
      let gx = cx + a * scale + pulse,
        gy = cy + target[j + 1] * scale + id[k] * 0.071 * cos(time * 1.7 + phase * 18),
        gz = c * scale;
      if (this.target.name === 'stag') gy += 0.085 * sin(time * 2.82 + target[j] * 1.18);
      if (this.target.name === 'lace' || this.target.name === 'crystal') {
        const angle = this.turn * 0.33 + air.wind * 0.051;
        const ox = gx - cx,
          oy = gy - cy;
        gx = cx + ox * cos(angle) - oy * sin(angle);
        gy = cy + ox * sin(angle) + oy * cos(angle);
      }
      const band = music.detail?.[clamp(floor(6 + 1.82 * y), 0, 11)] || 0;
      const intensity = air.pulse * (0.48 + 0.52 * phase) + band * 0.294;
      gx += band * (0.098 * x + 0.119 * id[k] * phase);
      gz += band * 0.466 * id[k + 2];
      const swirl = 0.24 * air.wind + 0.18 * air.rotation;
      const lag = moving ? clamp((u - 0.18 * phase) / 0.82) : 1;
      const d = moving ? smooth(0, 0.31, lag) * (1 - smooth(0.53, 0.948, lag)) : 0;
      this.color[i] = smooth(0.16, 0.92, lag);
      if (moving && d > 0.0001) {
        const lane = i % this.orbits.length;
        const line = this.orbits[lane];
        const f = clamp(lag * 0.844 + 0.19 * id[k + 2] + (i % 19) * 0.007);
        const b = 1 - f,
          s0 = b * b * b,
          s1 = 3 * b * b * f,
          s2 = 3 * b * f * f,
          s3 = f * f * f;
        const ax = line[0] * s0 + line[3] * s1 + line[6] * s2 + line[9] * s3;
        const ay = line[1] * s0 + line[4] * s1 + line[7] * s2 + line[10] * s3;
        const az = line[2] * s0 + line[5] * s1 + line[8] * s2 + line[11] * s3;
        let dx, dy, dz;
        const q = (i % 129) / 129,
          r = 0.47 + q * 3.96;
        const a = angleOffset + (TAU * lane) / this.orbits.length + 2.7 * id[k + 2];
        if (mode === 'spiral') {
          const phi =
            angleOffset +
            (TAU * (i % this.waves)) / this.waves +
            r * (0.76 + 0.32 * path[5]) +
            id[k + 2] * 0.25;
          dx = r * cos(phi) * 1.26;
          dy = r * sin(phi) * 0.833;
          dz = az * 3.8 + cos(phi) * 0.64;
        } else if (mode === 'bloom') {
          const phi = (TAU * (i % 19)) / 19 + angleOffset * 0.4 + 0.159 * id[k];
          const petal = 2.72 + 1.51 * cos(phi * this.waves + angleOffset) + id[k + 3] * 0.41;
          dx = cos(phi) * petal * 1.25 + ax;
          dy = sin(phi) * petal * 0.84 + ay;
          dz = az * r + id[k + 2];
        } else if (mode === 'cascade') {
          const side = i % 2 ? 1 : -1;
          const l = clamp(q * 0.83 + f * 0.44 - 0.14);
          dx = side * (4.96 - 4.8 * l) + ax * 1.56;
          dy = -2.69 + sin(l * 3.43) * 5.88 + ay * 1.52;
          dz = sin(a) * 1.33 + az * 1.17;
        } else if (mode === 'braid') {
          const phi = q * TAU * (1.54 + path[3] * 0.6) + angleOffset + ((i % 3) * TAU) / 3;
          dx = (q - 0.5) * 9.95;
          dy = 1.24 * sin(phi) + sin(q * TAU + angleOffset) * 1.29 + id[k] * 0.23;
          dz = 1.52 * cos(phi) + az;
        } else if (mode === 'rivers') {
          const j = ((i * 563) % this.models.nets.ribbon.count) * 2;
          const y = this.models.ribbon[j + 1];
          dx = this.models.ribbon[j] * 5.16 + ax * 0.73;
          dy = y * 2.86 + 1.37 * sin(a * 0.64) + path[1] * 0.57;
          dz = az * 4.1 + id[k] * 0.3;
        } else {
          dx = 6.9 * ax + 1.13 * id[k];
          dy = 5.42 * ay + 1.07 * id[k + 1];
          dz = 5.88 * az;
        }
        gx = mix(gx, dx, d);
        gy = mix(gy, dy, d);
        gz = mix(gz, dz, d);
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
      const flowStrength = 2.2 + d * 23 + air.pulse * 4.5;
      fx += flowX * flowStrength + air.wind * 1.57 + id[k] * intensity * 12 - y * swirl;
      fy += flowY * flowStrength + id[k + 1] * intensity * 12 + x * swirl;
      fz += id[k + 2] * (0.42 + intensity * 22) + d * azimuth(time, phase) * 7;
      if (air.justBeat) {
        const impulse = (0.445 + air.pulse) * (0.36 + 0.8 * phase);
        vx += (id[k] * 0.72 + x * 0.28) * impulse;
        vy += (id[k + 1] * 0.72 + y * 0.28) * impulse;
        vz += id[k + 2] * impulse;
      }
      vx = vx * drag + fx * dt;
      vy = vy * drag + fy * dt;
      vz = vz * drag + fz * dt;
      const speed2 = vx * vx + vy * vy + vz * vz;
      const limit = speed2 > 295 ? 17.17 / sqrt(speed2) : 1;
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
      totalSpeed += speed2;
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
