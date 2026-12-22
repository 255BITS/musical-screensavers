import { clamp, mix, smooth, wrap } from '../random.js';

// The paper version: somebody asleep under a quilt that is a country, with a
// small car on the road across him.
const quilts = [
  ['#2f7d6b', '#8a3f73', '#d9636f', '#4d9a62', '#474a9c', '#e6d2b8'],
  ['#2c7a55', '#9c2f4b', '#e38a62', '#5c9447', '#2d5a88', '#ead9bd'],
  ['#6a60c4', '#b95aa0', '#ef9a94', '#3d7fae', '#553f8c', '#ecd8d2'],
];
// The outline of him under the quilt, from the feet to the chin.
const outline = [
  [-1.7, 40],
  [-0.96, 44],
  [-0.86, 128],
  [-0.77, 78],
  [-0.62, 96],
  [-0.43, 226],
  [-0.24, 122],
  [-0.05, 128],
  [0.13, 186],
  [0.3, 158],
  [0.42, 60],
  [2, 40],
];

export function terrain({
  stroke: touch,
  w,
  h,
  c,
  clock,
  a,
  b,
  rect,
  oval,
  gradient,
  spot,
  design,
  m,
  mass,
}) {
  const cloth = quilts[Math.floor(clamp(0.5 + 0.5 * design[9], 0, 0.999) * 3)];
  const span = Math.min(w, 860),
    ground = 250;
  rect(-2 * w, -2 * h, 4 * w, 4 * h, gradient(0, -h, 0, ground, '#0a1240', '#4a55a4'));
  for (let i = 0; i < 90; i++)
    rect(w * a[i][0] * 1.4, -h + 380 * Math.abs(a[i][1]), 2.4, 2.4, i % 3 ? '#ffffff88' : '#ffe0b0');
  // The moon has a cord.
  const mx = -0.12 * span,
    my = -265;
  spot(mx, my, 190, '#ffe9c455');
  oval(mx, my, 62, 62, '#fff0d2');
  for (let i = 0; i < 6; i++) oval(mx + 38 * b[i][0], my + 38 * b[i][1], 7 + 5 * b[i][2], 6, '#d9cdbb');
  c.strokeStyle = '#e2cfa0';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(mx, -2 * h);
  c.lineTo(mx, my - 62);
  c.moveTo(mx, my + 62);
  c.lineTo(mx + 5 * Math.sin(clock), my + 120);
  c.stroke();
  oval(mx + 5 * Math.sin(clock), my + 126, 8, 8, '#ffcf62');

  const breath = 9 * Math.sin(0.94 * clock) + 14 * mass[0];
  const top = (x) => {
    const u = x / span;
    let i = 1;
    while (i < outline.length - 1 && outline[i][0] < u) i++;
    const [x0, y0] = outline[i - 1],
      [x1, y1] = outline[i];
    const y = mix(y0, y1, smooth(0, 1, (u - x0) / (x1 - x0)));
    return (
      ground - y - breath * Math.exp(-(((u - 0.12) / 0.17) ** 2)) - 7 * touch.part(1, 0.5 + 0.5 * u, 0.3)
    );
  };
  // Now and then he opens an eye and looks for the car.
  const turn = clock % 34,
    wide = smooth(20, 20.6, turn) * smooth(30, 29, turn);
  const cx = mix(-0.8, 0.31, wrap(clock / 17, 1)) * span;
  const hx = 0.58 * span,
    hy = ground - 150;
  // Pillow, cap, head.
  oval(hx + 30, ground - 34, 0.36 * span, 62, gradient(0, ground - 90, 0, ground + 30, '#dcdcf2', '#8d8fc0'));
  c.save();
  c.translate(hx, hy);
  c.fillStyle = cloth[1];
  c.beginPath();
  c.moveTo(10, -108);
  c.bezierCurveTo(130, -150, 190, -60, 232, 34);
  c.bezierCurveTo(150, 60, 110, 90, 40, 106);
  c.fill();
  c.save();
  c.clip();
  for (let i = 0; i < 6; i++) oval(-60, 0, 128 + 48 * i, 150 + 30 * i, cloth[5], 17);
  c.restore();
  oval(236, 42, 27, 27, '#f2ead8');
  const skin = gradient(-60, -100, 40, 100, '#ffd9ba', '#c98a78');
  oval(-20, 0, 98, 104, skin);
  oval(-58, -98, 19, 17, skin);
  oval(-52, 8 - 78, 30, 24, '#ef8f8840');
  // The lips, the eye that is turned to us, an ear.
  oval(-92, -74 + 5 * m[5], 11, 7, '#c2596a');
  oval(28, 34, 19, 25, '#e6a48f');
  oval(30, 34, 10, 15, '#b8705f');
  c.strokeStyle = '#3a1d22';
  c.lineWidth = 5;
  c.beginPath();
  c.ellipse(-32, -46, 21, 13, -0.5, 0.2, Math.PI - 0.2);
  c.stroke();
  if (wide > 0.02) {
    oval(-32, -46, 21, 21 * wide, '#fff8ee');
    const look = Math.atan2(top(cx) - hy + 46, cx - hx + 32);
    oval(-32 + 8 * Math.cos(look), -46 + 7 * Math.sin(look) * wide, 11, 11 * wide, '#2f78b0');
    oval(-32 + 9 * Math.cos(look), -46 + 8 * Math.sin(look) * wide, 5, 5 * wide, '#101020');
    oval(-32, -46, 21, 21 * wide, '#3a1d22', 4);
  }
  c.lineCap = 'round';
  c.strokeStyle = '#f2ead8';
  c.lineWidth = 34;
  c.beginPath();
  c.moveTo(4, -104);
  c.quadraticCurveTo(76, -12, 34, 100);
  c.stroke();
  c.restore();
  if (wide < 0.3)
    for (let i = 0; i < 3; i++) {
      const age = wrap(0.15 * clock + i / 3, 1);
      c.globalAlpha = smooth(0, 0.15, age) * smooth(1, 0.7, age);
      c.fillStyle = cloth[i % 2 ? 2 : 5];
      c.font = `bold ${26 + 44 * age}px sans-serif`;
      c.fillText('Z', hx - 110 - 60 * age + 12 * Math.sin(5 * age), hy - 110 - 170 * age);
      c.globalAlpha = 1;
    }

  // The quilt.
  c.save();
  c.beginPath();
  c.moveTo(-w - 160, 2 * h);
  for (let x = -w - 160; x <= w + 160; x += 12) c.lineTo(x, top(x));
  c.lineTo(w + 160, 2 * h);
  c.clip();
  const size = 74;
  for (let i = -Math.ceil(w / size) - 3; i <= w / size + 3; i++)
    for (let j = 0; j < 7; j++) {
      const k = (((i * 7 + j * 13) % 512) + 512) % 512,
        x = i * size + (j % 2) * 30;
      const y = top(x + size / 2) - 26 + j * size;
      const tone = Math.floor(clamp(0.5 + 0.62 * a[k][0]) * 5.99);
      rect(x, y, size + 1, size * 3, cloth[tone]);
      if (b[k][1] > 0)
        for (let n = 0; n < 9; n++)
          oval(x + 14 + 23 * (n % 3), y + 16 + 23 * Math.floor(n / 3), 4, 4, cloth[(tone + 2) % 6]);
      c.setLineDash([9, 6]);
      c.strokeStyle = cloth[5] + (m[k % 12] > 0.4 ? 'ff' : '99');
      c.lineWidth = 2;
      c.strokeRect(x + 5, y + 5, size - 10, size - 10);
    }
  c.setLineDash([]);
  // The sheet is folded over at his chin.
  rect(0.35 * span, -h, 2 * w, 3 * h, '#c3c5e4');
  c.setLineDash([12, 9]);
  c.strokeStyle = cloth[1];
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(0.37 * span, top(0.37 * span) - 20);
  c.lineTo(0.37 * span, 2 * h);
  c.stroke();
  c.setLineDash([]);
  c.restore();
  // The road along his outline, and the car on it.
  const ribbon = (width, color, dash) => {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.setLineDash(dash);
    c.beginPath();
    for (let x = -w - 160; x <= 0.33 * span; x += 12) c.lineTo(x, top(x) + 9);
    c.stroke();
    c.setLineDash([]);
  };
  ribbon(26, '#f1e4cc', []);
  ribbon(21, '#20203f', []);
  ribbon(2.5, '#f1e4cc', [16, 14]);
  c.save();
  c.translate(cx, top(cx) - 3);
  c.rotate(Math.atan2(top(cx + 14) - top(cx - 14), 28));
  c.fillStyle = gradient(30, 0, 190, 0, '#ffe2a0aa', '#ffe2a000');
  c.beginPath();
  c.moveTo(30, -15);
  c.lineTo(190, -42);
  c.lineTo(190, 12);
  c.fill();
  oval(0, -26, 20, 17, '#f0a884');
  oval(0, -14, 35, 13, '#d8262c');
  rect(-13, -52, 24, 10, '#7c4a26');
  for (const x of [-19, 19]) oval(x, -3, 8, 8, '#141420');
  oval(33, -15, 4, 4, '#fff3cf');
  c.restore();
  // Sheep to count.
  for (let i = 0; i < 3; i++) {
    const x = mix(w + 60, 0.42 * span, wrap(0.05 * clock + i / 3, 1)),
      over = Math.max(0, 1 - ((x - 0.68 * span) / 70) ** 2);
    const y = 372 - 62 * over;
    for (const s of [-1, 1]) rect(x + 14 * s - 2, y + 10, 4, 18, '#1a1420');
    oval(x, y, 27, 19, '#efe6d6');
    oval(x - 27, y - 9, 11, 9, '#1a1420');
  }
  for (const x of [-26, 20]) rect(0.68 * span + x, 350, 7, 52, cloth[2]);
  for (const y of [358, 376]) rect(0.68 * span - 36, y, 74, 6, cloth[2]);
}
