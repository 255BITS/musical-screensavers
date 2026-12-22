import { TAU, mix, smooth } from '../random.js';
import { shoaling } from './encounters.js';

const { sin, cos, sqrt, floor, max, min, PI } = Math;
const colors = ['#e5401f', '#ffb02e', '#a8d4ff'];
const frac = (x) => x - floor(x);
// Back and belly along the shark and the whale, from the nose.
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
const whale = [
  [1.1, 0, 0],
  [0.94, 0.05, -0.12],
  [0.7, 0.1, -0.21],
  [0.4, 0.15, -0.25],
  [0, 0.16, -0.21],
  [-0.4, 0.12, -0.12],
  [-0.75, 0.06, -0.05],
  [-1.0, 0.03, -0.03],
];
const sharkFins = [
  [
    [0.3, 0.25],
    [-0.24, 0.74],
    [-0.32, 0.7],
    [-0.2, 0.2],
  ],
  [
    [-0.95, 0.07],
    [-1.6, 0.6],
    [-1.24, 0],
    [-1.46, -0.42],
    [-1, -0.05],
  ],
  [
    [0.54, -0.2],
    [0, -0.52],
    [0.2, -0.24],
  ],
];
const whaleFins = [
  [
    [-0.9, 0.03],
    [-1.36, 0.2],
    [-1.2, 0.02],
    [-1.36, -0.12],
    [-0.9, -0.03],
  ],
  [
    [0.42, -0.16],
    [0, -0.52],
    [0.22, -0.16],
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

// On paper: a man in a boat, small fish under it that make him see the fin of a
// shark, and then carry him on their back as a whale.
export function shoal(s) {
  const { t, c, w, h, clock, rect, gradient, spot, a, b, d, punch, oval } = s;
  const { hand } = shoaling(s.design);
  const time = clock % 36;
  const sharkly = smooth(5, 8, time) * (1 - smooth(16, 18.5, time)),
    whaling = smooth(20, 23, time) * (1 - smooth(32, 34.5, time)),
    scare = smooth(8, 8.6, time) * (1 - smooth(16, 17, time)),
    lift = smooth(23, 25.5, time) * (1 - smooth(30, 32.5, time));
  const level = (x) => -130 + 6 * sin(0.011 * x - 1.1 * t) + 3 * sin(0.03 * x + 1.7 * t);
  rect(-2 * w, -2 * h, 4 * w, 4 * h, gradient(0, -h, 0, -130, '#4a2a5c', '#d8705f', '#ffc678'));
  oval(-250 * hand, -245, 34, 34, '#fff0c4');
  c.beginPath();
  c.moveTo(-2 * w, 2 * h);
  for (let x = -2 * w; x <= 2 * w; x += 24) c.lineTo(x, level(x));
  c.lineTo(2 * w, 2 * h);
  c.closePath();
  c.fillStyle = gradient(0, -130, 0, h, '#1c9aa6', '#0d5c80', '#06203f');
  c.fill();
  spot(-0.2 * w * hand, -110, 0.7 * h, '#a8f0d04a');
  for (let i = 0; i < 26; i++) {
    const x = (frac(i * 0.618) - 0.5) * 2.3 * w,
      tall = 60 + 120 * frac(i * 0.37);
    c.beginPath();
    c.moveTo(x, 1.1 * h);
    c.quadraticCurveTo(x + 20, h - tall / 2, x + 18 * sin(0.7 * t + i), h - tall);
    c.lineWidth = 9;
    c.strokeStyle = i % 4 ? '#0d5a55' : '#7c3563';
    c.stroke();
  }
  c.save();
  c.scale(hand, 1);
  const swim = smooth(9, 15.5, time);
  const fin = {
    x: mix(-330, 300, swim),
    y: mix(120, -78, smooth(6.6, 8.2, time)) + 66 * sin(PI * swim),
    size: 205,
  };
  const back = { x: -20, y: mix(200, -150, lift) + 5 * sin(1.3 * t), size: 380 };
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
  const beast = (rows, fins, at, body, side, alpha) => {
    if (alpha < 0.02) return;
    c.save();
    c.globalAlpha = alpha;
    c.translate(at.x, at.y);
    c.scale(at.size, -at.size);
    for (const points of fins) {
      c.beginPath();
      points.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x, y + (x < -0.8 ? 0.05 * sin(5 * t) : 0)));
      c.closePath();
      c.fillStyle = side;
      c.fill();
    }
    c.beginPath();
    for (const edge of [0, 1])
      for (let i = 0; i <= 40; i++) {
        const x = mix(rows[0][0], rows[7][0], edge ? 1 - i / 40 : i / 40);
        c.lineTo(x, heights(rows, x)[edge]);
      }
    c.closePath();
    c.fillStyle = body;
    c.fill();
    c.restore();
  };
  beast(shark, sharkFins, fin, '#9c3f14', colors[0], smooth(0.75, 1, sharkly));
  beast(whale, whaleFins, back, '#8d5a3a', colors[0], smooth(0.75, 1, whaling));
  for (let i = 0; i < 900; i++) {
    const j = i & 511,
      golden = i % 5 < 3,
      lot = frac(i * 0.7548),
      luck = frac(i * 0.4391);
    const angle = TAU * frac(i * 0.618034) + 0.34 * t + 0.43 * d[j][0];
    const reach = 380 + 110 * a[j][1] + 60 * b[j][2];
    let x = reach * cos(angle),
      y = 105 + 85 * sin(2 * angle + 0.34 * t) + 80 * b[j][0],
      way = Math.atan2(170 * cos(2 * angle + 0.34 * t), -reach * sin(angle));
    if (!golden) [x, y, way] = [-0.9 * x, y + 30, PI - way];
    y = max(y, -85);
    let size = 11 + 4 * sin(angle),
      color = golden ? colors[luck > 0.6 ? 0 : 1] : luck > 0.5 ? colors[2] : '#6f8fb4';
    for (const [rows, at, much] of [
      [shark, fin, golden ? sharkly : 0],
      [whale, back, whaling],
    ]) {
      const join = smooth(0.4 * lot, 0.4 * lot + 0.6, much);
      if (join <= 0) continue;
      const u = mix(rows[0][0] - 0.04, rows[7][0] + 0.04, frac(i * 0.618034)),
        [up, low] = heights(rows, u),
        half = rows === whale ? (golden ? 0.5 : 0) + 0.48 * frac(i * 0.4142) : 0.04 + 0.92 * frac(i * 0.4142);
      x = mix(x, at.x + at.size * u, join);
      y = mix(y, at.y - at.size * mix(low, up, half), join);
      way = join > 0.5 ? 0 : way;
      size = mix(size, 17, join);
      if (rows === shark && join > 0.6) color = half > 0.62 ? colors[0] : half < 0.25 ? '#ffe2ae' : colors[1];
    }
    fish(x, y, way, size * (1 + 0.1 * punch[0]), color, 0.2 * sin(10 * t + i));
  }
  // The odd one is the eye of both.
  if (sharkly > 0.8) {
    const x = fin.x + 0.93 * fin.size,
      y = fin.y - 0.06 * fin.size;
    oval(x, y, 20, 20, '#5c1a10');
    oval(x, y, 17, 17, '#fff3d6');
    fish(x, y, 0, 12, '#1f5fd8');
  } else if (whaling > 0.8) fish(back.x + 0.6 * back.size, back.y - 0.02 * back.size, 0, 20, '#1f5fd8');
  else {
    const bite = smooth(1, 2.6, time) * (1 - smooth(5, 6, time));
    fish(
      mix(120 * cos(0.5 * t), 268, bite),
      mix(90 + 40 * sin(0.8 * t), 32, bite),
      -0.7 * bite,
      25,
      '#1f5fd8',
    );
  }
  // The boat and the man.
  c.save();
  c.translate(0, mix(level(0), min(level(0), back.y - 0.16 * back.size - 28), whaling));
  c.rotate(0.03 * sin(1.2 * t));
  c.beginPath();
  c.moveTo(108, -62);
  c.quadraticCurveTo(200, -172 + 20 * scare, 262, -118);
  c.lineWidth = 4;
  c.strokeStyle = '#6b3d1b';
  c.stroke();
  c.beginPath();
  c.moveTo(262, -118);
  c.lineTo(268, mix(-20, 128, (1 - scare) * (1 - whaling)));
  c.lineWidth = 1.6;
  c.strokeStyle = '#f2f6f4';
  c.stroke();
  const planks = (top, low, color) => {
    c.beginPath();
    c.moveTo(-122, -26 + top);
    c.quadraticCurveTo(30, -10 + top, 142, -46 + top * 1.2);
    c.quadraticCurveTo(120, 20, 70, low);
    c.lineTo(-92, low);
    c.quadraticCurveTo(-118, 10, -122, -26 + top);
    c.fillStyle = color;
    c.fill();
  };
  const leap = 16 * scare,
    eye = 1 + 0.4 * scare;
  c.beginPath();
  c.moveTo(-62, -14);
  c.quadraticCurveTo(-60, -66 - leap, -30, -74 - leap);
  c.quadraticCurveTo(0, -68 - leap, 10, -14);
  c.fillStyle = '#f7b41c';
  c.fill();
  c.beginPath();
  c.moveTo(-30, -58 - leap);
  c.quadraticCurveTo(0, -36, 22, -44 - leap);
  c.lineWidth = 13;
  c.strokeStyle = '#e39f12';
  c.stroke();
  c.beginPath();
  c.moveTo(18, -44 - leap);
  c.lineTo(110, -63);
  c.lineWidth = 5;
  c.strokeStyle = '#6b3d1b';
  c.stroke();
  oval(-22, -86 - leap, 19, 19, '#e59a72');
  oval(-20, -76 - leap, 19, 15, '#f3efe4');
  oval(-2, -87 - leap, 6, 5, '#d9694e');
  for (const x of [-16, -6]) {
    oval(x, -94 - leap, 5 * eye, 6 * eye, '#ffffff');
    oval(x + 2, -94 - leap, 2, 3, '#0b0f16');
  }
  oval(-24, -104 - leap - 26 * scare, 34, 5, '#e39f12');
  c.beginPath();
  c.arc(-24, -105 - leap - 26 * scare, 21, PI, 0);
  c.fillStyle = '#f7b41c';
  c.fill();
  planks(0, 30, '#a3271c');
  planks(0, 8, '#ece7d8');
  planks(0, -8, '#235f9c');
  c.restore();
  // The line of the water runs before everything.
  c.beginPath();
  for (let x = -1.2 * w; x <= 1.2 * w; x += 16) c.lineTo(x, level(x * hand));
  c.lineWidth = 4;
  c.strokeStyle = '#d9fff4c0';
  c.stroke();
  c.restore();
}
