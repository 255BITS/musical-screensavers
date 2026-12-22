import { TAU, mix, smooth } from '../random.js';
import { shoaling } from './encounters.js';

const { sin, cos, abs, sqrt, floor, PI } = Math;
const colors = ['#e5401f', '#ffb02e', '#a8d4ff'];
const frac = (x) => x - floor(x);
// Back and belly along the great fish and the shark, from the nose.
const goldfish = [
  [1, 0, 0],
  [0.9, 0.16, -0.15],
  [0.7, 0.31, -0.27],
  [0.4, 0.42, -0.38],
  [0.05, 0.41, -0.4],
  [-0.3, 0.29, -0.3],
  [-0.6, 0.15, -0.16],
  [-0.85, 0.1, -0.1],
];
const shark = [
  [1.2, 0, 0],
  [1, 0.13, -0.12],
  [0.66, 0.225, -0.245],
  [0.36, 0.285, -0.285],
  [0, 0.28, -0.265],
  [-0.45, 0.19, -0.18],
  [-0.88, 0.09, -0.085],
  [-1.18, 0.05, -0.045],
];
const goldFins = [
  [
    [-0.76, 0.09],
    [-1.3, 0.56],
    [-0.98, 0],
    [-1.24, -0.5],
    [-0.76, -0.09],
  ],
  [
    [0.46, 0.38],
    [0.12, 0.74],
    [-0.78, 0.44],
    [-0.5, 0.2],
  ],
  [
    [-0.1, -0.34],
    [-0.36, -0.64],
    [-0.8, -0.36],
    [-0.52, -0.17],
  ],
];
const sharkFins = [
  [
    [0.24, 0.27],
    [-0.24, 0.68],
    [-0.3, 0.65],
    [-0.18, 0.23],
  ],
  [
    [-1, 0.06],
    [-1.64, 0.64],
    [-1.2, 0],
    [-1.44, -0.42],
    [-1.04, -0.05],
  ],
  [
    [0.54, -0.2],
    [0, -0.52],
    [0.2, -0.24],
  ],
];
const heights = (rows, x) => {
  for (let i = 1; i < rows.length; i++)
    if (x >= rows[i][0]) {
      const k = (x - rows[i][0]) / (rows[i - 1][0] - rows[i][0]);
      return [mix(rows[i][1], rows[i - 1][1], sqrt(k)), mix(rows[i][2], rows[i - 1][2], sqrt(k))];
    }
  return [0, 0];
};

// The shoal on paper: golden fish close up into a great one, the shark runs and
// turns out to be silver fish, and the two shoals turn in one wheel.
export function shoal(s) {
  const { t, c, w, h, clock, rect, gradient, spot, a, b, d, punch, oval } = s;
  rect(-2 * w, -2 * h, 4 * w, 4 * h, gradient(0, -h, 0, h, '#0a7d964a', '#09334c83', '#0109169a'));
  spot(0.1 * w, -h, 1.28 * h, '#06bdbb64');
  const { hand } = shoaling(s.design);
  const time = clock % 44;
  const gold = smooth(4, 7, time) * (1 - smooth(21, 23, time)),
    silver = 1 - smooth(17.5, 19.5, time) + smooth(41, 43.5, time),
    wheel = smooth(24, 27.5, time) * (1 - smooth(39, 42, time));
  const chase = smooth(10, 12, time),
    near = smooth(11, 17.5, time);
  const giant = { x: mix(-330, -190, near), y: 20 * sin(1.4 * t), size: 235, dir: 1 };
  const other = {
    x: mix(1000, 300, smooth(2, 6, time)) + 80 * chase,
    y: 18 * sin(1.4 * t + 1),
    size: 200,
    dir: chase > 0.5 ? 1 : -1,
  };
  const turning = 0.35 * clock;
  c.save();
  c.scale(hand, 1);
  const fish = (x, y, angle, size, color, flick = 0) => {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(size, size);
    c.beginPath();
    c.moveTo(0.9, 0);
    c.quadraticCurveTo(0.2, -0.66, -0.6, -0.05);
    c.lineTo(-1.1, -0.38 + flick);
    c.lineTo(-0.95, flick);
    c.lineTo(-1.1, 0.38 + flick);
    c.lineTo(-0.6, 0.05);
    c.quadraticCurveTo(0.2, 0.62, 0.9, 0);
    c.fillStyle = color;
    c.fill();
    if (size > 13) oval(0.5, -0.08, 0.07, 0.07, '#0b1626');
    c.restore();
  };
  // Outlines under the fish, so that nothing shows through.
  const beast = (rows, fins, at, body, fin, alpha) => {
    if (alpha < 0.02) return;
    c.save();
    c.globalAlpha = alpha;
    c.translate(at.x, at.y);
    c.scale(at.size * at.dir, -at.size);
    for (const points of fins) {
      c.beginPath();
      points.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x, y + (x < -0.8 ? 0.05 * sin(5 * t) : 0)));
      c.closePath();
      c.fillStyle = fin;
      c.fill();
    }
    c.beginPath();
    for (let i = 0; i <= 40; i++) {
      const x = mix(rows[0][0], rows[7][0], i / 40);
      c.lineTo(x, heights(rows, x)[0]);
    }
    for (let i = 40; i >= 0; i--) {
      const x = mix(rows[0][0], rows[7][0], i / 40);
      c.lineTo(x, heights(rows, x)[1]);
    }
    c.closePath();
    c.fillStyle = body;
    c.fill();
    c.restore();
  };
  beast(shark, sharkFins, other, '#31485c', '#22364a', smooth(0.6, 1, silver));
  beast(goldfish, goldFins, giant, '#9c3f14', colors[0], smooth(0.75, 1, gold));
  if (silver > 0.9) {
    const { x, y, size, dir } = other;
    const at = (u, v) => [x + dir * size * u, y - size * v];
    c.beginPath();
    c.moveTo(...at(1.12, -0.03));
    c.lineTo(...at(0.74, -0.12));
    c.lineTo(...at(1.02, -0.13 - 0.1 * (0.5 + 0.5 * sin(4 * t))));
    c.fillStyle = '#5a1216';
    c.fill();
    for (let i = 0; i < 7; i++) {
      c.beginPath();
      c.moveTo(...at(0.8 + 0.045 * i, -0.115 + 0.012 * i));
      c.lineTo(...at(0.82 + 0.045 * i, -0.17 + 0.012 * i));
      c.lineTo(...at(0.84 + 0.045 * i, -0.105 + 0.012 * i));
      c.fillStyle = '#f4f0e0';
      c.fill();
    }
    oval(...at(0.95, 0.055), 8, 8, '#05070b');
  }
  for (let i = 0; i < 900; i++) {
    const j = i & 511,
      golden = i % 5 < 3,
      lot = frac(i * 0.7548),
      luck = frac(i * 0.4391);
    const angle = TAU * frac(i * 0.618034) + 0.34 * t + 0.43 * d[j][0];
    const reach = 400 + 110 * a[j][1] + 60 * b[j][2];
    let x = reach * cos(angle),
      y = 150 * sin(2 * angle + 0.34 * t) + 130 * b[j][0],
      way = Math.atan2(300 * cos(2 * angle + 0.34 * t), -reach * sin(angle));
    if (!golden) [x, y, way] = [-0.8 * x + 0.5 * y, 0.6 * x + 0.4 * y, way + 2];
    let size = 11 + 4 * sin(angle);
    let color = golden ? colors[luck > 0.6 ? 0 : 1] : luck > 0.5 ? colors[2] : '#6f8fb4';
    const at = golden ? giant : other,
      join = golden ? smooth(0.4 * lot, 0.4 * lot + 0.6, gold) : silver;
    if (join > 0) {
      const rows = golden ? goldfish : shark;
      const u = mix(rows[0][0] - 0.04, rows[7][0] + 0.04, frac(i * 0.618034)),
        [up, low] = heights(rows, u),
        v = mix(low, up, 0.04 + 0.92 * frac(i * 0.4142));
      x = mix(x, at.x + at.dir * at.size * u, join);
      y = mix(y, at.y - at.size * v, join);
      way = join > 0.5 ? (at.dir > 0 ? 0 : PI) : way;
      size = mix(size, golden ? 17 : 13, join);
      if (golden && join > 0.6) color = v > 0.16 ? colors[0] : v < -0.2 ? '#ffe2ae' : colors[1];
      if (!golden && join > 0.6) color = v < -0.05 ? '#c3ced2' : '#3d566c';
    }
    if (wheel > 0) {
      const r = sqrt(lot),
        q = TAU * frac(i * 0.5698);
      let u = r * cos(q),
        v = r * sin(q);
      const mine = (u > 0 && Math.hypot(u, v + 0.5) > 0.5) || Math.hypot(u, v - 0.5) < 0.5;
      if (mine !== golden) [u, v] = [-u, -v];
      // The heart of each is of the other kind.
      if (Math.hypot(u, abs(v) - 0.5) < 0.15) color = v > 0 ? colors[2] : colors[1];
      const px = 330 * (u * cos(turning) - v * sin(turning)),
        py = 330 * (u * sin(turning) + v * cos(turning));
      x = mix(x, px, wheel);
      y = mix(y, py, wheel);
      if (wheel > 0.5) way = Math.atan2(px, -py);
      size = mix(size, 17, wheel);
    }
    if (silver > 0.9 && !golden && wheel <= 0) continue;
    fish(x, y, way, size * (1 + 0.1 * punch[0]), color, 0.2 * sin(10 * t + i));
  }
  if (gold > 0.8) {
    const x = giant.x + 0.7 * giant.size,
      y = giant.y - 0.11 * giant.size;
    oval(x, y, 30, 30, '#5c1a10');
    oval(x, y, 25, 25, '#fff3d6');
    fish(x, y, 0, 17, '#1f5fd8');
  }
  c.restore();
}
