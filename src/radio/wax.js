import { TAU } from '../random.js';

const { sin, cos } = Math;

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
