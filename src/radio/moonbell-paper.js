import { TAU, clamp, mix, smooth } from '../random.js';

const { sin, cos, abs, sqrt, PI, floor } = Math;
const rose = '#ff9c86',
  gold = '#ffc877',
  curls = '#f0a04a';

// The moonbell scene on paper: a jelly is an empty gown, an empty tailcoat dances
// with it, from above the ball makes the four rings of one great jelly, and that
// one looks at the moon.
export function moonbell(s) {
  const { c, t, w, h, clock, rect, gradient, spot, colors, punch } = s;
  rect(-2 * w, -2 * h, 4 * w, 4 * h, gradient(0, -h, 0, h, '#0b4d6666', '#14194a88', '#0d0420aa'));
  spot(-0.4 * w, -h, 1.2 * h, '#0aa0b04a');
  const time = clock % 46;
  const near = 1 - smooth(20, 21.5, time) * (1 - smooth(44, 45.5, time)),
    above = smooth(20.5, 22, time) * (1 - smooth(32.5, 34, time)),
    out = smooth(33, 34.5, time) * (1 - smooth(43.5, 45, time));
  const swell = 1 + 0.05 * sin(1.7 * t) + 0.07 * punch[0];
  if (near > 0.01) {
    c.save();
    c.globalAlpha = near;
    const gown = smooth(3, 5.5, time) * (1 - smooth(43, 44, time)),
      he = smooth(8, 10, time) * (1 - smooth(43, 44, time)),
      dance = smooth(12, 14, time);
    const sway = dance * sin(1.1 * t);
    c.translate(-130 * he + 90 * dance * he + 50 * sway, 60);
    c.save();
    c.translate(mix(330, 190, dance), 0);
    if (he > 0.01) suitor(s, he, smooth(10, 10.6, time) * (1 - smooth(11.2, 12, time)), dance);
    c.restore();
    lady(s, gown, swell, dance * (0.5 + 0.5 * sin(1.1 * t + 1)));
    c.restore();
  }
  if (above > 0.01) {
    c.save();
    c.globalAlpha = above;
    const far = smooth(25, 29, time);
    c.scale(mix(1.35, 0.92, far), mix(1.35, 0.92, far));
    ball(s, far, swell);
    c.restore();
  }
  if (out > 0.01) {
    c.save();
    c.globalAlpha = out;
    // The moon becomes a bell for a moment.
    c.save();
    c.translate(260, -165);
    moon(s, smooth(37, 38.2, time) * (1 - smooth(40.5, 41.7, time)));
    c.restore();
    c.translate(-150, 90);
    c.rotate(0.5 * smooth(34, 37, time));
    bell(s, 215, 150 * swell, colors[1]);
    for (let i = 0; i < 4; i++) ring(s, [-105, -38, 38, 105][i], [-32, -58, -58, -32][i], 27, 13);
    c.restore();
  }
}

// A bell with ribs and threads, its rim on the line y = 0.
function bell({ c, t, colors, gradient, lightBands }, wide, high, tint, long = 200) {
  for (let i = 0; i <= 36; i++) {
    const x = wide * cos((PI * i) / 36);
    c.beginPath();
    c.moveTo(x, 0);
    for (let j = 1; j <= 8; j++)
      c.lineTo(x * (1 - 0.02 * j) + 2.2 * j * sin(0.7 * j - 1.6 * t + i), (long * j) / 8);
    c.strokeStyle = (i % 3 ? tint : rose) + '80';
    c.lineWidth = 1.4;
    c.stroke();
  }
  c.beginPath();
  c.moveTo(-wide, 0);
  c.bezierCurveTo(-wide, -1.32 * high, wide, -1.32 * high, wide, 0);
  for (let i = 0; i < 7; i++)
    c.quadraticCurveTo(
      wide * (1 - (2 * i + 1) / 7),
      20 + 6 * sin(2 * t + i),
      wide * (1 - (2 * i + 2) / 7),
      0,
    );
  c.closePath();
  c.fillStyle = gradient(0, -high, 0, 0, colors[0] + '50', tint + '80');
  c.fill();
  c.strokeStyle = tint;
  c.lineWidth = 4;
  c.stroke();
  for (let i = -4; i <= 4; i++) {
    c.beginPath();
    c.moveTo(0, -0.98 * high);
    c.quadraticCurveTo((wide * i) / 4.6, -0.9 * high, (wide * i) / 4.4, 6);
    c.strokeStyle = lightBands[i + 4] > 0.45 ? '#ffffff90' : '#d8fbff48';
    c.lineWidth = 1.5;
    c.stroke();
  }
}
const ring = ({ oval }, x, y, a, b) => oval(x, y, a, b, rose + 'd0', 6);

function limb(c, points, width, color) {
  c.beginPath();
  c.moveTo(points[0], points[1]);
  c.quadraticCurveTo(...points.slice(2));
  c.lineCap = 'round';
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke();
}
const glove = ({ oval }, x, y) => oval(x, y, 9, 9, '#eef6ff');

function lady(s, gown, swell, flare) {
  const { c, t, colors, gradient } = s;
  if (gown < 0.99) {
    c.save();
    c.globalAlpha *= 1 - gown;
    bell(s, 220, 170 * swell, colors[1]);
    for (const x of [-95, 0, 95]) ring(s, x, -80 - 26 * (x === 0), 36, 17);
    c.restore();
  }
  if (gown < 0.01) return;
  c.save();
  c.globalAlpha *= gown;
  const wide = mix(145, 225, flare),
    low = mix(215, 165, flare);
  // The skirt, then the bodice. The neck of it is open and dark.
  c.beginPath();
  c.moveTo(-22, -40);
  c.bezierCurveTo(-70, 0, -wide, 0.5 * low, -wide, low);
  for (let i = 0; i < 6; i++)
    c.quadraticCurveTo(
      -wide + (wide * (2 * i + 1)) / 6,
      low + 24 + 5 * sin(2 * t + i),
      -wide + (wide * (i + 1)) / 3,
      low,
    );
  c.bezierCurveTo(wide, 0.5 * low, 70, 0, 22, -40);
  c.closePath();
  c.fillStyle = gradient(0, -40, 0, low, colors[0], colors[1]);
  c.fill();
  c.strokeStyle = rose;
  c.lineWidth = 4;
  c.stroke();
  for (let i = -2; i <= 2; i++)
    limb(c, [i * 7, -36, i * 32, 30, i * 0.38 * wide + 5 * sin(t + i), low - 6], 3, '#d8fbff50');
  for (const side of [-1, 1]) {
    const x = side * 116,
      y = -70 + 12 * sin(1.3 * t + side);
    limb(c, [side * 34, -120, side * 82, -108, x, y], 17, colors[0]);
    glove(s, x + side * 8, y + 5);
  }
  c.beginPath();
  c.moveTo(-38, -138);
  c.quadraticCurveTo(-20, -152, 0, -132);
  c.quadraticCurveTo(20, -152, 38, -138);
  c.quadraticCurveTo(36, -82, 22, -38);
  c.lineTo(-22, -38);
  c.quadraticCurveTo(-36, -82, -38, -138);
  c.fillStyle = gradient(0, -140, 0, -40, colors[1], colors[0]);
  c.fill();
  c.lineWidth = 2.5;
  c.strokeStyle = '#d8fbff';
  c.stroke();
  limb(c, [-21, -38, 0, -32, 21, -38], 7, rose);
  // A hat and two curls, and only the sea between them.
  for (const side of [-1, 1])
    for (let i = 0; i < 3; i++)
      limb(
        c,
        [side * (36 - 6 * i), -208, side * (58 + 8 * sin(t + i)), -160, side * (44 + 7 * i), -88],
        7,
        curls,
      );
  c.save();
  c.translate(0, -205);
  bell({ ...s, lightBands: s.lightBands }, 46, 42, colors[1], 0);
  c.restore();
  c.restore();
}

function suitor(s, shown, bow, dance) {
  const { c, t } = s,
    night = '#1c2f6e',
    edge = '#a9d4ff';
  c.save();
  c.globalAlpha *= shown;
  for (const side of [-1, 1]) {
    limb(c, [side * 14, 30, side * 16, 120, side * 18 + 10 * dance * sin(2.2 * t + side), 222], 22, night);
    limb(c, [side * 18 - 6, 228, side * 18, 226, side * 18 + 6, 228], 8, '#eef6ff');
  }
  c.translate(0, 20);
  c.rotate(-0.55 * bow);
  c.beginPath();
  c.moveTo(-46, -160);
  c.quadraticCurveTo(0, -186, 46, -160);
  c.quadraticCurveTo(46, -90, 28, -30);
  c.lineTo(46, 90);
  c.lineTo(16, 20);
  c.lineTo(-16, 20);
  c.lineTo(-46, 90);
  c.lineTo(-28, -30);
  c.quadraticCurveTo(-46, -90, -46, -160);
  c.fillStyle = night;
  c.fill();
  c.strokeStyle = edge;
  c.lineWidth = 2.5;
  c.stroke();
  c.beginPath();
  c.moveTo(-15, -172);
  c.lineTo(15, -172);
  c.lineTo(0, -52);
  c.closePath();
  c.fillStyle = '#e8f1ff';
  c.fill();
  c.beginPath();
  for (const [x, y] of [
    [-15, -174],
    [15, -158],
    [15, -174],
    [-15, -158],
  ])
    c.lineTo(x, y);
  c.fillStyle = rose;
  c.fill();
  limb(c, [-44, -148, -80, -110, mix(-66, -116, dance), mix(-50, -118, dance)], 19, night);
  glove(s, mix(-66, -122, dance), mix(-42, -120, dance));
  limb(c, [44, -148, 84, -110, mix(62, 20, bow), mix(-46, -96, bow)], 19, night);
  glove(s, mix(62, 14, bow), mix(-38, -96, bow));
  c.fillStyle = night;
  c.fillRect(-30, -292, 60, 62);
  c.strokeRect(-30, -292, 60, 62);
  limb(c, [-50, -228, 0, -220, 50, -228], 9, night);
  limb(c, [-29, -238, 0, -234, 29, -238], 9, rose);
  c.restore();
}

// From above every skirt is a small flower, and all of them are four rings.
function ball(s, far, swell) {
  const { c, t, spot, oval, colors } = s;
  spot(0, 0, 260, '#ff9d4a40');
  c.save();
  c.globalAlpha *= far;
  const R = 325 * swell;
  c.beginPath();
  for (let i = 0; i <= 160; i++) {
    const a = (TAU * i) / 160,
      r = R * (1 + 0.025 * sin(16 * a + t));
    c.lineTo(r * cos(a), r * sin(a));
  }
  c.fillStyle = colors[0] + '2c';
  c.fill();
  c.strokeStyle = colors[1];
  c.lineWidth = 9;
  c.stroke();
  for (let i = 0; i < 32; i++) {
    const a = (TAU * i) / 32;
    limb(
      c,
      [40 * cos(a), 40 * sin(a), 180 * cos(a + 0.04), 180 * sin(a + 0.04), R * cos(a), R * sin(a)],
      1.6,
      colors[1] + '70',
    );
  }
  c.restore();
  const flower = (x, y, r, color, spin) => {
    c.beginPath();
    for (let i = 0; i <= 45; i++) {
      const a = (TAU * i) / 45,
        q = r * (1 + 0.1 * sin(9 * a + spin));
      c.lineTo(x + q * cos(a), y + q * sin(a));
    }
    c.fillStyle = color;
    c.fill();
    c.strokeStyle = '#fff0e0a0';
    c.lineWidth = 1.5;
    c.stroke();
    oval(x, y, 0.3 * r, 0.3 * r, curls);
    oval(x + 0.62 * r * cos(spin), y + 0.62 * r * sin(spin), 0.3 * r, 0.3 * r, '#16245a');
  };
  for (let i = 0; i < 24; i++) {
    const a = (TAU * floor(i / 6)) / 4 + PI / 4,
      b = a + PI + ((i % 6) - 2.5);
    // First they dance in two circles.
    const early = (TAU * i) / 24 + 0.1 * t,
      r = i % 2 ? 235 : 135;
    const k = smooth(0, 0.6, far);
    flower(
      mix(r * cos(early), 150 * cos(a) + 62 * cos(b), k),
      mix(r * sin(early), 150 * sin(a) + 62 * sin(b), k),
      28,
      rose,
      (i % 2 ? -1 : 1) * 1.4 * t + i,
    );
  }
  flower(0, 0, 32, colors[1], t);
}

function moon(s, open) {
  const { c, oval, spot } = s;
  spot(0, 0, 330, '#ff9d4a60');
  if (open < 0.99) {
    c.save();
    c.globalAlpha *= 1 - open;
    oval(0, 0, 115, 115, '#f8d6a0');
    for (let i = 0; i < 4; i++)
      oval(47 * cos(1.57 * i + 0.8), 47 * sin(1.57 * i + 0.8), 25, 23, '#c99a68b0', 13);
    for (let i = 0; i < 9; i++) {
      const r = 100 * sqrt((i + 0.5) / 9);
      oval(r * cos(2.4 * i), r * sin(2.4 * i), 5 + abs(i - 4), 5 + abs(i - 4), '#d9ad7880');
    }
    c.restore();
  }
  if (open > 0.01) {
    c.save();
    c.globalAlpha *= clamp(open);
    c.translate(0, 30);
    bell(s, 118, 125, gold, 120);
    c.restore();
  }
}
