import { cadence, spatial, project } from './inertia.js';
import { exchange } from './links.js';
import { releases } from './materials.js';
import { generator } from './nibs.js';
import { smooth, unit } from './setting.js';

// Resolve the same body in the player, the study and its instrument.
// Only departures need a second projection after the material responds.
export function resolveInk(motion, spot, couple = exchange) {
  couple(motion, spot.height);
  project(motion, spot);
  if (motion.out) {
    releaseInk(motion, spot);
    project(motion, spot);
  }
  return motion;
}

// Each release receives the proposal of the previous, fully coupled
// motion. A common normal gives the grains of one stroke the same
// contact surface. Finer variations come from the flying nib and plume.
const limit = (x) => Math.min(1, Math.max(-1, x));
export function proposal(motion, i, em, x) {
  const { pose: z, mass, anchors, hand, heading, cue } = motion;
  const j = i * 16;
  const t = 1 - z[j + 2];
  cadence(x, t);
  spatial(x, anchors[i].u * hand, 2 * mass[i].mass - 1, heading);
  x[11] = limit(z[j + 10]);
  x[12] = limit(z[j + 3] * Math.sin(t * Math.PI));
  x[13] = Math.tanh(((z[j + 8] - z[j]) * hand) / (2.2 * em));
  x[14] = Math.tanh((z[j + 9] - z[j + 1]) / (2.2 * em));
  x[15] = limit(0.39 * cue[11] + 0.24 * cue[13] + 0.37 * cue[14]);
  return x;
}

// Down in water, clear of the animal, along a tangent, up in the heat,
// across a pane, or into the wind. Each entry sets a surface normal,
// gravity along the screen's y axis and the amount of lateral drift.
const directions = {
  keel: [0, 1, 0.57, 0.22],
  fluke: [-0.32, -0.95, -0.12, 0.45],
  precession: [0.94, 0.34, 0.05, 0.84],
  ember: [0.14, -0.99, -0.54, 0.34],
  shards: [0.65, 0.76, 0.86, 0.38],
  pappus: [0.51, -0.86, -0.22, 0.66],
};

// A rigid piece of type can roll, compress, then surrender its grains
// to the material. Never rescale the letters to fit a destination.
// The coupled proposal steers the new generator. Every medium has its
// own pen in the base viewer, including a standalone file with no kit.
export function releaseInk(motion, spot) {
  const { pose: z, mass, hand, row } = motion;
  const em = spot.height;
  const name = releases[motion.wake];
  const state = (motion.release ??= {
    pen: generator(name),
    input: new Float32Array(16),
    field: new Float32Array(mass.length * 8),
    value: new Float32Array(8),
  });
  const { pen, input, field: q, value: v } = state;
  let [ax, ay, gravity, drift] = directions[name];
  ax *= hand;
  // Keep the stagger and tempo of each generated body. As the ink
  // comes free, let fragments share the word's longer lifetime. This
  // leaves several shedding strokes in view through the last beat.
  const sync = 0.82 * smooth((motion.time - 0.25) * 2.08);
  let load = 0,
    impulse = 0;
  for (let i = 0; i < mass.length; i++) {
    const j = 16 * i,
      k = i * 8;
    const p = z[j + 2],
      t = 1 - p,
      x = z[j],
      y = z[j + 1];
    proposal(motion, i, em, input);
    pen.run(input, row + 929, v);
    const weight = mass[i].mass,
      push = smooth(t * 3.25);
    const swing = Math.sin(Math.PI * t);
    const rest = smooth((t - 0.13) * 1.77);
    const shift = push * (0.62 + 0.38 * rest);
    const recoil = swing * (1 - rest) * (0.19 - 0.085 * weight);
    const thrust = 0.16 * input[13] + 0.12 * z[j + 6];
    const reach = 0.76 + 0.26 * weight;
    const lift = swing * push * (0.38 - 0.14 * weight);
    const dx =
      z[j + 14] * lift + hand * shift * ((0.48 + drift * 0.34) * v[0] + thrust) + ax * (0.4 * rest - recoil);
    const dy =
      z[j + 15] * lift + shift * (0.88 * v[1] + 0.13 * input[14]) + ay * (reach * 0.45 * rest - recoil);
    const twist = hand * push * (0.61 * v[2] + 0.16 * z[j + 6]);
    const stretch = 1 + 0.16 * v[3] * push;
    const scale = 1 + 0.057 * swing * v[5];
    const a = Math.cos(twist) * scale,
      b = Math.sin(twist) * scale;
    z[j + 4] = a / stretch;
    z[j + 5] = -b * stretch;
    z[j + 6] = b / stretch;
    z[j + 7] = a * stretch;
    z[j + 8] = x + em * dx;
    z[j + 9] = y + em * dy;
    z[j + 10] = 0.63 * z[j + 10] + 0.37 * v[5] * swing;
    z[j + 11] = scale;
    z[j + 12] = x;
    z[j + 13] = y;
    const angle = (0.21 + drift * 0.45) * v[4] * hand;
    const cs = Math.cos(angle),
      sn = Math.sin(angle);
    q[k] = ax * cs - ay * sn;
    q[k + 1] = ay * cs + ax * sn;
    // Signed depth through the moving front, measured in em. The
    // character's own coordinates determine when each grain peels off.
    const age = t + sync * (motion.time - t);
    z[j + 2] = 1 - age;
    q[k + 2] = 3.27 * (age - 0.565) + 0.11 * v[5] - 0.064 * weight - 0.066 * input[12];
    q[k + 3] = gravity;
    q[k + 4] = 0.32 * dx + hand * (0.73 * v[6] + 0.27 * drift);
    q[k + 5] = 0.29 * dy + 0.82 * v[7];
    q[k + 6] = hand * (0.35 * v[4] + 0.31 * v[2]);
    q[k + 7] = 0.62 * v[5] + 0.38 * v[3];
    load += 0.4 + weight;
    impulse += (0.4 + weight) * (0.56 + 0.32 * v[5]) * smooth(1 - Math.abs(q[k + 2]) * 0.92);
  }
  motion.impulse = impulse / Math.max(load, 0.001);
  return motion;
}

// The Canvas equivalent of the vertex program in glass.js. Both use
// a grain's own position and the pressure of its learned nib. After a
// stroke breaks, it keeps its speed and a tangential component from G.
export function peel(out, q, k, dx, dy, nx, ny, h, seed, attr, phase, remaining) {
  const axisX = q[k],
    axisY = q[k + 1];
  const contact =
    q[k + 2] +
    0.65 * limit((dx * axisX + dy * axisY) / 0.65) +
    0.14 * (h - 0.5) +
    0.065 * (nx * axisX + ny * axisY);
  const age = unit((contact + 0.09) * 1.08);
  const loose = smooth(age * 3.08);
  const gain = age * loose;
  const lateral = 0.32 * attr[0] + q[k + 6] + (0.06 + 0.21 * h) * Math.sin(phase);
  const scatter = 0.27 * attr[1] + (0.06 + 0.2 * h) * Math.cos(phase);
  const drag = 0.31 + 0.4 * h + 0.27 * seed;
  out.x = gain * (drag * q[k + 4] - lateral * axisY + scatter * axisX + 0.23 * nx);
  out.y = gain * (drag * q[k + 5] + lateral * axisX + scatter * axisY + 0.23 * ny + q[k + 3] * gain);
  out.bond = 1 - loose;
  out.edge = smooth(1 - 4.6 * Math.abs(contact)) * (0.65 + 0.29 * q[k + 7]);
  out.transmission =
    (1 - smooth((contact - 0.34 - 0.29 * seed) * 1.23)) *
    (1 + 0.31 * out.edge + 0.9 * loose) *
    smooth(6 * remaining);
  return out;
}

// Ease an escaped fleck back along the frame. Each grain has a slightly
// different turning distance, so a hot draft near the ceiling can fan
// sideways instead of drawing a straight line along the screen edge.
export function turnAtEdge(p, extent, margin) {
  const depth = margin - Math.min(p, extent - p);
  if (depth <= 0) return 0;
  const offset = (depth * depth) / (depth + margin);
  return p < extent * 0.5 ? offset : -offset;
}
