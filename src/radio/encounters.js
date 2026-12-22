// A director chooses the cast once. Measure positions continuously
// within that arrangement so a new note can never add or remove a fish.
export function school(pose) {
  const size = pose[4] + 0.49 * pose[10];
  const inner = size < -0.37 ? 2 : size > 0.44 ? 4 : 3;
  const far = pose[7] - 0.31 * pose[9];
  const outer = far < -0.53 ? 3 : far < 0 ? 4 : far < 0.52 ? 5 : 6;
  const direction = pose[8] < 0.12 * pose[6] ? -1 : 1;
  return {
    inner,
    outer,
    count: inner + outer,
    direction,
    current: pose[11] + 0.35 * pose[9] > 0.32 ? 1 : -1,
    angle: 0.27 * pose[6] + 0.093 * pose[8],
    aspect: 0.24 * pose[5] + 0.11 * pose[11],
    markings: pose[10] > 0.12 ? 4 : 3,
    offset: Math.floor(4.71 + 3.6 * pose[9]),
  };
}

// Shells move backwards by jet propulsion. A raised siphon precedes the
// glide, then the feelers catch up. Stage around the animal's center.
export function voyage(p) {
  const dive = 0.6 * p[6] - 0.4 * p[5];
  return {
    companion: p[4] - 0.36 * p[11] + 0.22 * p[6] > 0.083,
    facing: p[9] + 0.34 * p[11] < -0.072 ? -1 : 1,
    depth: dive > 0.31 ? 1 : dive < -0.35 ? -1 : 0,
    lamp: 3.21 * p[5] + 0.83 * p[4],
    current: 0.241 + 0.054 * p[11],
    lead: p[10] * 0.41,
    turn: p[7] * 0.31,
    beat: 1.12 + 0.26 * p[8],
  };
}

// Let light travel up the whorl in long phrases. Keep the reveal
// independent of individual transients. They play the lit chambers.
export function lantern(course, t, tideOut) {
  return Math.cos(course.current * t + course.lamp + 0.31 * tideOut[2]) + 0.091 * tideOut[1];
}

// All displacements are relative to the resting pose. A rapid contraction
// and slower refill remain continuous even through forceful onsets.
export function jet(course, t, tideIn) {
  const cycle = course.beat * t + course.turn * 8 + 0.29 * tideIn[3];
  const breath = Math.sin(cycle) + 0.3 * Math.sin(2 * cycle);
  return {
    breath,
    glide: -0.182 * breath * (1 + 0.23 * tideIn[1]),
    lift: 0.092 * Math.cos(cycle - 0.36) + 0.073 * tideIn[2],
    tilt: 0.04 * Math.cos(cycle + 0.14) - 0.019 * tideIn[0],
  };
}

// Place the light, the gap in the curtain and its reflection on one ray.
// The phase stays fixed for the full watch, including the moonless nights.
export function watch(p) {
  const east = p[8] - 0.23 * p[6] > 0 ? 1 : -1;
  return {
    x: east * (0.292 + 0.086 * p[9]),
    y: 0.261 + 0.077 * p[7],
    radius: p[10] + 0.37 * p[5] < -0.14 ? 0 : 0.031 + 0.006 * p[4],
    phase: 0.893 * p[11] + 0.207 * p[7],
    spread: 0.923 + 0.26 * p[5],
    altitude: 0.065 * p[6] + 0.037 * p[10],
  };
}

export function orbit(p) {
  return {
    side: p[8] + 0.47 * p[7] < -0.064 ? -1 : 1,
    x: 1.89 + 0.55 * p[9],
    y: -1.14 + 0.71 * p[10],
    tilt: 0.34 * p[11] + 0.24 * p[4],
    angle: 0.21 * p[6] + 0.24 * p[5],
    distance: 0.97 * p[7] + 0.56 * p[11],
    satellites: p[5] > 0.4 ? 4 : p[5] < -0.39 ? 1 : 3,
  };
}

export function foam(p) {
  return {
    twin: p[8] - 0.3 * p[6] + 0.41 * p[11] > 0.083,
    roll: 0.79 * p[5] + 0.44 * p[9],
    turn: (p[7] > 0 ? -1 : 1) * (0.62 + 0.23 * p[9]),
    pitch: 0.61 * p[4] + 0.12 * p[6],
    size: 0.091 * p[7] - 0.106 * p[10],
  };
}

// One integral sector count around the full circle. Handedness comes
// from the initial design so music can bend the glass without snapping it.
export function rosette(p) {
  return {
    sectors: Math.max(6, Math.min(13, Math.round(9 + 0.81 * p[4] - 2.84 * p[10] - 0.79 * p[6]))),
    hand: p[9] + 0.39 * p[11] < 0 ? -1 : 1,
    winding: 0.197 + 0.117 * p[8],
    aperture: 0.51 + 0.34 * p[7],
  };
}

export function resonators(p) {
  return {
    span: 3.04 + 0.55 * p[5] - 0.21 * p[4],
    depth: 0.91 * p[8] + 0.36 * p[11],
    slope: 0.152 * p[9] - 0.061 * p[6],
    steps: 0.283 + 0.71 * p[7],
    height: 1.384 + 0.89 * p[10] + 0.53 * p[4],
    order: p[6] + 0.36 * p[5] < 0 ? -1 : 1,
  };
}

export function modes(p) {
  return {
    petals: Math.round(5 + 2.4 * p[4] + p[7]),
    harmonic: 2.45 + 0.81 * p[8] + 0.43 * p[6],
    overtone: 1.47 + 0.48 * p[11] - 0.23 * p[4],
    center: p[9] * 0.84 + 0.43 * p[6],
    rotation: p[10] > 0.21 ? -1 : 1,
  };
}

// A curious octopus follows a group of sea angels. Both stages use the
// same lead, course and reach. The direction is fixed for an encounter.
export function visitors(p) {
  const company = p[6] + 0.43 * p[8] - 0.29 * p[5];
  const side = p[9] - 0.27 * p[10] > 0 ? 1 : -1;
  const coat = p[5] + 0.58 * p[11];
  return {
    count: company < -0.46 ? 0 : company < -0.04 ? 1 : company < 0.44 ? 3 : 5,
    side,
    arm: 6 + (side + 1) / 2,
    rings: coat < -0.05 ? 1 : coat > 0.55 ? 2 : 0,
    start: 3.71 * p[4] + 1.23 * p[10],
    speed: 0.71 + 0.139 * p[7],
    slope: 0.25 * p[8] + 0.17 * p[11],
  };
}

export function pursuit(group, time, tide) {
  const phase = group.speed * time + group.start + 0.36 * tide[3];
  const swing = Math.cos(phase);
  const look = group.count ? (0.5 + 0.5 * swing) ** 2 : 0;
  const x = group.side * (3.88 - 0.63 * swing + 0.21 * tide[1] + 0.32 * Math.sin(phase * 2.31));
  const y = 1.32 + 0.62 * Math.sin(phase) + 0.34 * Math.sin(phase * 1.84) + group.slope + 0.26 * tide[2];
  const z = 0.56 + 0.41 * Math.cos(phase * 0.86) + 0.35 * tide[0];
  return {
    arm: group.arm,
    x,
    y,
    z,
    look,
    angle: Math.atan2(Math.abs(x) - 0.43, 0.1 - y),
    depth: Math.atan2(z + 0.37, Math.hypot(x - 0.43 * group.side, y - 0.1)),
  };
}

// Keep the smaller swimmer in its own clear water. The leader's
// contraction arrives on the other side after a delay.
export function procession(p) {
  const pair = p[6] + 0.31 * p[11] - 0.25 * p[9];
  const side = p[4] + 0.36 * p[8] < 0.05 ? -1 : 1;
  return {
    duet: pair > -0.04,
    side,
    height: 0.84 * p[10] - 0.27 * p[4],
    spacing: 3.04 + 0.46 * p[7],
    lag: 0.89 + 0.59 * p[9] + 0.16 * p[5],
    swing: 0.54 * p[8] - 0.28 * p[5],
  };
}

// A skyline or an empty valley, and a transit on some nights. The
// oscillators that move the sun and moon never decide what is present.
export function valley(p) {
  return {
    city: p[7] + 0.38 * p[5] > 0.02,
    moon: p[11] + 0.35 * p[6] > 0.12,
    side: p[10] + 0.13 * p[4] < 0 ? -1 : 1,
    altitude: 0.032 * p[9] - 0.017 * p[6],
    longitude: 0.181 * p[8] + 0.089 * p[4],
    radius: 0.025 * p[5] - 0.016 * p[7],
  };
}

// Structural choices for a continuous pane remain integers and persist
// through each revolution. Motion bends the lead and moves the light.
export function tracery(p) {
  const base = p[9] - 0.46 * p[10] + 0.24 * p[5];
  const leaf = p[11] + 0.41 * p[6];
  return {
    petals: base < -0.48 ? 4 : base < -0.13 ? 5 : base < 0.27 ? 6 : base < 0.57 ? 7 : 8,
    twist: p[8] + 0.39 * p[4] < 0.02 ? -1 : 1,
    tips: leaf > 0.12 ? 1 : 0,
    weave: 0.34 * p[7] + 0.16 * p[9],
  };
}

// Choose a crossing instant once per watch. Only the integrated motion
// clock changes the speed. Put the smaller moon in the wide ring gap.
export function satellites(p) {
  const separation = 6.47 + 0.34 * p[5];
  const side = p[8] > 0 ? 1 : -1;
  const rise = side * (0.231 + 0.153 * p[9]);
  return {
    separation,
    rise,
    side,
    conjunction: 13.8 + 12.2 * p[7],
    latitude: side * (0.329 + 0.117 * p[5]),
    width: 0.192 + 0.061 * p[6],
    longitude: -1.331 + 0.897 * p[11],
    circulation: -side,
    radius: 0.299 + 0.057 * p[4],
    shepherd: p[6] + 0.12 * p[8] < 0.21,
    pace: (p[11] < -0.41 ? -1 : 1) * 0.052 * Math.pow(6.47 / separation, 1.5),
    node: 3.17 * p[10],
  };
}

// A fixed radius about the mutually inclined orbital planes. The vertical
// excursion is an inclination, never a deformation from an onset.
export function transit(route, t, small = false, out = []) {
  const { separation, rise, conjunction, radius, shepherd, pace, node } = route;
  const distance = small ? 4.435 : separation;
  const phase = small ? t * pace * Math.pow(separation / distance, 1.5) + node : (t - conjunction) * pace;
  const y = small ? 0.014 : rise;
  const z = Math.cos(phase) * distance;
  out[0] = Math.sin(phase) * distance;
  out[1] = z * y;
  out[2] = z * Math.sqrt(1 - y * y);
  out[3] = small ? (shepherd ? 0.073 : 0) : radius;
  return out;
}

// Retune between visits. The same table sets the lengths of the threads, the
// curve of the rail they hang from and the wave that they draw together.
export function chimes(p) {
  const bend = p[7] + 0.27 * p[6] - 0.15 * p[11];
  const shape = bend < -0.43 ? 0 : bend < 0.19 ? 1 : bend < 0.6 ? 2 : 3;
  const reverse = p[10] - 0.27 * p[5] < 0;
  return { shape, reverse, lead: 4.17 + 2.6 * p[9] + 1.34 * p[4] };
}

// How many swings each of the 24 gains on the slowest before they all meet
// again. Only whole numbers bring the row back to one straight line.
// A ramp, a valley, two valleys and a zigzag.
export const chimeSpan = [23, 11, 5, 7];
export function chimeRank({ shape, reverse }, i) {
  const rank =
    shape === 0
      ? i
      : shape === 1
        ? Math.abs(i - 11.5) - 0.5
        : shape === 2
          ? Math.abs((i % 12) - 5.5) - 0.5
          : i < 8
            ? i
            : i < 16
              ? 15 - i
              : i - 16;
  return reverse ? chimeSpan[shape] - rank : rank;
}
export const chimePitch = (plan, index) => chimeRank(plan, index) / chimeSpan[plan.shape];

// Twelve spectral lanes share one hull. Fold every other corner of
// the dodecagon, or leave the space between the ribs open to the sky.
export function concourse(p) {
  const run = p[8] + 0.41 * p[5] - 0.31 * p[11];
  const hall = run < -0.26 ? 0 : run > 0.34 ? 2 : 1;
  return {
    hall,
    side: p[7] + 0.28 * p[10] < 0.03 ? -1 : 1,
    fold: hall === 2 ? 0.157 + 0.034 * p[11] : 0,
    twist: (0.26 + 0.13 * p[6]) * (hall === 2 ? 1.62 : 1),
    speed: 1.063 + 0.126 * p[9] + 0.096 * p[6],
    tilt: 0.32 * p[4] + 0.11 * p[11],
  };
}

// The coast and the flock have independent axes, so a spiral can
// arrive at first light, at sunset or on a moonlit watch.
export function roost(p) {
  const light = p[4] - 0.31 * p[9] + 0.44 * p[6];
  const flock = p[11] + 0.47 * p[8] - 0.39 * p[10];
  const side = p[7] - 0.28 * p[6] > 0 ? 1 : -1;
  return {
    light: light < -0.271 ? 0 : light > 0.337 ? 2 : 1,
    flock: flock < -0.24 ? 0 : flock > 0.29 ? 2 : 1,
    sun: side * (0.132 + 0.092 * p[9]),
    lighthouse: -side * (0.244 + 0.035 * p[5]),
    speed: 0.91 + 0.21 * p[8] + 0.094 * p[5],
    season: p[10] + 0.23 * p[11],
  };
}

// Meet a solitary ray, fly beside a pair or follow a loose formation.
// Choose one side of the wing plane before entry. The entire glide stays
// on that side even as the ray banks and the orchestra swells.
export function squadron(p) {
  const company = p[5] - 0.41 * p[10] + 0.24 * p[9];
  return {
    formation: company < -0.31 ? 0 : company > 0.26 ? 2 : 1,
    above: p[7] + 0.37 * p[11] < -0.16 ? -1 : 1,
    lead: p[8] + 0.22 * p[4] < 0 ? -1 : 1,
    escorts: 4 + Math.round(3 + 2.36 * p[6] + 0.58 * p[4]),
    phase: 2.21 * p[9] + 1.07 * p[10],
    speed: 1.56 + 0.148 * p[11],
  };
}

export function glide(formation, t, v) {
  const pair = formation.formation === 1;
  const yaw = (pair ? 0.28 : 0.48) * Math.sin(0.211 * t + formation.phase) + 0.241 * v[4];
  const pitch = formation.above * (0.793 + 0.193 * Math.cos(0.184 * t + formation.phase) + 0.103 * v[5]);
  const distance = (pair ? 11.31 : 9.72) + 0.53 * v[6];
  // The longest vertical projection occurs when we look along a wing.
  // Follow the slowly turning shoulders, never the flap or the pulse.
  const bearing = yaw + 0.36 * Math.sin(0.32 * t) + 0.34 * v[7];
  const fov = (pair ? 41.33 : 40.17) + (pair ? 3.41 : 6.92) * Math.sin(bearing) ** 2;
  return { yaw, pitch, distance, fov, fit: pair ? 1.79 : 1.61 };
}

// A cuttlefish carries a traveling band, spots or iridescent rings.
// Two animals exchange the same signal half a phrase apart.
export function livery(p) {
  const contrast = p[8] + 0.56 * p[10] - 0.18 * p[4];
  return {
    partner: p[6] - 0.46 * p[7] + 0.24 * p[11] > 0.093,
    direction: p[9] + 0.27 * p[4] < 0 ? -1 : 1,
    pattern: contrast < -0.32 ? 0 : contrast > 0.28 ? 2 : 1,
    frequency: 1.42 + 0.23 * p[5] + 0.19 * p[11],
  };
}

// A straight double helix, a closed crown, or a crossing in three
// dimensions. Whole turns bring both strands back to their own ends.
export function winding(p) {
  const q = p[6] + 0.43 * p[9];
  return {
    knot: q < -0.25 ? 2 : q > 0.26 ? 1 : 0,
    turns: (p[11] > 0 ? 1 : -1) * (5 + Math.floor(2 + 1.96 * p[7])),
    tilt: 0.22 * p[4],
    depth: 0.19 * p[8],
  };
}

// The opening pose holds the topology of the twelve threads fixed.
// Later phrases change the breadth of a wing, the draw of a whirlpool
// and the way the highlights travel, without switching the loom.
export function loom(p) {
  const q = p[8] - 0.41 * p[4];
  return {
    fold: q < -0.33 ? 1 : q > 0.35 ? 2 : 0,
    wind: p[11] - 0.29 * p[10] < 0 ? -1 : 1,
    width: 0.51 + 0.34 * p[5],
    lift: 0.26 * p[6],
  };
}

export function marble(p) {
  const f = p[5] + 0.37 * p[10];
  return {
    cut: f < -0.28 ? 1 : f > 0.314 ? 2 : 0,
    stroke: p[9] > 0.31 * p[6] ? 1 : -1,
    slant: 0.71 * p[4],
    spacing: 0.87 + 0.31 * p[7],
  };
}

// Let the same desert director set the light, the weave of the balloon
// fabric and the composition of the fleet for an entire flight.
export function caravan(p) {
  const phase = p[10] - 0.37 * p[7];
  const seam = p[6] + 0.31 * p[9];
  return {
    hour: phase < -0.29 ? 1 : phase > 0.283 ? 2 : 0,
    side: p[4] - 0.38 * p[11] < 0 ? -1 : 1,
    two: p[8] + 0.32 * p[5] > 0.21,
    weave: seam < -0.3 ? 1 : seam > 0.34 ? 2 : 0,
    rise: 0.48 * p[5],
  };
}

// A dune can rise to 3.45, even with the wind field and bass both at
// their peak. Reserve the basket, the full bob and a visible air gap.
export function altitude(flight, index, scale, z, air) {
  const floor = 4.21 + 1.95 * scale;
  if (!index) return floor + 0.34 + flight.rise * 0.62;
  if (index === 1 && flight.two) return floor + 0.18 - 0.33 * flight.rise;
  return Math.max(floor, 5.06 + (9 - z) * (0.166 + 0.085 * air));
}

// Choose the current as the school arrives. The networks keep steering
// the individual fish while the route and the side of each shoal hold.
export function shoaling(p) {
  const pull = p[9] + 0.39 * p[4] - 0.27 * p[7];
  return {
    course: pull < -0.291 ? 2 : pull > 0.313 ? 1 : 0,
    hand: p[10] - 0.31 * p[8] < 0 ? -1 : 1,
    below: p[6] > 0.13,
    tilt: 0.21 * p[7] + 0.14 * p[8],
    space: 0.43 * p[5] + 0.19 * p[11],
  };
}
