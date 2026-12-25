import { TAU, clamp, mix, smooth } from '../random.js';

const { sin, cos, abs, PI, max, min } = Math;
const hues = ['#e0142c', '#d8601a', '#1f9a48', '#12a08c', '#1280c8', '#2a3cf0', '#8a22e0'];
const every = 56;

// The same evening on paper: a ray of light, a rainbow, and then the surface of
// the sea, above which the jelly is a lit vault under a spire, in a black sky.
export function comb(s) {
  const { c, w, h, clock, t, m, a, b, punch, rect, spot, gradient, colors } = s;
  const now = clock % every;
  const x = 1.4 * w,
    y = 1.4 * h;
  const line = mix(mix(mix(-y, 0, smooth(24, 28, now)), y, smooth(34, 37, now)), -y, smooth(47, 50, now));
  const horizon = min(line, 0.52 * h);
  const lit = smooth(4, 4.4, now) * (1 - smooth(45, 47, now)),
    open = smooth(4.6, 7, now);
  const jelly = { x: -230, y: mix(-30, -90, smooth(34, 37, now)) + 14 * sin(0.6 * t), r: 150 };
  const small = Array.from({ length: 9 }, (_, i) => ({
    x: (i % 2 ? 1 : -1) * (0.36 + 0.5 * ((i * 0.618) % 1)) * w + 30 * a[i][0],
    y: ((((i * 0.37 - 0.02 * t) % 1) + 1) % 1) * 2.4 * h - 1.2 * h,
    r: 34 + 26 * ((i * 0.41) % 1),
  }));
  const under = (draw, above) => {
    c.save();
    c.beginPath();
    if (above) c.rect(-x, -y, 2 * x, y + line);
    else c.rect(-x, line, 2 * x, 2 * y);
    c.clip();
    draw();
    c.restore();
  };

  if (line < y - 1)
    under(() => {
      rect(-x, -y, 2 * x, 2 * y, gradient(0, -y, 0, y, '#0d4a78', '#07204a', '#050a1e', '#02030a'));
      if (line > -y + 1)
        rect(-x, line, 2 * x, 260, gradient(0, line, 0, line + 260, '#2fb6c8a0', '#2fb6c800'));
      if (lit > 0) {
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = lit;
        const wide = 0.95 * open + 0.04,
          from = 0.5 - 0.42 * wide;
        for (let k = 0; k < 7; k++) {
          const p = from + (wide * (6 - k)) / 7,
            q = p + wide / 7 + 0.004;
          c.beginPath();
          c.moveTo(jelly.x + 30, jelly.y);
          c.lineTo(jelly.x + 2.6 * w * cos(p), jelly.y + 2.6 * w * sin(p));
          c.lineTo(jelly.x + 2.6 * w * cos(q), jelly.y + 2.6 * w * sin(q));
          c.closePath();
          c.globalAlpha = lit * (0.3 + 0.55 * m[Math.floor(k * 1.7)]);
          c.fillStyle = open < 0.25 ? '#e8e4d8' : hues[k];
          c.fill();
        }
        c.globalAlpha = lit;
        // Before the light parts there are rings round the animal.
        for (const q of [0, 0.5]) {
          const u = (((q - 0.12 * t) % 1) + 1) % 1;
          for (const [k, ink] of [[0, '#b01424'], [1, '#10806a'], [2, '#2438c0']]) {
            c.globalAlpha = lit * 0.3 * (1 - open) * smooth(1, 0.8, u) * smooth(0, 0.2, u);
            c.beginPath();
            c.arc(jelly.x, jelly.y, 200 + 700 * u + 9 * k, 0, TAU);
            c.strokeStyle = ink;
            c.lineWidth = 10;
            c.stroke();
          }
        }
        c.globalAlpha = lit;
        c.lineCap = 'butt';
        for (const [wide2, ink] of [
          [74, '#ffffff20'],
          [36, '#ffffff50'],
          [12, '#fffdf0'],
        ]) {
          c.beginPath();
          c.moveTo(jelly.x - 760, jelly.y - 1060);
          c.lineTo(jelly.x, jelly.y);
          c.strokeStyle = ink;
          c.lineWidth = wide2 * (1 + 0.3 * punch[0]);
          c.stroke();
        }
        c.restore();
        fish(s, now, jelly, open);
      }
      for (const one of small) animal(s, one, false);
      animal(s, jelly, true);
      spot(jelly.x, jelly.y, 300, colors[0] + '30');
    }, false);

  if (line > -y + 1) {
    under(() => {
      rect(
        -x,
        -y,
        2 * x,
        y + horizon,
        gradient(0, -h, 0, horizon, '#03040c', '#07061a', '#1a0d30', '#8a3018'),
      );
      for (let i = 0; i < 90; i++) {
        c.globalAlpha = 0.2 + 0.7 * ((i * 0.755) % 1) ** 3;
        rect((((i * 0.618) % 1) * 2 - 1) * w, -h + ((i * 0.381) % 1) * 0.9 * (horizon + h), 2, 2, '#cfdcff');
      }
      // The ray and its colors go on up here, faintly.
      if (lit > 0) {
        c.globalCompositeOperation = 'lighter';
        for (let k = 0; k < 7; k++) {
          const p = 0.5 + open * (0.42 - 0.13 * k);
          c.globalAlpha = lit * (0.1 + 0.25 * m[Math.floor(k * 1.7)]);
          c.fillStyle = hues[k];
          c.beginPath();
          c.moveTo(jelly.x, jelly.y);
          c.lineTo(jelly.x + 2.6 * w * cos(p), jelly.y + 2.6 * w * sin(p));
          c.lineTo(jelly.x + 2.6 * w * cos(p - 0.13), jelly.y + 2.6 * w * sin(p - 0.13));
          c.fill();
        }
        c.globalAlpha = 0.3 * lit;
        c.strokeStyle = '#e8ecff';
        c.lineWidth = 22;
        c.beginPath();
        c.moveTo(jelly.x - 760, jelly.y - 1060);
        c.lineTo(jelly.x, jelly.y);
        c.stroke();
        c.globalCompositeOperation = 'source-over';
      }
      c.globalAlpha = 1;
      rect(-x, horizon, 2 * x, 2 * y, gradient(0, horizon, 0, h, '#3a1614', '#0c0818', '#020208'));
      for (let i = 0; i < 40; i++)
        rect(
          w * a[i][0] * 1.2 + 20 * sin(t + i),
          horizon + 8 + (i / 40) ** 2 * 260,
          60 + 90 * abs(b[i][1]),
          2 + i / 14,
          '#c0502828',
        );
      small.forEach((one, i) => vault(s, { ...one, y: min(one.y, horizon - 90) }, m[i % 12], false));
      vault(s, { ...jelly, r: 165 }, m[0], true);
    }, true);
    if (abs(line) < y) rect(-x, line - 3, 2 * x, 6, '#dffaff');
  }
}

function fish({ c, t, m }, now, at, open) {
  c.save();
  for (let i = 0; i < 90; i++) {
    const u = (i * 0.618 + 0.05 * t) % 1,
      q = 0.12 + 0.8 * ((i * 0.755) % 1),
      r = 260 + 1050 * u;
    const angle = 0.5 + 0.53 * open - 0.95 * open * q,
      k = clamp(Math.floor(q * 7), 0, 6);
    c.globalAlpha = smooth(7, 10, now) * sin(PI * u) * (0.6 + 0.4 * m[k]);
    c.fillStyle = '#06122c';
    c.save();
    c.translate(at.x + r * cos(angle), at.y + r * sin(angle));
    c.rotate(angle + 0.2 * sin(3 * t + i));
    c.beginPath();
    c.ellipse(0, 0, 15, 5.5, 0, 0, TAU);
    c.moveTo(-12, 0);
    c.lineTo(-23, -7);
    c.lineTo(-23, 7);
    c.fill();
    c.restore();
  }
  c.restore();
}

function animal({ c, t, m, colors }, { x, y, r }, big) {
  c.save();
  c.translate(x, y);
  c.rotate(0.12 * sin(0.4 * t + x));
  c.scale(r / 100, r / 100);
  c.lineCap = 'round';
  for (const side of [-1, 1]) {
    const at = (q) => [
      side * (88 + 26 * q) - 60 * q * q + 26 * q * sin(5 * q - 1.3 * t + side),
      10 + (big ? 330 : 190) * q,
    ];
    c.strokeStyle = '#f0c8e8a0';
    c.lineWidth = 2;
    c.beginPath();
    for (let i = 0; i <= 20; i++) c.lineTo(...at(i / 20));
    c.stroke();
    if (big)
      for (let i = 1; i < 34; i++) {
        const [px, py] = at(i / 34),
          out = i % 2 ? 1 : -1;
        c.strokeStyle = hues[(i + Math.floor(2 * t)) % 7] + '90';
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(px, py);
        c.quadraticCurveTo(px + out * 30, py + 6, px + out * 34 - 6 * sin(t + i), py + 40);
        c.stroke();
      }
  }
  const lap = 6 * sin(1.7 * t + x);
  c.beginPath();
  c.moveTo(0, -100);
  c.bezierCurveTo(70, -100, 100, -40, 96, 20);
  c.bezierCurveTo(94, 90, 74 + lap, 130, 52 + lap, 132);
  c.bezierCurveTo(30, 128, 26, 62, 0, 56);
  c.bezierCurveTo(-26, 62, -30, 128, -52 - lap, 132);
  c.bezierCurveTo(-74 - lap, 130, -94, 90, -96, 20);
  c.bezierCurveTo(-100, -40, -70, -100, 0, -100);
  c.fillStyle = colors[0] + '38';
  c.fill();
  c.strokeStyle = '#d8d0ffb0';
  c.lineWidth = 3;
  c.stroke();
  c.fillStyle = '#ff9db860';
  c.beginPath();
  c.ellipse(0, -14, 20, 56, 0, 0, TAU);
  c.fill();
  for (let i = -2; i <= 2; i++)
    for (let j = 0; j < 26; j++) {
      const q = j / 25,
        u = 0.25 + 2.1 * q;
      const px = 90 * sin(u) * sin(i * 0.62),
        py = -92 * cos(u) * 0.95;
      const k = (((j * 0.28 - 2.4 * t + i) % 7) + 7) % 7;
      c.globalAlpha = 0.35 + 0.6 * max(m[(i + 2) * 2], sin(0.5 * j - 4 * t + i) ** 6);
      c.fillStyle = hues[Math.floor(k)];
      c.fillRect(px - 7 * cos(i * 0.62), py, 14 * cos(i * 0.62), 3);
    }
  c.restore();
}

function vault({ c }, { x, y, r }, note, great) {
  c.save();
  c.translate(x, y);
  c.scale(r / 100, r / 100);
  // The dome with its spire, the walls, and the points under them.
  c.beginPath();
  c.moveTo(0, -260);
  c.quadraticCurveTo(-6, -170, -22, -150);
  c.bezierCurveTo(-70, -110, -90, -60, -92, -10);
  c.lineTo(-96, 90);
  for (let k = 0; k < 4; k++) {
    c.lineTo(-96 + 48 * k + 6, 160);
    c.lineTo(-96 + 48 * (k + 1), 95);
  }
  c.lineTo(92, -10);
  c.bezierCurveTo(90, -60, 70, -110, 22, -150);
  c.quadraticCurveTo(6, -170, 0, -260);
  c.fillStyle = '#0b0a10';
  c.fill();
  c.strokeStyle = '#4a4654';
  c.lineWidth = 2;
  c.stroke();
  const rows = [
    [-118, 26, 3, 40],
    [-82, 30, 5, 66],
    [-42, 32, 6, 80],
    [14, 68, 7, 84],
  ];
  c.globalAlpha = 0.45 + 0.5 * note;
  for (const [top, high, count, half] of rows)
    for (let i = 0; i < count; i++) {
      const q = (i + 0.5) / count,
        mid = half * sin((q - 0.5) * 2.7),
        wide = (0.95 * half * cos((q - 0.5) * 2.7)) / count;
      c.fillStyle = !great ? '#b8401c' : q < 0.45 ? '#3a48d0' : hues[clamp(Math.floor((1 - q) * 9), 0, 6)];
      c.beginPath();
      c.moveTo(mid - wide, top + high);
      c.lineTo(mid - wide, top + 0.4 * high);
      c.quadraticCurveTo(mid - wide, top + 0.15 * high, mid, top);
      c.quadraticCurveTo(mid + wide, top + 0.15 * high, mid + wide, top + 0.4 * high);
      c.lineTo(mid + wide, top + high);
      c.fill();
    }
  c.globalAlpha = 1;
  c.fillStyle = '#17151d';
  for (const k of [-118, -60, 60, 118]) {
    c.beginPath();
    c.moveTo(k - 4, 40);
    c.lineTo(k, -170);
    c.lineTo(k + 4, 40);
    c.fill();
    c.strokeStyle = '#2c2934';
    c.beginPath();
    c.moveTo(k, -60);
    c.quadraticCurveTo(k * 0.9, -150, 0, -200);
    c.stroke();
  }
  c.restore();
}
