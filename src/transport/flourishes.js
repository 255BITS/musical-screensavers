import { plume } from './nibs.js';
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
    if (start === 'anemone') {
      const span = em * (0.98 + 0.51 * seed + 0.47 * row[k + 1] + 0.15 * sin(theta)) * room;
      const sway = 0.21 + 0.14 * row[k + 6] + 0.12 * lift;
      let px, py;
      c.beginPath();
      for (let b = 0; b <= 24; b++) {
        const v = b / 24;
        const pos = k + 8 * b;
        const curl = 0.63 * row[pos + 1] + 0.44 * sin(theta - v * 6.7 + 0.85 * row[pos + 6]);
        px = x + em * v * (0.12 * row[pos] + sway * curl);
        py = y + v * span;
        if (!b) c.moveTo(px, py);
        else c.lineTo(px, py);
        if (b % 3 === 1) lightDot(c, px, py, 0.63 + 0.56 * lift, ink, 0.48 * a);
      }
      trace(c, ink, 0.79 + 0.58 * seed, 0.56 * a);
      light(c, px, py, 0.81 + 0.82 * lift, white, 0.55 * a);
    } else if (start === 'waterline') {
      const h = Math.max(0.63 * em, (style.surface ?? 0) - cy) + em * (0.2 + 0.19 * seed);
      if (progress < 0.43) {
        const v = progress / 0.43;
        light(c, x, y + (h - y) * v * v, 1.19 + lift, white, a * sin(PI * v * 0.74));
      } else {
        const v = (progress - 0.43) / 0.57;
        const radius = em * (0.056 + v * (0.29 + 0.16 * row[k + 2]));
        c.beginPath();
        c.ellipse(x, h, radius, 0.17 * radius, 0, 0.15 * PI, 1.82 * PI);
        trace(c, ink, 1.04, a * 0.47 * (1 - v));
      }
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
