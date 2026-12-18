import { generator, plume } from './nibs.js';
import { materials } from './materials.js';
import { sampleAt } from './contour.js';
import { mix, smooth, unit } from './setting.js';

const { cos, sin, PI } = Math;
const tau = 2 * PI;

// The tips are real grains from the writing. Look for the highest and
// lowest points of ink across the width, even on joining scripts. Never
// attach a spray to a space or to the width of a DOM text rectangle.
function tips(line) {
  const { dots, width, em } = line;
  const slots = Array.from({ length: Math.min(14, Math.ceil(width / em) + 1) }, () => ({}));
  for (let i = 0; i < dots.length; i += 4) {
    const u = unit(dots[i] / width);
    const cell = slots[Math.min(slots.length - 1, Math.floor(u * slots.length))];
    if (cell.top === undefined || dots[i + 1] < dots[cell.top + 1]) cell.top = i;
    if (cell.bottom === undefined || dots[i + 1] > dots[cell.bottom + 1]) cell.bottom = i;
  }
  return slots.filter((s) => s.top !== undefined);
}

function light(c, x, y, r, color, gain) {
  c.globalAlpha = unit(gain);
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.fill();
  c.globalAlpha *= 0.13;
  c.beginPath();
  c.arc(x, y, 3 * r, 0, tau);
  c.fill();
}
function trace(c, ink, w, weight) {
  c.strokeStyle = ink;
  c.lineWidth = w;
  c.globalAlpha = unit(weight);
  c.stroke();
}

// Use one learned row per stroke tip. Vary position and phase smoothly
// along the arm or across a drop's flight and wake. The score can change
// the recoil without starting a new clock or moving the root of the arm.
function tide(spot, music, name) {
  const state = (spot[name] ??= {
    net: generator(name),
    cue: new Float32Array(16),
    output: new Float32Array(8),
    arms: new Float32Array(17 * 6),
  });
  const { cue } = state;
  cue[8] = spot.features[1];
  cue[10] = spot.features[5];
  cue[11] = music.memory[4];
  cue[12] = music.memory[5];
  cue[13] = music.memory[6];
  cue[14] = music.memory[3];
  cue[15] = music.memory[15];
  return state;
}

function pull(state, row, u, reach, a, b, grain) {
  const { net, cue: x, output } = state;
  x[0] = u;
  x[1] = reach;
  x[2] = sin(a);
  x[3] = cos(a);
  x[4] = sin(b);
  x[5] = cos(b);
  x[6] = sin(2 * a - b);
  x[7] = cos(2 * a - b);
  x[9] = grain;
  return net.run(x, row, output);
}

function fronds(c, state, row, em, strength, x, y, seed, time, span, ink, pearl) {
  // A comb and its finer twin share the same bends. Quadratic segments
  // meet on the midpoint of each successive pair of samples.
  const { arms } = state;
  const grain = 2 * seed - 1;
  const phase = time * (1.12 + 0.28 * grain) + tau * seed;
  const pulse = 2.21 * time + row;
  const twinned = seed > 0.41;
  let power = 0;
  for (let j = 0; j <= 16; j++) {
    const v = j / 16;
    const p = 6 * j;
    const z = pull(state, row, 2 * v - 1, (2 * span) / em - 2.45, phase - 7.2 * v, pulse - 14.8 * v, grain);
    const fan = v * (0.054 + 0.05 * z[5]) * em;
    arms[p] = x + em * v * (0.32 * z[0] + 0.043 * z[2]);
    arms[p + 1] = y + v * span * (1 + 0.073 * z[1]);
    arms[p + 2] = arms[p] + fan * (0.9 + 1.5 * z[2]);
    arms[p + 3] = arms[p + 1] - v * span * (0.14 + 0.082 * z[6]);
    arms[p + 4] = unit(0.37 + 0.42 * z[4] + 0.27 * z[7]);
    arms[p + 5] = z[3];
    power += arms[p + 4];
  }
  for (let f = 0; f <= (twinned ? 2 : 0); f += 2) {
    c.beginPath();
    c.moveTo(x, y);
    for (let j = 1; j < 16; j++) {
      const k = j * 6 + f;
      const u = arms[k],
        v = arms[k + 1];
      c.quadraticCurveTo(u, v, 0.5 * (u + arms[k + 6]), 0.5 * (v + arms[k + 7]));
    }
    const end = 96 + f;
    c.lineTo(arms[end], arms[end + 1]);
    trace(c, f ? pearl : ink, f ? 0.74 : 0.86 + 0.43 * seed, strength * (f ? 0.21 : 0.42 + 0.016 * power));
  }
  for (let j = 1; j <= 16; j++) {
    const k = j * 6;
    const w = arms[k + 4];
    lightDot(c, arms[k], arms[k + 1], 0.44 + 0.67 * w, ink, strength * (0.076 + 0.74 * w * w));
    if (w > 0.42)
      lightDot(c, arms[k], arms[k + 1], 0.49, pearl, (w - 0.42) * strength * (0.55 + 0.47 * arms[k + 5]));
  }
  light(c, arms[96], arms[97], 0.68 + 1.03 * arms[100], pearl, strength * (0.11 + 0.72 * arms[100]));
}

function splash(c, state, row, em, strength, x, y, seed, time, u, floor, ink, pearl) {
  const grain = 2 * seed - 1;
  const phase = time * (1.49 + 0.28 * grain) + tau * (seed + 0.618 * row);
  const age = phase / tau - Math.floor(phase / tau);
  const gap = Math.max(0, floor - y);
  const reach = unit(gap / (6 * em));
  const z = pull(state, row, 2 * u - 1, 2 * reach - 1, phase, 0.77 * time + row, grain);
  const fall = 0.32 + 0.24 * reach;
  const drift = (0.11 + 0.27 * reach) * em * z[0];
  const shade = 0.53 + 0.39 * z[5];
  // A detached drop carries a short tail. Ease the offset to zero at
  // contact so the expanding arc begins exactly where the drop lands.
  if (age < fall) {
    const v = age / fall;
    const h = v * v;
    const px = x + drift * v;
    const py = y + gap * (h + 0.21 * h * (1 - h) * z[1]);
    const a = strength * smooth(v * 4);
    light(c, px, py, 1.51 + 0.43 * z[2] + 0.34 * z[7], ink, a * (0.67 + 0.3 * z[7]));
    lightDot(c, px, py, 0.82, pearl, a * shade);
    if (gap > 1.3 * em) {
      c.beginPath();
      c.moveTo(px, py);
      c.lineTo(px - 0.034 * drift, py - em * v * (0.13 + 0.091 * z[1]));
      trace(c, ink, 0.88, a * v * 0.43);
    }
  } else {
    const v = (age - fall) / (1 - fall);
    const radius = em * (0.023 + v * (0.437 + 0.19 * z[2] + 0.085 * z[4]));
    const h = radius * (0.17 + 0.062 * z[6]);
    c.beginPath();
    c.ellipse(x + drift, floor, radius, h, 0, PI * (0.16 + 0.14 * z[4]), PI * (1.84 + 0.11 * z[4]));
    trace(c, ink, 1.02, strength * (0.57 + 0.26 * z[7]) * (1 - v));
    // Brief reflected recoil. It dies before the next drop starts.
    if (v < 0.34) {
      const t = v / 0.34;
      for (const side of [-1, 1]) {
        const height = (0.079 + 0.041 * z[3] + side * 0.025 * z[2]) * em;
        light(
          c,
          x + drift + side * radius,
          floor - 4 * t * (1 - t) * height,
          1.38 - 0.71 * t,
          pearl,
          shade * strength * (1 - t) * (0.7 + 0.25 * z[7])
        );
      }
    }
  }
}

// Sample the same bundle as the main stroke. Once the name has formed,
// keep some of its momentum in a small, scene-specific ornament.
export function flourish(c, take, spot, paint, music, style, frame) {
  const strength = smooth((take.enter - 0.58) / 0.42) * (1 - smooth(take.exit * 3.1));
  if (strength <= 0 || take.reduced) return;
  const before = materials[frame.a.name];
  const after = materials[frame.b.name];
  const change = before[0] !== after[0];
  function show(material, incoming) {
    const [name, , zone] = material;
    const blend = (u) => {
      if (!change) return 1;
      const x = 8 * u;
      const i = Math.min(7, Math.floor(x));
      const p = style.cover ? mix(style.cover[i], style.cover[i + 1], x - i) : frame.mix;
      return incoming ? p : 1 - p;
    };
    let row = spot.gather.ribbon;
    if (name !== spot.start) {
      // Each extra hand is sampled once per line. Keep a completed wave
      // in the new material until the last particle departs.
      const bank = (spot.ornaments ??= new Map());
      if (!bank.has(name)) {
        const heading = spot.gather.axes[1];
        bank.set(
          name,
          plume(name, spot.seed, spot.hand, false, spot.sourcePower, heading, music.memory).data
        );
      }
      row = bank.get(name);
    }
    decorate(c, take, spot, paint, music, style, strength, name, zone, row, blend);
  }
  if (change && frame.mix < 1) show(before, false);
  if (!change || frame.mix > 0) show(after, true);
}

function decorate(c, take, spot, paint, music, style, strength, start, zone, row, blend) {
  const { script, voice, clock: t, air, flash, bass } = music;
  const { line } = take;
  const { cx, cy, width: w, height: em, scale, features, hand } = spot;
  const { primary, secondary, white } = paint;
  const { incline, arch, wave, phase } = style;
  const s = (spot.tips ??= tips(line));
  const cord = start === 'anemone' ? tide(spot, music, 'silkweed') : null;
  const wet = ['lake', 'pond', 'river'].includes(zone);
  const rain =
    start === 'waterline' || (wet && style.surface !== undefined) ? tide(spot, music, 'dewfall') : null;
  const lift = unit(0.45 * air + 0.26 * flash + 0.18 * (1 + voice[4]) + 0.31 * wave);
  const gain = strength * (0.63 + 0.34 * lift);
  const side = hand > 0 ? 1 : -1;
  const dir = ['anemone', 'cadenza', 'voltaic', 'argent', 'waterline'].includes(start) ? 1 : -1;
  const leg = Math.min(1, (spot.stage.height - ((spot.stage.compact ? 146 : 155) + cy)) / em);
  const room = dir > 0 ? unit(leg) : unit((cy - em) / em);
  const { dots } = line;
  c.save();
  c.translate(cx, cy);
  c.lineCap = c.lineJoin = 'round';
  c.globalCompositeOperation = 'lighter';
  if (start === 'orbits') {
    // A single tipped ellipse. One arc passes behind the name and the
    // front limb carries a little moving satellite.
    const orbit = (gain * (blend(0) + blend(0.5) + blend(1))) / 3;
    const rx = w * 0.54 + em * 0.5,
      ry = em * (0.67 + 0.084 * bass + 0.11 * features[2]);
    const angle = 0.14 * features[1] + 0.052 * side + 0.028 * sin(t * 0.64);
    c.rotate(angle);
    const theta = side * (0.39 * t + row[6]);
    for (let j = 0; j < 2; j++) {
      c.beginPath();
      c.ellipse(0, 0, rx + 0.11 * em * j, ry + 0.055 * em * j, 0, theta - 3.72 + j * 1.08, theta + 0.52);
      trace(c, j ? secondary : primary, j ? 0.72 : 1.05, orbit * (j ? 0.23 : 0.42));
    }
    for (let j = 0; j < 10; j++) {
      const a = theta - 0.058 * j + 0.012 * row[8 * j + 6];
      light(
        c,
        rx * cos(a),
        ry * sin(a),
        j ? 1.16 : 2.32 + 1.51 * lift,
        j ? primary : white,
        orbit * (1 - 0.087 * j)
      );
    }
  }
  if (start === 'auroral') {
    // Fold a translucent curtain back into the tops of the strokes.
    const g = c.createLinearGradient(0, -1.64 * em, 0, 0.04 * em);
    g.addColorStop(0, 'transparent');
    g.addColorStop(0.63, secondary);
    g.addColorStop(1, 'transparent');
    c.fillStyle = g;
    for (let j = 0; j < 142; j++) {
      const u = j / 141;
      const k = 8 * (Math.floor(24 * u) + 25 * (j % 5));
      const x = w * (u - 0.5);
      const depth = unit(0.54 + 0.34 * row[k + 1] + 0.23 * cos(u * 15 - t) + 0.19 * bass);
      c.globalAlpha = gain * blend(u) * depth * (0.083 + 0.039 * row[k + 4]) * sin(PI * u);
      c.fillRect(x, -em * (0.41 + 1.15 * depth), Math.max(1, w / 135), em * (0.47 + 1.18 * depth));
    }
  }
  for (let i = 0; i < s.length; i++) {
    const p = s[i][dir > 0 ? 'bottom' : 'top'];
    const seed = dots[p + 2],
      k = 8 * (25 * (i % 5));
    const u = unit(dots[p] / line.width),
      local = sampleAt(style.curve, u);
    const x = w * (u - 0.5) - local(2) * dots[p + 1] * scale;
    const j = 8 * Math.min(8, Math.round(8 * u));
    const y =
      (1 + local(1)) * dots[p + 1] * scale +
      em * local(0) +
      incline * (u - 0.5) +
      arch * (4 * u * (1 - u) - 0.48) +
      em *
        (0.048 * script[j + 5] -
          0.055 * script[j + 1] +
          (0.035 + 0.037 * style.body) * sin(1.98 * t - 5.36 * u + script[j + 4]));
    const progress = (0.27 * t + seed + 0.31 * i) % 1;
    const ink = i % 2 ? secondary : primary;
    const distance = take.figure === 2 ? Math.abs(2 * u - 1) : take.figure === 0 ? u : 1 - u;
    const crest = wave * smooth(1 - 4.1 * Math.abs(phase - distance));
    const theta = t * (0.8 + 0.31 * row[k + 6]) + seed * tau;
    const a = gain * blend(u) * room * (0.95 + 0.13 * row[k + 4] + 0.37 * crest + 0.29 * local(10));
    const stream = (spot.seed + i * 41) % 384;
    if (rain && (start === 'waterline' || i % 3 === 1)) {
      const base = wet ? Math.max(0.63 * em, (style.surface ?? 0) - cy) : 0.63 * em;
      const floor = base + em * (0.2 + 0.19 * seed);
      const splashGain = wet ? (style.reflection ?? 0) * (start === 'waterline' ? 1 : 0.69) : 0.74;
      if (splashGain > 0.001)
        splash(c, rain, stream, em, a * splashGain, x, y, seed, t, u, floor, ink, white);
    }
    if (cord) {
      const span = em * (0.99 + 0.57 * seed + 0.46 * row[k + 1] + 0.12 * sin(theta)) * room;
      fronds(c, cord, stream, em, a, x, y, seed, t, span, ink, white);
    } else if (start === 'cinders' || start === 'argent') {
      const fire = start === 'cinders';
      const wind = zone === 'bridge' ? 0.71 : 0.27;
      const drift = fire ? -1 : 1;
      for (let n = 0; n < 4; n++) {
        const v = (progress + n * 0.237) % 1;
        const sub = v * 24,
          idx = Math.floor(sub);
        const pos = k + idx * 8;
        const q = (j) => mix(row[pos + j], row[pos + 8 + j], sub - idx);
        const px = x + em * v * (wind * side + 0.38 * sin(1.7 * theta + n + q(0)) + 0.39 * q(1));
        const py = y + em * v * (0.68 + 0.63 * seed + 0.23 * q(2)) * drift;
        const power = a * sin(PI * v) * (0.59 + 0.17 * cos(2.97 * theta + n) + 0.31 * lift);
        const r = 0.71 + 0.74 * seed + 0.47 * lift;
        light(c, px, py, r, n ? ink : white, power);
        if (!fire || !n) {
          c.globalAlpha = unit(0.6 * power);
          c.fillRect(px - 0.32, py - 2.56 * r, 0.64, 5.12 * r);
          if (!fire) c.fillRect(px - 2.56 * r, py - 0.32, 5.12 * r, 0.64);
        }
      }
    } else if (start === 'lattice' || start === 'rosette') {
      if (i > 0 && i < s.length - 1) continue;
      const end = i ? 1 : -1;
      const len = em * (0.57 + 0.09 * cos(theta) + 0.13 * lift);
      let px = x,
        py = y;
      c.beginPath();
      c.moveTo(px, py);
      for (let b = 1; b <= 24; b++) {
        const v = b / 24;
        const pos = k + 8 * b;
        px = x + end * len * (1.18 * v + 0.26 * row[pos]);
        py = y + len * (0.53 * row[pos + 1] - 0.45 * sin(PI * v) + 0.36 * v * cos(theta));
        if (start === 'lattice' && b % 6) continue;
        c.lineTo(px, py);
        if (b % 6 === 0) lightDot(c, px, py, 1.52, secondary, a * 0.8);
      }
      trace(c, ink, 1.31, 0.62 * a);
      c.save();
      c.translate(px, py);
      for (let n = 0; n < 5; n++) {
        c.rotate(tau / 5);
        c.beginPath();
        if (start === 'rosette') c.ellipse(0, -len * 0.22, len * 0.109, len * 0.215, 0, 0, tau);
        else {
          c.moveTo(0, 0);
          c.lineTo(-len * 0.088, -len * 0.306);
          c.lineTo(len * 0.11, -len * 0.24);
          c.closePath();
        }
        trace(c, n % 2 ? primary : secondary, 1.01, 0.59 * a);
      }
      c.restore();
    } else if (start === 'cadenza' || start === 'voltaic') {
      const py = y + em * (0.18 + 0.21 * seed);
      const x2 = x + em * (0.26 + 0.13 * row[k + 6]);
      const wire = start === 'cadenza';
      c.beginPath();
      c.moveTo(x, py);
      for (let b = 1; b <= 24; b += wire ? 1 : 3) {
        const v = b / 24;
        const bend = wire ? sin(PI * v) * sin(t * 4.31 + i) : row[k + 8 * b + 1];
        c.lineTo(x + v * (x2 - x), py + em * bend * (0.17 * lift + 0.09 * crest));
      }
      trace(c, ink, 0.93, a * (0.35 + 0.26 * lift));
      light(c, x, py, 1.35 + 0.58 * lift, white, a * 0.72);
    }
  }
  c.restore();
}

// Unlike an arc, a luminous point inside a growing path does not reset it.
function lightDot(c, x, y, r, ink, alpha) {
  c.fillStyle = ink;
  c.globalAlpha = unit(alpha);
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
}
