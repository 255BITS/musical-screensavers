import { TAU, clamp, mix, smooth } from '../random.js';

const { sin, cos, abs, PI, max, min } = Math;
const hues = ['#ff3b30', '#ff9500', '#ffd60a', '#34d158', '#32ade6', '#3a5bff', '#a14bff'];
const every = 56;

// The same evening on paper: a ray of light, a rainbow, and then the surface of
// the sea, above which the jelly is a balloon.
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
        gradient(0, -h, 0, horizon, '#0d1646', '#51327c', '#c0607c', '#ffa568'),
      );
      c.lineWidth = 13;
      for (let k = 0; k < 7; k++) {
        c.globalAlpha = 0.25 + 0.4 * m[Math.floor(k * 1.7)];
        c.strokeStyle = hues[k];
        c.beginPath();
        c.arc(60, horizon + 60, 560 - 13 * k, PI, TAU);
        c.stroke();
      }
      c.globalAlpha = 1;
      rect(-x, horizon, 2 * x, 2 * y, gradient(0, horizon, 0, h, '#b8655f', '#47286a', '#141440'));
      for (let i = 0; i < 40; i++)
        rect(
          w * a[i][0] * 1.2 + 20 * sin(t + i),
          horizon + 8 + (i / 40) ** 2 * 260,
          60 + 90 * abs(b[i][1]),
          2 + i / 14,
          '#ffc79440',
        );
      small.forEach((one, i) => balloon(s, { ...one, y: min(one.y, horizon - 90) }, m[i % 12], i));
      balloon(s, { ...jelly, r: 165 }, m[0], 0);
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

function balloon({ c, t }, { x, y, r }, note, i) {
  c.save();
  c.translate(x, y);
  c.scale(r / 100, r / 100);
  const skin = () => {
    c.beginPath();
    c.moveTo(-16, 128);
    c.bezierCurveTo(-60, 70, -104, 40, -104, -8);
    c.bezierCurveTo(-104, -68, -56, -108, 0, -108);
    c.bezierCurveTo(56, -108, 104, -68, 104, -8);
    c.bezierCurveTo(104, 40, 60, 70, 16, 128);
    c.closePath();
  };
  c.save();
  skin();
  c.clip();
  c.fillStyle = '#f3dcb4';
  c.fillRect(-110, -110, 220, 240);
  for (let g = -2; g <= 2; g++)
    for (let j = 0; j < 12; j++) {
      const top = -108 + j * 20,
        bulge = max(0.17, cos(clamp((top + 14) / 145, -1.35, 1.35)));
      c.fillStyle = hues[(j + i) % 7] + 'd8';
      const mid = 104 * bulge * sin(g * 0.62),
        wide = 38 * bulge * cos(g * 0.62);
      c.fillRect(mid - wide / 2, top, wide, 19);
    }
  c.globalCompositeOperation = 'lighter';
  const fire = c.createRadialGradient(0, 110, 4, 0, 60, 190);
  fire.addColorStop(0, `rgba(255,190,90,${0.35 + 0.6 * note})`);
  fire.addColorStop(1, 'rgba(255,120,40,0)');
  c.fillStyle = fire;
  c.fillRect(-110, -110, 220, 240);
  c.restore();
  c.strokeStyle = '#3a1d18';
  c.lineWidth = 1.6;
  for (const k of [-15, -5, 5, 15]) {
    c.beginPath();
    c.moveTo(k, 128);
    c.lineTo(k, 164);
    c.stroke();
  }
  c.fillStyle = '#8a4a20';
  c.fillRect(-17, 162, 34, 24);
  c.fillStyle = '#ffd27a';
  c.beginPath();
  c.ellipse(0, 140 - 6 * note, 4, 7 + 9 * note, 0, 0, TAU);
  c.fill();
  c.restore();
}
