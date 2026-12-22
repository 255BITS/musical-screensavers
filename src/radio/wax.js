import { TAU } from '../random.js';

const { abs, sin, cos } = Math;

// Stage a single flow for the length of the shot. Rotating the lobes
// through one another lets the actual isosurface form and break necks.
export function circulation(p) {
  const q = p[6] - 0.33 * p[10];
  return {
    course: q < -0.44 ? 0 : q < 0.045 ? 1 : q < 0.46 ? 2 : 3,
    hand: p[8] + 0.39 * p[11] < 0 ? -1 : 1,
    tilt: 0.43 * p[9],
    phase: 2.78 * p[5],
    rate: 0.208 + 0.046 * p[4],
  };
}

// Keep a soft shoulder near the edges of the marching-cubes grid.
const edge = (q) =>
  Math.abs(q) < 0.248 ? q : Math.sign(q) * (0.248 + 0.062 * Math.tanh((Math.abs(q) - 0.248) / 0.062));

// Each drop keeps the same particle for the entire performance.
// Stay inside the volume even at the peaks of the learned responses.
export function waxDrop(plan, t, a, i, v, response, out, stroke) {
  const { wash, reverb, inflect, tideIn, tideOut } = response;
  const seed = i * 2.39996 + a[2] * 1.76;
  const f = t * (0.252 + 0.072 * a[0]) + 0.193 * wash[1] + seed;
  const sweep = plan.hand * plan.rate * t + plan.phase + 0.17 * tideOut[3];
  const phase = sweep + TAU * (i / 21) + 0.138 * a[4];
  let x, y, z;
  if (plan.course === 0) {
    x = (0.214 + 0.071 * sin(seed) + 0.013 * reverb[0]) * cos(f);
    y = (0.176 + 0.033 * a[5]) * sin(0.68 * f + 0.52 * seed + 0.17 * a[3]) + 0.029 * inflect[0] * sin(seed);
    z = 0.198 * sin(0.82 * f + seed * 0.59) + 0.048 * a[1];
  } else if (plan.course === 1) {
    // A pierced moving rosette. At a contraction the bore can fill.
    const twist = 3 * phase + 1.66 * sweep + 0.26 * wash[0];
    const r = 0.212 + 0.041 * cos(twist) + 0.035 * a[1] + 0.033 * tideIn[2] + 0.029 * sin(1.83 * sweep);
    x = r * cos(phase);
    y = 0.818 * r * sin(phase);
    z = 0.113 * sin(twist) + 0.064 * a[0] + 0.031 * reverb[1];
  } else if (plan.course === 2) {
    // Two facing currents. The returning drop goes behind the column.
    const side = i % 2 ? -1 : 1;
    const turn = TAU * (i / 21) + 0.66 * sweep + 0.13 * a[5];
    const axis = 1.91 * sin(turn) + 1.58 * sweep + plan.tilt + 0.22 * tideOut[2];
    const r = 0.158 + 0.048 * a[3] + 0.03 * wash[3];
    x = side * r * cos(axis) + 0.064 * cos(turn);
    y = 0.197 * sin(turn) + 0.026 * a[4];
    z = side * r * sin(axis) + 0.033 * a[7];
  } else {
    // Two lobes pass through one another at different depths.
    const side = i % 2 ? -1 : 1;
    const roll = phase + sweep + 1.86 * side;
    x = 0.179 * side * cos(0.67 * sweep) + (0.09 + 0.028 * a[6]) * sin(roll);
    y = 0.141 * sin(2 * phase) + 0.058 * side * sin(0.67 * sweep) + 0.021 * inflect[0];
    z = 0.151 * side * sin(0.67 * sweep) + 0.107 * cos(roll) + 0.026 * a[1];
  }
  // Squeeze the large drops into pairs; small satellites peel off
  // across their wake. Apply before the soft boundary of the volume.
  if (stroke) {
    const seat = seed / TAU,
      d = 0.5 + 0.43 * sin(phase);
    const pull = stroke.part(0, d, seat);
    const slip = stroke.part(1, d, seat);
    const split = stroke.part(2, d, seat) * (i % 4 === 0 ? 0.052 : 0.014);
    x += -0.13 * pull * x - 0.16 * slip * y + split * cos(seed);
    y += 0.054 * pull + 0.1 * slip * x + split * sin(seed);
    z += 0.028 * slip * cos(seed);
  }
  const angle = plan.tilt + 0.097 * wash[1] + 0.063 * v[10];
  out[0] = 0.5 + edge(x * cos(angle) - y * sin(angle) + 0.019 * v[9]);
  out[1] = 0.5 + edge(y * cos(angle) + x * sin(angle) + 0.009 * tideIn[1]);
  out[2] = 0.5 + edge(z);
  out[3] = 0.19 * sin(1.47 * f + a[4]);
  return out;
}

// The wax dancer. Each pose is a cloud painted by its own point generator.
// Balls sit evenly along its limbs and every ball keeps a partner in the next
// pose, so an arm flows into another arm instead of the whole body melting.
export function troupe(nets, count = 63) {
  const pose = (name, side) => {
    const net = nets[name],
      p = new Float32Array(2);
    const cloud = Array.from({ length: 1024 }, (_, i) => {
      net.between(2 * i, 2 * i, 0, p, 0);
      return [side * p[0], p[1]];
    }).filter(([x, y]) => Math.hypot(x, y) < 1.3);
    // Always add the point that is farthest from all the others.
    const seats = [cloud[0]],
      far = cloud.map(() => Infinity);
    while (seats.length < count) {
      const last = seats.at(-1);
      let best = 0;
      cloud.forEach((c, i) => {
        far[i] = Math.min(far[i], Math.hypot(c[0] - last[0], c[1] - last[1]));
        if (far[i] > far[best]) best = i;
      });
      seats.push(cloud[best]);
    }
    // The farthest points of a head lie on its rim and would cast it square.
    // Drawn towards the middle they make a round one, with a neck under it.
    const crown = seats.filter(([x, y]) => abs(x) < 0.24 && y > 0.5);
    const mid = [0, 1].map((k) => crown.reduce((sum, c) => sum + c[k], 0) / Math.max(1, crown.length));
    return seats.map((c) => (crown.includes(c) ? c.map((v, k) => mid[k] + 0.5 * (v - mid[k])) : c));
  };
  const steps = [pose('disco', 1), pose('leap', 1), pose('disco', -1), pose('leap', -1)];
  const apart = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
  for (let k = 1; k < steps.length; k++) {
    const a = steps[k - 1],
      b = steps[k];
    for (let round = 0, better = true; better && round < 24; round++) {
      better = false;
      for (let i = 0; i < count; i++)
        for (let j = i + 1; j < count; j++)
          if (apart(a[i], b[i]) + apart(a[j], b[j]) > apart(a[i], b[j]) + apart(a[j], b[i]) + 1e-6) {
            [b[i], b[j]] = [b[j], b[i]];
            better = true;
          }
    }
  }
  // Forwards and back again: the partners were only matched one way.
  const order = [0, 1, 2, 3, 2, 1];
  let beat = 0,
    since = 0,
    bed = 0,
    bounce = 0,
    clock = 0,
    here = 0;
  return {
    step(dt, omen, punch) {
      here = omen.x;
      if (!here) {
        since = 0;
        return;
      }
      clock += dt;
      since += dt;
      const hit = punch[0] - bed;
      bed += hit * -Math.expm1(-dt * 3);
      bounce += (Math.max(0, punch[0]) - bounce) * -Math.expm1(-dt * 14);
      // Step on a beat. Without one it keeps its own time.
      if ((hit > 0.16 && since > 0.36) || since > 0.86) {
        beat++;
        since = 0;
      }
    },
    // Drop i of the lamp hands its wax to three balls of the dancer.
    join(wax, i, x, y, z, fuel, angle) {
      const share = count / 21;
      const a = steps[order[beat % 6]],
        b = steps[order[(beat + 1) % 6]];
      const u = Math.min(1, since / 0.34);
      const q = u * u * (3 - 2 * u) + 0.12 * sin(Math.PI * u) * u;
      const c = cos(angle),
        s = sin(angle);
      for (let k = i; k < count; k += 21) {
        const lag = 0.3 * ((k * 0.618) % 1);
        const u = Math.min(1, Math.max(0, (here - lag) / 0.7)),
          to = u * u * (3 - 2 * u);
        const px = a[k][0] + q * (b[k][0] - a[k][0]),
          py = a[k][1] + q * (b[k][1] - a[k][1]);
        // Hips sway against the shoulders and the knees give on the beat.
        const sway = 0.05 * sin(2.6 * clock + 2.2 * py) * (1 - abs(py));
        // Small enough that the head stays round under the lid of the volume.
        const dx = 0.385 * (px + sway),
          dy = 0.385 * (py * (1 - 0.07 * bounce) - 0.05 * bounce) + 0.012 * sin(5.2 * clock) - 0.01;
        const depth = 0.03 * sin(k * 2.4);
        const trunk = abs(px) < 0.24 && py > -0.22 ? 1 : 0,
          head = trunk && py > 0.52 ? 1 : 0;
        const limb = 0.165 + 0.05 * trunk + 0.09 * head + 0.03 * bounce;
        wax.addBall(
          x + to * (0.5 + dx * c + depth * s - x),
          y + to * (0.5 + dy - y),
          z + to * (0.5 - dx * s + depth * c - z),
          fuel / share + to * (limb - fuel / share),
          53 / share + to * (53 - 53 / share)
        );
      }
    },
  };
}
