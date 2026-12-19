import { edgeInputs, exposureAt, incident } from './light.js';
import { generator, hasGenerator } from './nibs.js';
import { materials } from './materials.js';
import { mix, unit } from './setting.js';

const { sin, cos } = Math;

// Every point on a name sees the same hand. Change the conditioning
// along the line, never its learned row. Filter incident light more
// slowly than a musical attack. Neither can reflow a word.
function palette(spot) {
  return (spot.contour ??= {
    tint: new Float32Array(72),
    next: new Float32Array(72),
    gesture: new Float32Array(72),
    input: new Float32Array(16),
    response: new Float32Array(8),
    samples: new Float32Array(108),
    edge: new Float32Array(72),
    cover: new Float32Array(9),
    pulse: new Float32Array(9),
  });
}

export function contour(spot, sound, style, reduced, frame) {
  const state = palette(spot);
  const { tint, next, gesture, input: x, response: y, samples } = state;
  if (reduced) {
    state.vibration = null;
    return samples.fill(0);
  }
  const { light, seed, features, origin, width, height: em, start, zone } = spot;
  const { dt, memory, clock } = sound;
  const { arch, incline } = style;
  if (light && state.light !== light) {
    const glaze = generator('glaze');
    for (let j = 0; j <= 8; j++) {
      const d = j / 8 - 0.5;
      const v = spot.y + (d * incline + arch * (0.52 - 4 * d * d)) / spot.stage.height;
      incident(light, spot.x + d * spot.span, v, x);
      glaze.run(x, seed + 29, next, 8 * j);
    }
    if (!state.light) tint.set(next);
    state.light = light;
  }
  const q = -Math.expm1(-dt * 3.41);
  const hand = generator('swash');
  const flow = ['waterline', 'anemone', 'auroral'].includes(start);
  const lyric = flow ? 1 : zone === 'card' || zone === 'bridge' ? -0.85 : 0.08;
  const curve = flow ? 0.15 : lyric < 0 ? 0.064 : 0.109;
  const length = Math.min(1, (0.27 * width) / em);
  const play = state.ready ? -Math.expm1(-dt * 6.6) : 1;
  x[5] = features[1];
  x[6] = features[2];
  x[7] = lyric;
  x[8] = 2 * spot.sourcePower - 1;
  x[9] = spot.span * 2.72 - 1;
  x[10] = memory[4];
  x[11] = memory[5];
  x[12] = memory[6];
  x[13] = memory[3];
  x[14] = memory[7];
  x[15] = memory[15];
  for (let j = 0; j <= 8; j++) {
    const k = j * 8,
      p = j * 12;
    const u = j / 4 - 1;
    const phase = clock * 1.08 + 2 * u + features[7] + origin.x * 3.4;
    x[0] = u;
    x[1] = 2 * u * u - 1;
    x[2] = sin(phase);
    x[3] = cos(phase);
    x[4] = sin(phase + u);
    hand.run(x, seed + 211, y);
    for (let i = 0; i < 8; i++) {
      tint[k + i] += q * (next[k + i] - tint[k + i]);
      gesture[k + i] += play * (y[i] - gesture[k + i]);
    }
    const a = gesture.subarray(k, k + 8);
    // Lift, foreshortening, angle (filled below), and a travelling glint.
    samples[p] = length * (curve * a[0] + 0.069 * a[4] + 0.029 * a[6]);
    samples[p + 1] = length * (0.079 * a[1] + 0.032 * a[5]);
    samples[p + 3] = 0.21 * a[2] + 0.18 * a[7];
    // Incident colour, key strength, light direction, grazing highlight
    // and the amount of ink still close to the luminous edge.
    const gain = 0.24 + 0.14 * tint[k + 3] + 0.071 * tint[k + 6];
    for (let i = 0; i < 3; i++) samples[p + 4 + i] = gain * tint[k + i];
    samples[p + 7] = tint[k + 3];
    samples[p + 8] = tint[k + 4];
    samples[p + 9] = tint[k + 5];
    samples[p + 10] = 0.21 * tint[k + 6] + 0.22 * a[3];
    samples[p + 11] = 0.15 * tint[k + 7] + 0.33 * a[6];
  }
  if (frame.strings || state.vibration) ringType(state, spot, frame.strings, lyric, length, dt);
  if (style.sweeping) crosslight(spot, sound, style, frame, state);
  else {
    state.edge.fill(0);
    state.transition = null;
  }
  for (let j = 0; j <= 8; j++) {
    const a = Math.max(0, j - 1),
      b = Math.min(8, j + 1);
    const grade = ((samples[12 * b] - samples[12 * a]) * em * 8) / (b - a);
    samples[12 * j + 2] = Math.min(0.22, Math.max(-0.22, (incline + arch * (4 - j) + grade) / width));
  }
  state.ready = true;
  return samples;
}

// On a reversal the old note releases on one side of zero while the
// incoming one attacks on the other. A switch on absolute magnitude
// would jump by a finite amount at exactly equal and opposite pressure.
export function pressureStep(before, target, reach, relax) {
  if (before * target < 0) return before * (1 - relax) + target * reach;
  return before + (target - before) * (Math.abs(target) > Math.abs(before) ? reach : relax);
}

// A low note rolls in from one end. The bow answers from the other
// and a brush catches the middle first. Give all nine stops the same
// learned row, both under the strings and with the strings muted. Their
// difference can lift a word, but cannot change its face or advance.
export function ringType(state, spot, packet, material, length, dt) {
  if ((!packet && !state.vibration) || !hasGenerator('tremolo')) return;
  const { input, samples, response } = state;
  const pen = generator('tremolo');
  const v = (state.vibration ??= {
    rest: new Float32Array(72),
    shape: new Float32Array(72),
    fresh: true,
  });
  const reach = -Math.expm1(-dt * 25);
  const relax = -Math.expm1(-dt * 16);
  let peak = 0;
  for (let stop = 0; stop <= 8; stop++) {
    const j = spot.hand < 0 ? 8 - stop : stop;
    const k = 8 * stop,
      p = 12 * stop;
    if (packet) {
      const u = j / 4 - 1;
      input[12] = u;
      input[13] = sin(Math.PI * u);
      input[14] = cos(Math.PI * u);
      input[15] = material;
      if (v.fresh) {
        input.fill(0, 0, 12);
        pen.run(input, spot.seed + 517, v.rest, k);
      }
      for (let lane = 0; lane < 3; lane++) {
        const index = lane === 0 ? j : lane === 1 ? 8 - j : 2 * Math.abs(j - 4);
        const start = 36 * lane + 4 * index;
        input[lane * 4] = packet[start] / 255;
        for (let i = 1; i < 4; i++) input[4 * lane + i] = (packet[start + i] - 128) / 127;
      }
      pen.run(input, spot.seed + 517, response);
    }
    for (let i = 0; i < 8; i++) {
      const before = v.shape[k + i];
      const target = packet ? Math.max(-1, Math.min(1, response[i] - v.rest[k + i])) : 0;
      v.shape[k + i] = pressureStep(before, target, reach, relax);
      peak = Math.max(peak, Math.abs(v.shape[k + i]));
    }
    // The tilt is recomputed below after the moving surface and any
    // transition have both pressed on the same baseline.
    samples[p] += 0.083 * length * v.shape[k];
    samples[p + 1] += 0.077 * length * v.shape[k + 1];
    samples[p + 3] += 0.22 * v.shape[k + 2];
    for (let i = 0; i < 3; i++) samples[p + 4 + i] += 0.14 * v.shape[k + 3 + i];
    samples[p + 10] += 0.24 * v.shape[k + 6];
    samples[p + 11] += 0.28 * v.shape[k + 7];
  }
  v.fresh = false;
  if (!packet && peak < 0.0001) state.vibration = null;
}

// Ink and the little ornaments share the same registration. Linear
// interpolation avoids eight stationary points in the travelling wave.
export function sampleAt(row, u) {
  const pos = unit(u) * 8;
  const j = Math.min(7, Math.floor(pos));
  return (i) => mix(row[j * 12 + i], row[j * 12 + i + 12], pos - j);
}

// The front crosses the name where the ink actually lies, even when the
// control row is in a different scene. A sharp boundary may travel many
// pixels in a single frame. Filter the effect on pressure, not the music.
function crosslight(spot, sound, style, frame, state) {
  const { input: x, response: y, samples, edge, cover, pulse } = state;
  const { memory, dt } = sound;
  const { width, height: em, seed } = spot;
  const pen = frame.veil ? generator('crosslight') : null;
  const follow = -Math.expm1(-dt * 14.6);
  const first = state.transition !== frame.b;
  state.transition = frame.b;
  x[11] = memory[4];
  x[12] = memory[5];
  x[13] = memory[6];
  x[14] = memory[3];
  x[15] = memory[15];
  const a = frame.a.tone,
    b = frame.b.tone;
  for (let j = 0; j <= 8; j++) {
    const u = j / 8,
      d = u - 0.5,
      p = 12 * j,
      k = 8 * j;
    const sx = spot.x + d * spot.span;
    const sy =
      spot.y + (em * samples[p] + d * style.incline + style.arch * (0.52 - 4 * d * d)) / spot.stage.height;
    if (pen) {
      edgeInputs(frame.veil, sx, sy, frame.mix, x);
      x[10] = 2 * u - 1;
      pen.run(x, seed + 467, y);
    } else {
      // Older hosts only send the two lower scan lines.
      x[0] = 2 * sound.crossing(sx) - 1;
      y.fill(0);
    }
    const weight = mix(frame.mix, 0.5 + 0.5 * x[0], 0.91);
    // A retained latent row is evaluated across the complete line.
    const q = first ? 1 : follow;
    for (let i = 0; i < 8; i++) edge[k + i] += q * (y[i] - edge[k + i]);
    const colour = unit(weight + 0.085 * edge[k + 5] * 4 * weight * (1 - weight));
    cover[j] += q * (colour - cover[j]);
    const crest = 4 * cover[j] * (1 - cover[j]) * Math.min(1, frame.mix * 9, (1 - frame.mix) * 9);
    const bend = Math.min(1, width / (em * 3));
    pulse[j] = crest * unit(0.81 + 0.32 * edge[k + 4] + 0.18 * edge[k + 7]);
    samples[p] += crest * bend * (0.118 * edge[k + 1] + 0.064 * edge[k]);
    samples[p + 1] += crest * 0.079 * edge[k + 2];
    samples[p + 3] += crest * (0.08 + 0.16 * edge[k + 4]);
    samples[p + 10] += crest * (0.29 * edge[k + 3] + 0.24 * edge[k + 7]);
    samples[p + 11] += crest * (0.29 + 0.29 * edge[k + 6]);
    // As the ink acquires the incoming pigment, preserve the local key
    // light. Both endpoints are exact, even for a very short transition.
    const dye = (cover[j] - frame.mix) * Math.min(1, frame.mix * 9, (1 - frame.mix) * 9);
    for (let c = 0; c < 3; c++) {
      const shift = 16 - 8 * c;
      const diff = ((b >> shift) & 255) - ((a >> shift) & 255);
      samples[p + 4 + c] += (0.84 * dye * diff) / 255;
    }
  }
  style.cover = cover;
  style.pulse = pulse;
}

const wet = (scene) => ['river', 'lake', 'pond'].includes(materials[scene.name][2]);
export const facets = 28;
// The reflection is another performance of the moving line, sampled
// through a learned field of surface facets. One hand for all ripples.
export function water(spot, frame, sound, style) {
  const before = wet(frame.a),
    after = wet(frame.b);
  if (!before && !after) return;
  // A line can arrive from the open sky. Its image belongs below the
  // bank, and the crossing reaches the water at a different time.
  const h = spot.stage.height;
  const edge = frame.shore ?? 0;
  const depth = Math.max(0, edge - spot.y);
  const { width, compact } = spot.stage;
  const pad = Math.max(0, width - (compact ? 680 : 1560)) * 0.5;
  const left = spot.cx - spot.width * 0.5;
  const marks = left < pad + 140 || left + spot.width > width - pad - 380;
  const floor = h - (marks ? (compact ? 141 : 152) : 59);
  const space = Math.max(0, floor - h * edge - spot.height);
  const slack = Math.min(space, h * (0.022 + Math.min(0.115, depth * 0.29)));
  const start = Math.max(spot.cy + 0.63 * spot.height, h * edge + slack);
  style.surface = start;
  style.reflection = 0;
  if (start >= floor) return;
  let q = frame.mix;
  if (frame.veil && before !== after) {
    const y = (start + 0.32 * spot.height) / h;
    let visible = 0;
    for (let j = -2; j <= 2; j++) visible += exposureAt(frame.veil, spot.x + j * 0.2 * spot.span, y);
    q = mix(q, visible / 5, Math.min(0.91, 7 * q, 7 * (1 - q)));
  }
  const amount = mix(+before, +after, q) * unit((floor - start) / (0.79 * spot.height));
  if (amount <= 0.001) return;
  const { input: x, response: y } = palette(spot);
  const { memory, dt, clock } = sound;
  const sheet = (spot.water ??= new Float32Array(facets * 8));
  const pen = generator('moonglade');
  x[8] = spot.features[1];
  x[9] = 2 * spot.sourcePower - 1;
  x[10] = spot.features[5];
  x[11] = memory[4];
  x[12] = memory[5];
  x[13] = memory[6];
  x[14] = memory[3];
  x[15] = memory[15];
  const tilt = spot.features[2] * 2.51;
  const follow = spot.wet ? -Math.expm1(-dt * 19) : 1;
  for (let j = 0; j < facets; j++) {
    const d = j / (facets - 1),
      u = 2 * d - 1;
    const low = clock * 0.73 + 6.26 * d + tilt;
    const mid = clock * 1.64 + 22.7 * d - tilt;
    const high = clock * -1.21 + 51.46 * d + 2.1 * tilt;
    x[0] = u;
    x[1] = 2 * u * u - 1;
    x[2] = sin(low);
    x[3] = cos(low);
    x[4] = sin(mid);
    x[5] = cos(mid);
    x[6] = sin(high);
    x[7] = cos(high);
    pen.run(x, spot.seed + 41, y);
    for (let k = 0; k < 8; k++) sheet[8 * j + k] += follow * (y[k] - sheet[8 * j + k]);
  }
  spot.wet = true;
  style.facets = sheet;
  style.reflection = amount;
}
