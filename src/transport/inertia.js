import { exposureAt, localLight } from './light.js';
import { gestures } from './materials.js';
import { generator, hasGenerator } from './nibs.js';
import { grains } from './pressure.js';
import { mix, smooth, unit } from './setting.js';

const { sin, cos, PI } = Math;
const clip = (x, low, high) => Math.max(low, Math.min(high, x));

// One pivot per actual run of the press, including a shaped run. All
// renderers use the same sample to estimate its centre and second moment.
// A stem, a wide capital and a full stop should not weigh the same.
export function massOf(line) {
  if (line.mass) return line.mass;
  const { dots, em } = line;
  let at = 0,
    word = 0;
  return (line.mass = line.spans.map(({ mark, left }, index) => {
    const previous = line.spans[index - 1];
    if (previous && left - previous.left - previous.mark.dims[0] > 0.12) word++;
    const count = grains(em, mark);
    const end = at + 4 * count;
    let x = 0,
      y = 0,
      moment = 0;
    for (; at < end; at += 4) {
      const px = dots[at],
        py = dots[at + 1];
      x += px;
      y += py;
      moment += px * px + py * py;
    }
    x /= Math.max(count, 1);
    y /= Math.max(count, 1);
    const r = Math.sqrt(Math.max(0, moment / Math.max(count, 1) - x * x - y * y)) / em;
    const mass = unit((0.54 * (count - 62)) / (em * em * 0.36) + (0.46 * (r - 0.08)) / 0.26);
    return { x, y, mass, word, u: unit(x / line.width), end };
  }));
}

// Locate the part of the artwork which actually covers the word. During
// a wipe the local result can lead or trail the global director by seconds.
export function sceneAt(spot, frame) {
  let q = frame.mix;
  if (frame.veil && q > 0 && q < 1) {
    const middle = exposureAt(frame.veil, spot.x, spot.y);
    const left = exposureAt(frame.veil, spot.x - 0.34 * spot.span, spot.y);
    const right = exposureAt(frame.veil, spot.x + 0.34 * spot.span, spot.y);
    q = mix(q, (2 * middle + left + right) / 4, Math.min(1, q * 9, (1 - q) * 9));
  }
  return (q < 0.5 ? frame.a : frame.b).name;
}

// The lighting grid is upstream of the lettering. Search it anew on
// release, with a preference for the moving feature of the current world.
function contact(spot, frame, port, out) {
  const { x, y, span, hand, stage, ratio } = spot;
  const { light, shore } = frame;
  const side = (out ? -1 : 1) * hand;
  const surface = port === 'shore' || port === 'pond';
  const orbital = ['orbit', 'core', 'knot'].includes(port);
  const crown = 0.5 - 0.64 * ((frame.caption?.[0] ?? 0.5) - 0.5);
  const seat = clip(y + 1.14 * ratio, 0.36, 0.754);
  const water = port === 'shore' ? Math.max(shore ?? 0.62, seat) : seat;
  // Search centre, horizontal and vertical reach, fan and tilt.
  const zones = {
    orbit: [0.5 - 0.16 * side, 0.49, 0.23, 0.14, 0.18, -0.17],
    core: [0.5 + 0.08 * side, 0.48, 0.14, 0.11, 0.11, -0.12],
    knot: [0.5 - 0.21 * side, 0.44, 0.28, 0.27, 0.19, 0.49 * side],
    shore: [x - 0.11 * side, water, 0.25, 0.073, 0.73, 0],
    pond: [x - 0.14 * side, water, 0.25, 0.17, 0.42, -0.07 * side],
    reef: [0.5 - 0.12 * side, 0.42, 0.27, 0.23, 0.32, 0.17 * side],
    deep: [0.5 - 0.19 * side, 0.61, 0.31, 0.19, 0.22, 0.52 * side],
    current: [0.5 - 0.27 * side, 0.47, 0.2, 0.31, 0.44, -0.52 * side],
    keys: [x - 0.11 * side, 0.68, 0.32, 0.19, 0.89, 0.04 * side],
    pivot: [0.5, 0.22, 0.24, 0.2, 0.24, 0.79 * side],
    pane: [0.5 - 0.24 * side, 0.46, 0.2, 0.32, 0.51, 0.88 * side],
    ridge: [0.5 - 0.18 * side, 0.54, 0.36, 0.17, 0.73, 0.1 * side],
    flower: [0.5, 0.48, 0.21, 0.23, 0.31, 0.33 * side],
    heat: [0.5 - 0.12 * side, out ? 0.19 : 0.65, 0.27, 0.19, 0.37, 0.19 * side],
    rails: [0.5 - 0.31 * side, 0.56, 0.22, 0.11, 0.28, 0.04],
    sparks: [0.5 - 0.2 * side, 0.35, 0.31, 0.24, 0.16, 0.4 * side],
    city: [0.5 - 0.14 * side, 0.58, 0.35, 0.2, 0.74, 0],
    tree: [crown, 0.29, 0.16, 0.21, 0.3, 0.42 * side],
  };
  const [cx, cy, rx, ry, spread, tilt] = zones[port];
  let sx = cx,
    sy = cy,
    best = 0;
  if (light)
    for (let j = 1; j < 15; j++) {
      const v = (j + 0.5) / 18;
      for (let i = 1; i < 31; i++) {
        const u = (i + 0.5) / 32,
          k = 32 * j + i;
        const off = ((u - cx) / rx) ** 2 + ((v - cy) / ry) ** 2;
        if (off > 1.5) continue;
        const dist = Math.hypot((u - x) * spot.aspect, v - y);
        const score =
          (0.06 + 0.79 * light.lum[k] + 0.66 * light.edge[k]) *
          (1 - 0.58 * off) *
          (0.35 + 0.65 * unit(3.6 * dist));
        if (score <= best) continue;
        best = score;
        sx = u;
        sy = v;
      }
    }
  if (surface) sy = water;
  const length = Math.min(stage.width * 0.335, spread * (span * stage.width + 0.9 * spot.height) * 0.5);
  const angle = orbital ? Math.atan2((y - sy) * stage.height, (x - sx) * stage.width) - 0.5 * PI : 0;
  return {
    x: sx,
    y: sy,
    centreX: sx,
    centreY: sy,
    surface,
    orbital,
    seat,
    angle,
    side,
    dx: length * cos(tilt),
    dy: length * sin(tilt),
  };
}

export function cadence(cue, p) {
  const a = 2 * PI * p;
  cue[0] = 2 * p - 1;
  cue[1] = 2 * sin(PI * p) - 1;
  cue[2] = sin(a);
  cue[3] = cos(a);
  cue[4] = sin(2 * a);
  cue[5] = cos(2 * a);
}

export function spatial(cue, u, mass, heading) {
  cue[6] = u;
  cue[7] = sin(u * PI);
  cue[8] = cos(u * PI);
  cue[9] = mass;
  cue[10] = heading;
}
export function music(cue, memory, k) {
  for (let j = 0; j < 5; j++) {
    const pos = 11 + j;
    const v = memory[j < 3 ? 4 + j : j === 3 ? 3 : 15];
    cue[pos] += (v - cue[pos]) * k;
  }
}

// Keep the prior and each letter's delay fixed. A bass hit can change
// the body in flight, but cannot run time backwards or restart a word.
export function movement(spot, frame, sound, take, out, name) {
  const entry = gestures[name];
  const [key, wake, port] = [entry[+out], entry[2], entry[3]];
  const source = contact(spot, frame, port, out);
  const simple = out ? 'infall' : source.surface || entry[2] === 'effervescence' ? 'buoyancy' : 'escapement';
  const pen = generator(hasGenerator(key) ? key : simple);
  const row = spot.seed + (out ? 139 : 13);
  const cue = new Float32Array(16),
    value = new Float32Array(8);
  const mass = massOf(spot.line);
  const pose = new Float32Array(mass.length * 16);
  const heading = clip((source.y - spot.y) * 2.4, -1, 1);
  const hand = source.side;
  const turn = out ? (take.figure + 1) % 3 : take.figure;
  const dx = cos(source.angle),
    dy = sin(source.angle);
  const anchors = [];
  music(cue, sound.memory, 1);
  cadence(cue, 0.5);
  for (const m of mass) {
    const u = 2 * m.u - 1;
    const k = turn === 2 ? 2 * Math.abs(u) - 1 : turn === 1 ? -u : u;
    spatial(cue, u * hand, 2 * m.mass - 1, heading);
    pen.run(cue, row, value);
    const delay = 0.245 * unit(0.43 + 0.36 * value[5] + 0.18 * k + 0.11 * m.mass);
    anchors.push({ x: 0, y: 0, u, delay });
  }
  return {
    key,
    wake,
    port,
    name,
    out,
    source,
    pen,
    row,
    cue,
    value,
    mass,
    pose,
    anchors,
    quiet: out ? { cue: new Float32Array(16), value: new Float32Array(8) } : null,
    heading,
    hand,
    dx,
    dy,
  };
}

// The four RGBA texels per run also go to the Canvas pen. Only the
// mechanical endpoints are imposed. Between them the generated
// translation, torque, stretch, size and adhesion apply to every grain.
export function move(spot, motion, sound, frame, take) {
  const { source, out, cue, value: q, mass, anchors, pose, pen, row, heading, hand, dx, dy } = motion;
  const { height: em, width, scale, cx, cy, stage } = spot;
  const { width: w, height: h } = stage;
  const t = out ? take.exit : take.enter;
  motion.time = t;
  if (t >= 1 && !out) return null;
  const dt = sound.dt;
  if (motion.field !== frame.light && frame.light) {
    motion.field = frame.light;
    motion.lamp = localLight(frame.light, source.centreX, source.centreY);
  }
  if (motion.lamp) {
    const follow = -Math.expm1(-dt * 3.15);
    source.x = mix(source.x, motion.lamp.x, follow);
    if (!source.surface) source.y = mix(source.y, motion.lamp.y, follow);
  }
  if (motion.port === 'shore' && frame.shore != null)
    source.y = mix(source.y, Math.max(frame.shore, source.seat), -Math.expm1(-dt * 8.1));
  music(cue, sound.memory, -Math.expm1(-dt * 7.4));
  let impulse = 0,
    load = 0;
  for (let i = 0; i < mass.length; i++) {
    const m = mass[i],
      anchor = anchors[i];
    const { u, delay } = anchor;
    const clock = unit((t - delay) / 0.752);
    const p = out ? 1 - clock : clock;
    const at = i * 16;
    const x = cx - 0.5 * width + scale * m.x,
      y = cy + scale * m.y;
    anchor.x = clip(source.x + (source.dx * u) / w, 0.038, 0.962);
    anchor.y = clip(source.y + (source.dy * u) / h, 0.048, 0.8);
    pose[at] = x;
    pose[at + 1] = y;
    pose[at + 2] = p;
    pose[at + 12] = anchor.x * w;
    pose[at + 13] = anchor.y * h;
    const weight = 0.35 + 0.65 * m.mass;
    load += weight;
    if (p <= 0 || p >= 1) {
      pose.fill(0, at + 3, at + 12);
      pose[at + 14] = pose[at + 15] = 0;
      pose[at + 4] = pose[at + 7] = pose[at + 11] = p || 0.17;
      pose[at + 8] = p ? x : pose[at + 12];
      pose[at + 9] = p ? y : pose[at + 13];
      continue;
    }
    cadence(cue, p);
    spatial(cue, u * hand, 2 * m.mass - 1, heading);
    pen.run(cue, row, q);
    // Play this exact gesture again in silence. Subtraction isolates
    // how the body heard the phrase, independent of its style or pose.
    // Keep that response when the type is too heavy to fly to its port.
    if (out) {
      const { cue: silent, value: r } = motion.quiet;
      silent.set(cue);
      silent.fill(-1, 11, 15);
      silent[15] = 0;
      pen.run(silent, row, r);
      pose[at + 14] = hand * Math.tanh(2.2 * (q[0] - r[0]) + 1.4 * (q[5] - r[5]));
      pose[at + 15] = Math.tanh(2.2 * (q[1] - r[1]) + 1.4 * (q[7] - r[7]));
    }
    const swing = sin(PI * p);
    const arc = swing * smooth(3.4 * swing);
    const advance = smooth((p + 0.054 * swing * q[5]) / 0.715);
    const travel = arc * (1.35 - 0.31 * m.mass);
    const twist = 0.98 * q[2] * hand * travel;
    const stretch = 1 + 0.36 * q[3] * arc;
    const size = (0.17 + 0.83 * smooth(2.07 * p)) * (1 + 0.39 * q[4] * arc);
    const sx = size / stretch,
      sy = size * stretch;
    pose[at + 3] = q[6];
    pose[at + 4] = sx * cos(twist);
    pose[at + 5] = -sy * sin(twist);
    pose[at + 6] = sx * sin(twist);
    pose[at + 7] = sy * cos(twist);
    const a = hand * q[0] * (source.orbital ? 2.39 : 1.53);
    const b = 1.29 * q[1];
    pose[at + 8] = mix(anchor.x * w, x, advance) + em * travel * (a * dx - b * dy);
    pose[at + 9] = mix(anchor.y * h, y, advance) + em * travel * (a * dy + b * dx);
    pose[at + 10] = q[7] * swing;
    pose[at + 11] = size;
    impulse += weight * (0.61 + 0.37 * q[7]) * arc;
  }
  motion.impulse = load ? impulse / load : 0;
  return motion;
}

// A travelling tension wave across the progress line. Evaluate a single
// learned hand at 25 positions, with no seam at the end of a period.
// The sound can bend it vertically. Only the player sets elapsed time.
// Sample a travelling pluck in seconds, independently of the display
// refresh rate. A short history lets the far end keep ringing after the
// last letter leaves. The emitter is fixed at the original contact.
export function echoLine() {
  const amplitudes = [1.72, 1.23, 0.75, 0.61, 0.54, 0.52, 0.46, 0.43];
  const heard = new Float32Array(25 * 8);
  const path = [];
  let clock = 0;
  return function (wire, dt, pluck) {
    if (!wire) {
      path.length = 0;
      clock = 0;
      return null;
    }
    clock += dt;
    while (path.length && clock - path[0].time > 0.84) path.shift();
    if (!path.length && !pluck) return wire;
    if (!path.length || dt > 0) path.push({ time: clock, pluck });
    // Mark one silent sample behind the last signal, then drain it.
    if (!pluck && !path.some((item) => item.pluck)) {
      path.length = 0;
      return wire;
    }
    heard.set(wire);
    for (let j = 0; j <= 24; j++) {
      let previous;
      for (const item of path) {
        const a = item.pluck;
        if (!a) {
          previous = undefined;
          continue;
        }
        const age = clock - item.time - 0.044 - 0.7 * Math.abs(j / 24 - a.x);
        if (age < 0 && previous && previous.pluck.row === a.row && item.time > previous.time) {
          const ratio = unit(1 + age / (item.time - previous.time));
          const gain = 1 - 0.5 * Math.abs(j / 24 - a.x);
          for (let k = 0; k < 8; k++) {
            const i = 8 * j + k;
            heard[i] += gain * amplitudes[k] * mix(previous.pluck.signal[k], a.signal[k], ratio);
          }
          break;
        }
        previous = age >= 0 ? item : undefined;
      }
    }
    return heard;
  };
}

export function tension() {
  const cue = new Float32Array(16),
    values = new Float32Array(25 * 8);
  const response = new Float32Array(25 * 8);
  let row;
  const echo = echoLine();
  function listen(time, dt, frame, memory, reduced, playing, pluck) {
    if (reduced) return echo(null);
    const first = row === undefined;
    if (first) row = 137 + 97 * (frame.direction?.[7] ?? 1) + 23 * (frame.script?.[5] ?? 0);
    if (playing || first) {
      cadence(cue, 0.192 * time);
      cue[0] = 0;
      cue[1] = 1;
      music(cue, memory, first ? 1 : -Math.expm1(-dt * 11));
      const pen = generator('ripcord');
      for (let i = 0; i <= 24; i++) {
        spatial(cue, (i - 12) / 12, 0, frame.bend);
        pen.run(cue, row, values, 8 * i);
      }
      const follow = first ? 1 : -Math.expm1(-dt * 12.6);
      for (let j = 0; j < values.length; j++) response[j] += follow * (values[j] - response[j]);
    }
    return echo(response, dt, pluck);
  }
  listen.reset = () => echo(null);
  return listen;
}

export function tensionAt(values, x, k) {
  if (!values) return 0;
  const s = 24 * unit(x);
  const i = Math.min(23, Math.floor(s));
  return mix(values[8 * i + k], values[8 * i + 8 + k], s - i);
}

// Keep the animated body inside the projection without a hard stop.
// The rational tail and its derivative meet the identity at the edge
// of the safe strip. Both endpoints are fixed even on a thin phone.
function easeEdge(x, home, start, extent, span) {
  const low = Math.min(home, start, span);
  if (x < low && low > 0) {
    const slack = 0.55 * low;
    return low - slack + (slack * slack) / (slack + low - x);
  }
  const high = Math.min(extent - home, extent - start, span);
  if (extent - x < high && high > 0) {
    const slack = 0.55 * high;
    return extent - high + slack - (slack * slack) / (slack + high - extent + x);
  }
  return x;
}

export function project(motion, spot) {
  const { width, height } = spot.stage;
  const { pose: z } = motion;
  const margin = 1.63 * spot.height;
  for (let i = 0; i < z.length; i += 16) {
    z[i + 8] = easeEdge(z[i + 8], z[i], z[i + 12], width, margin);
    z[i + 9] = easeEdge(z[i + 9], z[i + 1], z[i + 13], height, margin);
  }
}

// The last stage reads the momentum of the ink after both exchanges
// and projection. Measure displacement in em per second so it also works
// at variable frame rates. No characters, glyph IDs or screen positions
// enter this conditioning vector. It is shared with the training recorder.
export function loadCue(motion, em, dt) {
  const { pose: z, mass, impulse } = motion;
  const load = (motion.load ??= { cue: new Float32Array(16), vx: 0, vy: 0, drive: 0 });
  const { cue } = load;
  let w = 0,
    x = 0,
    y = 0,
    phase = 0,
    arch = 0,
    turn = 0,
    density = 0;
  for (let i = 0; i < mass.length; i++) {
    const j = 16 * i,
      p = z[j + 2],
      m = mass[i].mass + 0.42;
    w += m;
    phase += m * p;
    arch += 4 * m * p * (1 - p);
    turn += m * z[j + 6];
    density += m * mass[i].mass;
    x += m * z[j + 8];
    y += m * z[j + 9];
  }
  x /= w;
  y /= w;
  let xx = 0,
    xy = 0,
    yy = 0;
  for (let i = 0; i < mass.length; i++) {
    const j = 16 * i,
      m = mass[i].mass + 0.42;
    const u = (z[j + 8] - x) / em,
      v = (z[j + 9] - y) / em;
    xx += m * u * u;
    xy += m * u * v;
    yy += m * v * v;
  }
  const reach = Math.sqrt((xx + yy) / w);
  if (load.x != null && dt > 0) {
    const k = -Math.expm1(-dt * 12);
    load.vx += k * ((x - load.x) / (em * dt) - load.vx);
    load.vy += k * ((y - load.y) / (em * dt) - load.vy);
    load.drive += k * ((impulse - load.last) / dt - load.drive);
  }
  load.x = x;
  load.y = y;
  load.last = impulse;
  load.reach = reach;
  const shear = (2 * xy) / (xx + yy + 0.36 * w);
  cue[0] = (phase * 2) / w - 1;
  cue[1] = (2 * arch) / w - 1;
  cue[2] = 2 * impulse - 1;
  cue[3] = Math.tanh(load.vx * 0.1);
  cue[4] = Math.tanh(load.vy * 0.14);
  cue[5] = (2 * density) / w - 1;
  cue[6] = Math.tanh(0.71 * (reach - 1.18));
  cue[7] = shear;
  cue[8] = clip((1.76 * turn) / w, -1, 1);
  cue[9] = motion.out ? 1 : -1;
  cue[10] = Math.tanh(load.drive * 0.39);
  cue.set(motion.cue.subarray(11), 11);
  return load;
}
