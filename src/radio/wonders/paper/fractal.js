const { sin, cos, exp, floor, PI } = Math;

// Down an endless nave: rings of black arches with panes of wing between them. No ring
// has as many arches as the next.
const inks = [
  ['#0d6f73', '#2fd0a8', '#123a8c', '#e0902c'],
  ['#5a1577', '#d13a6a', '#1c3fa8', '#f0b545'],
  ['#0a5a3c', '#8ad03c', '#7a1f1a', '#3aa6d8'],
];
export function fractal({ c, w, h, t, clock, a, design, gradient, rect, spot, punch }) {
  rect(-1.4 * w, -1.4 * h, 2.8 * w, 2.8 * h, '#040308');
  const far = Math.hypot(w, h),
    go = 0.13 * clock,
    x = 0.12 * w * sin(0.11 * clock),
    y = 0.1 * h * sin(0.14 * clock + 1);
  spot(x, y, 0.5 * h, '#2fd0a840');
  for (let k = 7; k >= 0; k--) {
    const depth = k - (go - floor(go)),
      number = floor(go) + k,
      order = 5 + ((number * 3) % 5),
      set = inks[floor(number / 7) % 3],
      r = 1.9 * far * exp(-0.5 * depth),
      show = Math.min(1, 7 - depth);
    if (show <= 0 || r > 1.05 * far) continue;
    const near = exp(-0.5 * depth),
      mx = x * (1 - near),
      my = y * (1 - near),
      turn = 0.03 * clock * (number % 2 ? 1 : -1) + design[number % 12];
    const at = (q, u) => [mx + q * r * cos(u), my + q * r * sin(u)];
    for (let i = 0; i < order; i++) {
      const u = turn + (2 * PI * i) / order,
        half = (PI / order) * 0.94;
      c.beginPath();
      c.moveTo(...at(0.6, u - half));
      c.quadraticCurveTo(...at(1, u - half), ...at(1.04 + 0.03 * punch[0], u));
      c.quadraticCurveTo(...at(1, u + half), ...at(0.6, u + half));
      c.quadraticCurveTo(...at(0.78, u), ...at(0.6, u - half));
      c.globalAlpha = show * (0.45 + 0.35 * sin(0.3 * clock + 2 * i + number) ** 2);
      c.fillStyle = gradient(
        ...at(0.6, u),
        ...at(1.04, u),
        '#07050c',
        set[(i + number) % 2],
        set[2 + (i % 2)],
      );
      c.fill();
      c.globalAlpha = show;
      c.strokeStyle = '#040308';
      c.lineWidth = 2 + 0.02 * r;
      c.stroke();
      if (k > 5) continue;
      // Veins.
      c.lineWidth = 1 + 0.005 * r;
      c.beginPath();
      for (let j = -2; j <= 2; j++) {
        const v = u + 0.3 * half * j + 0.02 * a[(i + 5 * j + 20) % 12][0];
        c.moveTo(...at(0.68, u + 0.12 * half * j));
        c.quadraticCurveTo(...at(0.82, v), ...at(0.98, v + 0.08 * half * j));
      }
      c.stroke();
    }
  }
  c.globalAlpha = 1;
  spot(x, y, 0.12 * h * (1 + 0.05 * sin(t)), '#ffe9c890');
}
