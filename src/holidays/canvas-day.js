import { TAU, clamp, smooth } from '../random.js';
import { yearStamp } from '../greetings.js';

const { sin, cos } = Math;

function oval(ctx, fill, x, y, rx, ry = rx, angle = 0) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, angle, 0, TAU);
  ctx.fill();
}

// Articulate the two hands in the learned dial around the common hub.
// A point keeps its small learned offset from the hand as it moves.
export function dialMotion(points) {
  const hour = Math.atan2(0.34, 0.36);
  const groups = new Uint8Array(points.length / 2);
  for (let i = 0; i < groups.length; i++) {
    const x = points[i * 2],
      y = points[i * 2 + 1],
      r = Math.hypot(x, y);
    if (r < 0.134 || r > 0.708 || y <= 0) continue;
    if (r < 0.553 && Math.abs(Math.atan2(-x, y) - hour) < 0.316) groups[i] = 1;
    else if (Math.abs(x) < 0.066) groups[i] = 2;
  }
  const pose = points.slice();
  return ([h, m]) => {
    const c = [1, cos(h + hour), cos(m)],
      s = [0, sin(h + hour), sin(m)];
    for (let i = 0; i < groups.length; i++) {
      const arm = groups[i];
      if (!arm) continue;
      const x = points[i * 2],
        y = points[i * 2 + 1];
      pose[i * 2] = x * c[arm] + y * s[arm];
      pose[i * 2 + 1] = y * c[arm] - x * s[arm];
    }
    return pose;
  };
}

function carol(ctx, t, fields, pose, lift, colors) {
  const height = (x) =>
    153 + 61 * sin(x * 0.007 - 0.819 * t) + 32 * sin(x * 0.003 + t * 0.672) + 24 * pose[9];
  ctx.lineWidth = 1.65;
  ctx.strokeStyle = colors[4];
  ctx.globalAlpha = 0.263;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    for (let x = -452; x <= 452; x += 8) ctx.lineTo(x, height(x) + i * 17);
    ctx.stroke();
  }
  for (let j = 0; j < 16; j++) {
    const a = fields[1][j],
      b = fields[2][j];
    const x = (((j / 16 + 0.25 + 0.069 * t) % 1) - 0.5) * 901 + 13 * a[0];
    const y = height(x) + 34 + Math.round(a[1] * 6) * 8.5 - lift * (21 + 13 * b[4]);
    ctx.globalAlpha = 0.87 * (1 - smooth(326, 432, Math.abs(x)));
    const paint = colors[a[5] > 0.21 ? 5 : 4];
    oval(ctx, paint, x, y, 12, 9, -0.48);
    ctx.fillRect(x + 9, y - 44, 3, 44);
    if (b[3] > 0) oval(ctx, paint, x + 18, y - 38, 5, 12, -0.832);
  }
}

function chimes(ctx, t, fields, pose, lift, colors, year, second) {
  ctx.save();
  ctx.rotate(second);
  ctx.globalAlpha = 0.64;
  ctx.fillStyle = colors[3];
  ctx.fillRect(-1.4, -244, 2.8, 275);
  oval(ctx, colors[3], 0, -242, 5);
  ctx.restore();
  if (!year) return;
  ctx.globalAlpha = 0.92;
  ctx.drawImage(year, -102, 72, 204, 70);
  for (let i = 0; i < 120; i++) {
    const a = fields[1][i];
    const angle = (i * TAU) / 120;
    const u = 0.5 + 0.5 * cos(angle * 12 + t * 2.63 + 2 * a[1]);
    const r = 311 + u * (13 + 29 * lift) + 15 * a[3] + 12 * pose[8];
    ctx.globalAlpha = clamp(0.32 + 0.404 * u + 0.119 * a[4]);
    oval(ctx, colors[(i % 3) + 3], r * sin(angle), r * cos(angle), i % 5 ? 2.34 : 5.44);
  }
}

function sleepy(ctx, t, fields, pose, lift) {
  const v = fields[0][31],
    a = t * (0.589 + 0.16 * v[2]);
  const rise = smooth(-0.823, -0.319, sin(a + 1.124)) + 0.092 * lift;
  const burrow = 327;
  const shadow = 127 + 81 * pose[9];
  const x = 23 * pose[4] + 13 * sin(0.713 * t);
  ctx.globalCompositeOperation = 'source-over';
  oval(ctx, '#1a16336e', shadow, burrow + 21, 99 + 71 * rise, 11 + 8 * rise, 0.029);
  oval(ctx, '#e6d7dc', 0, burrow, 174, 30);
  oval(ctx, '#422238', 0, burrow, 144, 22);
  ctx.save();
  ctx.beginPath();
  ctx.rect(-170, -80, 340, burrow + 90);
  ctx.clip();
  ctx.translate(x, burrow + 159 - 269 * rise);
  ctx.rotate(0.116 * pose[7] + 0.076 * sin(0.935 * t));
  for (const s of [-1, 1]) {
    oval(ctx, '#6b2d29', s * 78, -77, 26, 30);
    oval(ctx, '#e67a5e', s * 78, -77, 14, 17);
  }
  oval(ctx, '#93442a', 0, 98, 92, 126);
  oval(ctx, '#e59149', 0, 98, 64, 110);
  oval(ctx, '#bb582a', 0, -11, 108, 96);
  const blink = 1 - smooth(0.991, 1, sin(2.058 * t + v[5]));
  for (const s of [-1, 1]) {
    const k = 39 * s + 16 * pose[9];
    oval(ctx, '#311325', k, -29, 12, 1 + 15 * blink);
    oval(ctx, '#fff2d9', k + 4, -31, 3.7, 4 * blink);
    ctx.fillStyle = '#fff5da';
    ctx.fillRect(2 * s + (s < 0 ? -13 : 0), 26, 13, 19);
    oval(ctx, '#f7c56b', s * 22, 15, 34, 22);
  }
  oval(ctx, '#421326', 0, 0, 20, 12 + 3 * lift);
  oval(ctx, '#182144', 0, -89, 111, 17);
  ctx.fillStyle = '#152041';
  ctx.fillRect(-67, -160, 134, 68);
  ctx.fillStyle = '#d55939';
  ctx.fillRect(-67, -117, 134, 17);
  ctx.restore();
  for (const s of [-1, 1]) oval(ctx, '#db8348', s * 79, burrow + 8, 23, 13 + 7 * rise);
}

function spring(ctx, t, fields, pose, lift, colors, seal) {
  for (let i = 0; i < 7; i++) {
    const a = fields[2][i],
      q = t * (0.587 + a[0] * 0.27) + i * 2.48;
    const r = 247 + 131 * a[3] + 31 * pose[8];
    const x = cos(q) * r,
      y = sin(q) * 237 + 106 * a[6];
    const s = 0.091 + 0.038 * a[1] + 0.043 * lift;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(0.4 * sin(q) + a[5] * 0.41);
    ctx.scale(s * (0.76 + 0.231 * sin(t * 4.27 + q)), s);
    ctx.globalAlpha = 0.812;
    ctx.drawImage(seal, -383, -383);
    ctx.restore();
  }
}

// Draw in local coordinates of the particle figure. Keep day-only
// decorations separate from the quiet anticipation in the preceding days.
export function celebration(entry, colors, fields) {
  const day = entry.phase === 'day';
  const year = day && entry.name === 'midnight' ? yearStamp(entry.year) : null;
  return (ctx, seal, movement, hands) => {
    const { pose, lift, tempo: t } = movement;
    ctx.save();
    if (day && entry.name === 'courtship') {
      const part = smooth(-0.61, 0.519, cos(t * 0.759 + pose[8]));
      const size = 1 - 0.414 * part + 0.042 * lift;
      for (const s of [-1, 1]) {
        ctx.globalAlpha = 1 - 0.5 * (1 - part);
        const w = 766 * size;
        ctx.drawImage(seal, s * 136 * part - w / 2, s * 44 * part - w / 2, w, w);
      }
    } else ctx.drawImage(seal, -383, -383);
    if (hands) chimes(ctx, t, fields, pose, lift, colors, year, hands[2]);
    if (day && entry.name === 'musicbox') carol(ctx, t, fields, pose, lift, colors);
    if (day && entry.name === 'woodchuck') sleepy(ctx, t, fields, pose, lift);
    if (day && entry.name === 'equinox') spring(ctx, t, fields, pose, lift, colors, seal);
    ctx.restore();
  };
}
