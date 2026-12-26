import { clamp, smooth, TAU } from '../random.js';
import { sheet } from './cutouts.js';

const { sin, cos, atan2 } = Math;
// The lake of the full show, cut from paper. Seconds, across, height over the
// water, size. Until `touch` only the water shows the sleigh, and again after
// it has gone home through the surface.
const touch = 7;
const dive = 33;
const route = [
  [-3, -620, 3, 1],
  [0, -230, 3, 1],
  [touch, 120, 2, 0.95],
  [8.2, 330, 40, 0.95],
  [9.6, 640, 150, 0.9],
  [11.6, 690, 330, 0.7],
  [14.5, 180, 500, 0.5],
  [18, -420, 455, 0.42],
  [21.5, -900, 300, 0.42],
  [25, -1200, 190, 0.9],
  [28.5, -480, 170, 0.95],
  [31, 40, 110, 0.95],
  [dive, 300, 2, 0.95],
  [35.5, 700, 3, 0.95],
  [38, 1150, 3, 0.95],
];
const lap = 43;

function at(t) {
  let k = 1;
  while (k < route.length - 2 && t > route[k + 1][0]) k++;
  const [a, b, c, d] = [route[k - 1], route[k], route[k + 1], route[k + 2] ?? [41, 1700, 3, 0.95]];
  const u = clamp((t - b[0]) / (c[0] - b[0]));
  return [1, 2, 3].map((i) => {
    const p = ((c[i] - a[i]) / (c[0] - a[0])) * (c[0] - b[0]),
      q = ((d[i] - b[i]) / (d[0] - b[0])) * (c[0] - b[0]);
    return (
      (2 * u ** 3 - 3 * u * u + 1) * b[i] +
      (u ** 3 - 2 * u * u + u) * p +
      (3 * u * u - 2 * u ** 3) * c[i] +
      (u ** 3 - u * u) * q
    );
  });
}

// Facing right, hoofs on y = 0.
export function deer({ path, line, oval, spot }, beat, leader) {
  const leg = (x, y, phase, front) => {
    const a = 0.62 * sin(TAU * (beat + phase)),
      fold = Math.max(0, cos(TAU * (beat + phase)));
    const kx = x + 13 * sin(a),
      ky = y + 13 * cos(a);
    const b = a + (front ? -1.2 : 0.5) * fold;
    line(x, y, kx, ky, '#8a5332', 4.6);
    line(kx, ky, kx + 13 * sin(b), ky + 13 * cos(b), '#e2c08e', 3);
  };
  leg(-15, -25, 0.5, false);
  leg(14, -25, 0, true);
  path(
    '#a4673d',
    'M-26-34Q-24-44-8-42Q10-43 17-44Q24-58 32-66L44-60Q47-56 41-55L33-52Q30-36 23-27Q8-20-14-24Q-27-24-26-34Z'
  );
  path('#f1d6a5', 'M-26-36L-33-40L-27-30ZM-14-24Q6-19 23-27Q8-25-14-24Z');
  leg(-19, -26, 0.64, false);
  leg(18, -26, 0.14, true);
  path('#c62035', 'M-9-43L4-43L5-30L-8-30Z');
  path('#f0cf92', 'M32-65Q22-78 27-91M26-83L36-90M25-76L17-85M33-65Q31-78 38-88M34-77L43-83', 2.5);
  oval(35, -61, 1.7, 1.7, '#1a1018');
  if (leader) {
    spot(45, -58, 17, '#ff3524c8');
    oval(45, -58, 3, 3, '#ff5138');
  }
}

function carriage({ path, oval, line, spot }) {
  path('#e0a13a', 'M-46-4H34Q52-5 50-20', 3.4);
  line(-24, -4, -22, -14, '#e0a13a', 3);
  line(18, -4, 16, -14, '#e0a13a', 3);
  path('#8d5b38', 'M-34-28Q-40-58-20-60Q2-58-4-28Z');
  path('#167055', 'M-30-68H-18V-56H-30Z');
  path('#f2d9a0', 'M-16-72H-3V-58H-16Z');
  path('#b9182e', 'M0-26Q-2-54 13-56Q27-52 26-26Z');
  path('#fff3e2', 'M6-60Q14-44 24-58Q22-48 14-44Q7-48 6-60Z');
  oval(15, -61, 7, 7, '#eeb083');
  path('#c81b34', 'M6-65Q12-82 1-85Q22-86 23-66Z');
  path('#fff3e2', 'M4-68H25V-63H4Z');
  oval(1, -85, 4, 4, '#fff3e2');
  path('#b9182e', 'M-52-48Q-44-46-40-34Q-34-26 0-27Q26-26 34-42Q42-46 48-40Q42-12 22-12H-28Q-46-14-52-48Z');
  path('#f3bb52', 'M-52-48Q-44-46-40-34Q-34-26 0-27Q26-26 34-42Q42-46 48-40', 2.6);
  spot(48, -52, 26, '#ffbe5acc');
  oval(48, -52, 4, 5, '#ffe9a6');
}

export function paperSleigh() {
  const ray = sheet(24, 256, ({ rect, gradient }) => {
    rect(-12, -128, 24, 256, gradient(0, -128, 0, 128, '#7a4dff00', '#3f66e33c', '#25c9a673', '#8affc887', '#8affc800'));
  });
  let start = 0;
  const clock = (t) => t - start;
  // One picture for the sky and for the water.
  function team(d, t, air, below) {
    const { c } = d;
    const now = clock(t);
    if (now > route.at(-1)[0] + 1.5) return;
    const beat = 1.35 * t + 0.3 * air.swell;
    for (let i = 4; i >= 0; i--) {
      const when = now - i * (0.5 - 0.17 * smooth(6, 12, now));
      if (!below && (when < touch || when > dive)) continue;
      const [x, h, s] = at(when),
        [nx, nh] = at(when + 0.12);
      const turn = Math.sign(nx - x) || 1;
      const y = 160 - h;
      c.save();
      c.globalAlpha = below ? 0.9 : smooth(touch, touch + 0.35, when) * smooth(dive, dive - 0.35, when);
      c.translate(x, y);
      c.scale(turn * s, s);
      c.rotate(-0.8 * atan2(nh - h, Math.abs(nx - x) + 1));
      if (i === 4) carriage(d);
      else deer(d, beat + 0.27 * i, i === 0);
      c.restore();
    }
  }
  return {
    begin(at) {
      start = at;
    },
    step(t, air) {
      if (clock(t) > lap + 6 && air.accent.fresh) start = t;
    },
    team,
    // The northern lights are what the runners leave behind.
    wake({ c }, t, air) {
      const now = clock(t);
      if (now >= lap) return;
      c.save();
      c.globalCompositeOperation = 'lighter';
      const step = 0.055;
      for (let when = Math.max(touch + 0.6, now - 24); when < Math.min(now - 1.7, dive - 1); when += step) {
        const age = now - 1.7 - when;
        const [x, h, s] = at(when),
          [nx] = at(when + step);
        const open = 1 - Math.exp(-0.8 * age);
        const tall = (60 + 150 * s) * open * (1 + 0.22 * sin(9 * when + 0.7 * t) + 0.12 * air.swell);
        c.globalAlpha =
          0.4 *
          smooth(0, 0.6, age) *
          Math.exp(-0.07 * age) *
          smooth(lap, lap - 4, now) *
          (0.72 + 0.28 * sin(23 * when - t));
        const y = 164 - h + 12 * open * sin(3.1 * when + 0.5 * t);
        c.drawImage(ray, x - 2 + 10 * open * sin(5 * when + 0.4 * t), y - tall, Math.abs(nx - x) + 5, tall);
      }
      c.restore();
    },
  };
}
