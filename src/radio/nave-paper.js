import { mix, wrap } from '../random.js';

// The paper version: a nave of pointed arches that comes toward us without an end,
// lit by candles, tall windows on both sides whose light falls across it, and far off
// a wheel of glass that turns.
const glass = [
  ['#c2202f', '#2f4fd0', '#e8a23a', '#6d2f9c'],
  ['#2456c8', '#1f8f8a', '#d9572b', '#8f1f3c'],
  ['#8a2be0', '#d02a4e', '#2e6be6', '#f0b24a'],
];

export function nave({ stroke: touch, w, h, c, clock, a, b, rect, spot, design, mass }) {
  const inks = glass[Math.floor(Math.max(0, Math.min(0.999, 0.5 + 0.5 * design[9])) * 3)];
  const size = Math.min(w, 1.5 * h),
    ember = 0.5 + 0.5 * mass[0];
  rect(-2 * w, -2 * h, 4 * w, 4 * h, '#05050b');
  const mid = -0.08 * h;
  spot(0, mid, 0.62 * size, inks[1] + '44');
  // One bay after another, the far ones first.
  const arch = (r) => {
    const wide = 0.62 * r,
      foot = mid + 0.62 * r,
      spring = mid - 0.18 * r;
    c.beginPath();
    c.moveTo(-wide, foot);
    c.lineTo(-wide, spring);
    c.quadraticCurveTo(-0.92 * wide, spring - 0.52 * r, 0, spring - 0.86 * r);
    c.quadraticCurveTo(0.92 * wide, spring - 0.52 * r, wide, spring);
    c.lineTo(wide, foot);
    return foot;
  };
  // The wheel of glass.
  const R = 0.17 * size * (1 + 0.05 * mass[0]);
  spot(0, mid, 2.2 * R, inks[0] + '66');
  for (let ring = 0; ring < 3; ring++) {
    const n = [8, 12, 24][ring],
      r0 = R * [0.12, 0.42, 0.76][ring],
      r1 = R * [0.38, 0.72, 0.97][ring],
      turn = (ring % 2 ? -1 : 1) * 0.1 * clock;
    for (let i = 0; i < n; i++) {
      const at = turn + (i * 2 * Math.PI) / n,
        half = (0.8 * Math.PI) / n;
      c.beginPath();
      c.moveTo(r0 * Math.cos(at), mid + r0 * Math.sin(at));
      c.quadraticCurveTo(
        r1 * Math.cos(at - half),
        mid + r1 * Math.sin(at - half),
        r1 * Math.cos(at),
        mid + r1 * Math.sin(at),
      );
      c.quadraticCurveTo(
        r1 * Math.cos(at + half),
        mid + r1 * Math.sin(at + half),
        r0 * Math.cos(at),
        mid + r0 * Math.sin(at),
      );
      c.globalAlpha = 0.72 + 0.28 * touch.part((ring + 1) % 3, i / n, 0.3);
      c.fillStyle = inks[(i + ring) % (ring === 1 ? 3 : 4)];
      c.fill();
    }
  }
  c.globalAlpha = 1;
  c.lineCap = 'butt';
  spot(0, mid, 0.3 * R, '#ffe6b8');
  const rows = 8,
    move = wrap(0.12 * clock, 1),
    gone = Math.floor(0.12 * clock);
  for (let i = rows - 1; i >= 0; i--) {
    const d = (i + 1 - move) / rows,
      r = (0.25 * size) / Math.max(0.02, d) ** 1.1,
      near = Math.min(1, (1 - d) * 1.5),
      dim = Math.min(1, 9 * d);
    // A window in each side wall, and the light of the left one across the nave.
    for (const side of [-1, 1]) {
      const x = side * 0.8 * r,
        half = 0.085 * r,
        top = mid - 0.12 * r,
        sill = mid + 0.4 * r,
        ink = inks[(i + gone + (side > 0 ? 2 : 0)) % 4];
      c.globalAlpha = dim * (side < 0 ? 0.85 : 0.5);
      for (const [k, color] of [ink, inks[(i + gone + 1) % 4], ink].entries()) {
        c.beginPath();
        if (k) c.rect(x - half, sill - (0.17 * k + 0.012) * r, 2 * half, 0.15 * r);
        else {
          c.moveTo(x - half, sill - 0.36 * r);
          c.lineTo(x - half, top);
          c.quadraticCurveTo(x - half, top - 0.1 * r, x, top - 0.18 * r);
          c.quadraticCurveTo(x + half, top - 0.1 * r, x + half, top);
          c.lineTo(x + half, sill - 0.36 * r);
        }
        c.fillStyle = color;
        c.fill();
      }
      if (side > 0) continue;
      const fall = (0.42 + 0.08 * Math.sin(0.2 * clock)) * r;
      c.globalAlpha = dim * near * (0.1 + 0.08 * mass[0]);
      c.beginPath();
      c.moveTo(x + half, top - 0.1 * r);
      c.lineTo(x + 1.25 * r, top + fall + 0.2 * r);
      c.lineTo(x + 0.75 * r, mid + 0.62 * r);
      c.lineTo(x + half, sill);
      c.fillStyle = ink;
      c.fill();
    }
    const foot = arch(r);
    c.globalAlpha = dim;
    c.lineWidth = 0.17 * r;
    c.strokeStyle = `rgb(${mix(16, 30, near)},${mix(15, 25, near)},${mix(30, 33, near)})`;
    c.stroke();
    c.lineWidth = 0.018 * r;
    c.strokeStyle = `rgba(255,${mix(120, 158, near)},90,${0.16 + 0.3 * near})`;
    c.stroke();
    // Fire below the cracks, and candles at the foot of each pier.
    rect(-0.5 * r, foot - 0.012 * r, r, 0.012 * r, `rgba(255,60,20,${0.22 * ember})`);
    for (const side of [-1, 1])
      for (let k = 0; k < 4; k++) {
        const x = side * r * (0.47 - 0.05 * k),
          tall = r * (0.04 + 0.03 * Math.abs(b[k][1])),
          flick = 1 + 0.14 * Math.sin(7 * clock + 9 * k + 3 * i);
        rect(x - 0.007 * r, foot - tall, 0.014 * r, tall, '#b89a70');
        spot(x, foot - tall - 0.014 * r, 0.075 * r * flick, '#ff983f88');
        spot(x, foot - tall - 0.014 * r, 0.018 * r, '#fff0c0');
      }
    c.globalAlpha = 1;
  }
  // Embers on the draft.
  for (let i = 0; i < 46; i++) {
    const up = wrap(0.5 * a[i][0] + 0.04 * clock * (1 + Math.abs(a[i][2])), 1),
      x = size * (0.75 * a[i][1] + 0.05 * Math.sin(clock + i));
    c.globalAlpha = 0.7 * Math.sin(Math.PI * up) * ember;
    rect(x, 0.6 * h - 1.2 * h * up, 2.4, 2.4, i % 3 ? '#ff6a2c' : '#ffc070');
  }
  c.globalAlpha = 1;
}
