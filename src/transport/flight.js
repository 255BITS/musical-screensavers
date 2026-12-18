import { lanes, plume } from './nibs.js';
import { unit, mix, smooth } from './setting.js';

const { abs, sin, cos, PI } = Math;
const tau = 2 * PI;

// The predicted displacement is in a local frame along and across the
// chord. Endpoints are geometric constraints. A strand always starts at
// a real light and lands at a learned point of the glyph.
export function passage(spot, stage, memory, out, name, lamp = spot.source) {
  const { width, height } = stage;
  const ox = lamp.x * width,
    oy = lamp.y * height;
  const dx = spot.cx - ox,
    dy = spot.cy - oy;
  const length = Math.max(1, Math.hypot(dx, dy));
  const hx = dx / length,
    hy = dy / length;
  const em = spot.height;
  const span = Math.min(3.15 * em, 0.29 * length + 0.73 * em);
  const normal = hx < 0 ? -1 : 1;
  const seek = plume(name, spot.seed + (out ? 131 : 0), spot.hand, out, spot.sourcePower, hy, memory);
  const attr = new Float32Array(8);
  const point = { attr };
  function trace(u, lane, s, px, py, clock, scatter, grain) {
    const q = seek(lane, u, attr);
    const arc = sin(PI * u);
    const turn = q[6] * 3.8 + clock * 1.32 + tau * (grain + 0.72 * u);
    const loose = scatter * (0.153 + 0.104 * q[3]);
    const across = normal * span * (q[1] + loose * cos(turn));
    const along = span * (0.69 * q[0] + loose * sin(turn));
    point.x = mix(s.x * width, px, u) + arc * (along * hx - across * hy);
    point.y = mix(s.y * height, py, u) + arc * (along * hy + across * hx);
    return point;
  }
  trace.lamp = lamp;
  trace.axes = [hx, hy, normal, span];
  trace.ribbon = seek.data;
  trace.attributes = (lane, u) => seek(lane, u, attr);
  return trace;
}

// Specks, filaments and glints use the same path and release order as
// the ink. Only a narrow time slice of a strand shines on any given beat.
function glint(c, x, y, size, vertical) {
  c.fillRect(x - size, y - 0.37, 2 * size, 0.74);
  c.fillRect(x - 0.37, y - vertical, 0.74, 2 * vertical);
}

export function filament(c, take, spot, path, paint, sound) {
  const { enter, exit } = take;
  const { clock: t, bass, air, flash, voice } = sound;
  const { cx, cy, width: w, height: em, hand } = spot;
  const source = path.lamp;
  const { primary, secondary, white } = paint;
  const cut = take.cut && enter < 1;
  const out = exit > 0 && !cut;
  const p = out ? 1 - exit : enter;
  const crest = unit(4 * p * (1 - p));
  const breath = 0.12 + 0.09 * air + 0.14 * flash + 0.04 * voice[4];
  const alpha = smooth(p * 6) * (1 - smooth((p - 0.58) * 2.39)) * (cut ? 1 - smooth(exit) : 1);
  if (alpha <= 0) return;
  const active = crest * 0.64 + breath;
  const h = out ? -hand : hand;
  const base = cy + em * (0.58 + 0.041 * voice[3]);
  c.save();
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < lanes; i++) {
    const k = (i - 2) * 0.5;
    const to = cx + h * w * (0.29 * k - 0.18);
    const fade = alpha * active * (1 - 0.38 * abs(k));
    const ink = i % 2 === 0 ? primary : secondary;
    c.strokeStyle = c.fillStyle = ink;
    c.beginPath();
    let x, y;
    // Leave a stroke of pigment hanging in the wake, then let it fall
    // below the words. There is never a fixed bar under the title.
    const head = unit(p * 1.53 + 0.075 * k);
    for (let j = 0; j <= 42; j++) {
      const u = (head * j) / 42;
      const tip = path(u, i, source, to, base + em * 0.18 * k, t, 0, 0);
      x = tip.x;
      y = tip.y;
      if (j === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.lineWidth = 0.52 + 0.31 * bass + 0.17 * (1 + k);
    c.globalAlpha = unit(fade * 0.32);
    c.stroke();
    const jet = alpha * crest * (0.66 + 0.31 * flash);
    if (jet > 0.012) {
      c.fillStyle = white;
      c.globalAlpha = unit(jet * 0.81);
      glint(c, x, y, 3.4 + 1.84 * flash, 1.8 + 3.45 * air);
    }
    c.fillStyle = ink;
    for (let j = 0; j < 21; j++) {
      const u = head * ((j * 0.6180339 + 0.37 * i + t * (0.114 + 0.035 * k)) % 1);
      const tip = path(u, i, source, to, base + em * 0.18 * k, t, 0.21, j * 0.317);
      const blink = 0.5 + 0.5 * sin(t * 2.3 + j * 11.7 + tip.attr[4]);
      c.globalAlpha = unit(alpha * (0.46 * crest + breath * 2.3) * sin(PI * u) * (0.57 + blink * 0.43));
      const r = 0.59 + 0.37 * blink + 0.25 * tip.attr[2];
      c.fillRect(tip.x - r, tip.y - r, 2 * r, 2 * r);
    }
  }
  c.restore();
}
