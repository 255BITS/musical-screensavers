import { TAU, clamp, mix, smooth } from '../../../random.js';

const { sin, cos, floor, PI } = Math;
const unit = 82;

// Four flights, 6 + 3 + 3 + 6 steps. They end three units further right,
// nearer and higher than they began, which is straight towards the viewer: the
// end hides the gap and seems to be the beginning.
const flights = [
  [1, 0, 6],
  [0, -1, 3],
  [-1, 0, 3],
  [0, 1, 6],
];
const steps = [];
{
  let x = -3.5,
    z = 1.5;
  for (const [dx, dz, n] of flights)
    for (let i = 0; i < n; i++) {
      steps.push([x, steps.length / 6, z]);
      x += dx;
      z += dz;
    }
}
const total = steps.length;
// The far flights first, from the back corner outwards, then the near ones.
const order = [12, 11, 10, 13, 14, 15, 16, 17, 0, 1, 2, 3, 9, 8, 7, 4, 5, 6];

const shade = (color, k) => {
  const n = parseInt(color.slice(1, 7), 16);
  const part = (at) => Math.round(clamp(((n >> at) & 255) * k, 0, 255));
  return `rgb(${part(16)},${part(8)},${part(0)})`;
};
const blend = (one, two, k) => {
  const p = parseInt(one.slice(1), 16),
    q = parseInt(two.slice(1), 16);
  const part = (at) => Math.round(mix((p >> at) & 255, (q >> at) & 255, k));
  return '#' + ((1 << 24) | (part(16) << 16) | (part(8) << 8) | part(0)).toString(16).slice(1);
};

export function stairs({ c, t, a, b, d, m, v, w, h, colors, spot, rect, oval, line, gradient }) {
  const sky = blend('#141a52', colors[1], 0.22),
    dusk = blend('#ee9a86', colors[2], 0.25),
    stone = blend('#f2a274', colors[0], 0.1 + 0.05 * v[2]);
  const sea = 5;
  // The camera drifts and pulls back, so there is some more beyond the frame.
  const [out, down] = [260, 220];
  rect(
    -w - out,
    -h - down,
    2 * (w + out),
    h + sea + down + 3,
    gradient(0, -h, 0, sea, sky, blend(sky, dusk, 0.5), dusk),
  );
  for (let i = 0; i < 70; i++)
    oval(w * a[i][0], -h * 0.68 + 0.3 * h * b[i][1], 1 + m[i % 12], 1 + m[i % 12], '#fff6dcb0');
  const sun = (0.42 + 0.12 * v[3]) * w;
  spot(sun, -190, 420, '#ffe0a080');
  oval(sun, -190, 170, 170, '#ffe7b8');
  rect(-w - out, sea, 2 * (w + out), h + down, gradient(0, sea, 0, h, dusk, blend(sky, dusk, 0.25), sky));
  for (let i = 0; i < 90; i++) {
    const y = sea + (h - sea) * ((i + 0.5) / 90) ** 1.5;
    const wide = (20 + 60 * m[i % 12]) * (1 + (y - sea) / 160);
    const x = (i % 3 ? sun + (90 + 0.5 * (y - sea)) * d[i][0] : w * d[i][1]) + 14 * sin(t + i);
    line(x - wide, y, x + wide, y, i % 3 ? '#ffe7b870' : '#ffffff24', 2.5);
  }

  // Now and then the view turns a little, and the flights come apart.
  const turn = 0.42 * smooth(0.72, 0.89, sin(t * 0.21 - 1.2));
  const angle = PI / 4 + turn;
  const [ax, az] = [cos(angle) * 1.2247 * unit, sin(angle) * 1.2247 * unit];
  const [bx, bz] = [sin(angle) * 0.7071 * unit, cos(angle) * 0.7071 * unit];
  const at = (x, y, z) => [x * ax - z * az, 40 + x * bx + z * bz - y * unit];
  const quad = (color, ...pts) => {
    c.fillStyle = c.strokeStyle = color;
    c.lineWidth = 1;
    c.beginPath();
    for (const p of pts) c.lineTo(...at(...p));
    c.closePath();
    c.fill();
    c.stroke();
  };

  const walkers = Array.from({ length: 4 }, (_, i) => {
    const u = (((t * 0.62 + i * 4.5) % total) + total) % total;
    return { i, step: floor(u), hop: smooth(0.58, 1, u % 1) };
  });
  const near = -1.9;
  const lit = (k) => shade(stone, k),
    dim = (k) => shade(blend(stone, '#5b3a9c', 0.5), k);
  // The near walls again, upside down in the water.
  c.globalAlpha = 0.34;
  for (const n of order.slice(8)) {
    const [x, y, z] = steps[n];
    const deep = 2 * near - y;
    const [r, l, f] = [x + 0.5, x - 0.5, z + 0.5];
    if (n < 7) quad(lit(0.6), [l, near, f], [r, near, f], [r, deep, f], [l, deep, f]);
    if (n > 5) quad(dim(0.5), [r, near, f], [r, near, z - 0.5], [r, deep, z - 0.5], [r, deep, f]);
  }
  c.globalAlpha = 1;
  for (let i = 0; i < 26; i++) {
    const y = 210 + 9 * i;
    const x = 420 * d[i + 90][2] + 12 * sin(1.3 * t + i);
    line(x - 50, y, x + 50, y, '#ffe7c83c', 2.5);
  }

  for (const n of order) {
    const [x, y, z] = steps[n];
    const [x0, x1, z0, z1] = [x - 0.5, x + 0.5, z - 0.5, z + 0.5];
    const front = n < 10;
    const foot = front ? near : y - 2.1;
    const lamp = walkers.reduce((sum, o) => sum + Math.max(0, 1 - Math.abs(o.step + o.hop - n) / 1.6), 0);
    const tone = 1 + 0.05 * a[n][2] + 0.1 * m[n % 12];
    quad(lit(0.86 * tone), [x0, y, z1], [x1, y, z1], [x1, foot, z1], [x0, foot, z1]);
    quad(dim(0.72 * tone), [x1, y, z1], [x1, y, z0], [x1, foot, z0], [x1, foot, z1]);
    // A window in every other wall, and courses of stone.
    for (const side of [0, 1]) {
      const wall = (u, h) => (side ? [x1, h, z1 - u] : [x0 + u, h, z1]);
      for (let k = 1; k < 5; k++) {
        const h = y - 0.42 * k;
        if (h > foot) line(...at(...wall(0, h)), ...at(...wall(1, h)), side ? dim(0.58) : lit(0.72), 1.4);
      }
      if ((n + side) % 2 === 0) {
        const top = y - 0.75;
        const arch = Array.from({ length: 9 }, (_, k) =>
          wall(0.5 - 0.2 * cos((k * PI) / 8), top + 0.22 * sin((k * PI) / 8)),
        );
        quad(
          blend('#7a3c2c', '#ffd27c', 0.45 + 0.5 * m[(n * 5) % 12]),
          wall(0.3, top - 0.45),
          ...arch,
          wall(0.7, top - 0.45),
        );
      }
    }
    quad(shade(blend(stone, '#ffe6c4', 0.55), tone), [x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]);
    // Brass is let into the tread and lights up under a walker.
    const e = 0.34;
    c.strokeStyle = lamp > 0.05 ? blend('#c98d45', '#fff3c4', clamp(lamp, 0, 1)) : '#c98d45';
    c.lineWidth = 2.5 + 2 * lamp;
    c.beginPath();
    for (const [p, q] of [
      [-e, -e],
      [e, -e],
      [e, e],
      [-e, e],
    ])
      c.lineTo(...at(x + p, y, z + q));
    c.closePath();
    c.stroke();

    for (const { i, step, hop } of walkers) {
      // Whoever changes steps belongs to the nearer one.
      const next = (step + 1) % total;
      const owner = hop > 0 && order.indexOf(next) > order.indexOf(step) ? next : step;
      if (owner !== n) continue;
      const p = at(...steps[step]),
        q = at(...steps[next]);
      const px = mix(p[0], q[0], hop),
        py = mix(p[1], q[1], hop) - 26 * sin(PI * hop);
      const robe = colors[i % 3];
      oval(px, py + 2, 19, 9, '#1a103060');
      c.fillStyle = gradient(px - 18, 0, px + 18, 0, robe, shade(robe, 0.45));
      c.beginPath();
      c.moveTo(px - 17, py);
      c.quadraticCurveTo(px - 9, py - 24, px, py - 62);
      c.quadraticCurveTo(px + 9, py - 24, px + 17, py);
      c.quadraticCurveTo(px, py + 9, px - 17, py);
      c.fill();
      oval(px, py - 47, 9, 9, '#ffe9cf');
      spot(px + 22, py - 30, 46 + 20 * m[i * 3], '#ffc766c0');
      oval(px + 22, py - 30, 6, 6, '#fffbe6', 0, 0, TAU);
    }
  }
}
